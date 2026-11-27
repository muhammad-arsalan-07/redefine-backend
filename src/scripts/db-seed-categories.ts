import { pathToFileURL } from 'node:url';
import { DEFAULT_CATEGORY_NAMES } from '../categories/categories.constants.js';
import {
  buildCategoryNameKey,
  generateCategorySlug,
  normalizeCategoryName,
} from '../categories/category-fields.js';
import { prismaUniqueFields } from '../common/utils/prisma-error.util.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import {
  createSqlClient,
  redactSecrets,
  requireProductionConfirmation,
} from '../seed/seed-utils.js';

export interface CategorySeedReport {
  apply: boolean;
  created: string[];
  existing: string[];
  totalAfter: number;
}

export interface SeedDefaultCategoriesOptions {
  apply?: boolean;
  prisma?: PrismaClient;
  log?: (message: string) => void;
}

function databaseLabel(): string {
  const url = process.env.DATABASE_URL;
  if (!url) return '(injected client)';
  try {
    return decodeURIComponent(new URL(url).pathname.slice(1));
  } catch {
    return '(unknown)';
  }
}

/**
 * Seeds only the six reviewed default categories. Dry-run is the default;
 * callers must pass `--apply` (or `apply: true`) to write.
 */
export async function seedDefaultCategories(
  options: SeedDefaultCategoriesOptions = {},
): Promise<CategorySeedReport> {
  const { apply = false, log = console.log } = options;
  const ownsClient = options.prisma === undefined;
  const prisma = options.prisma ?? createSqlClient();

  if (apply) {
    requireProductionConfirmation();
  }

  try {
    const existingCategories = await prisma.category.findMany({
      select: { nameKey: true },
    });
    const existingKeys = new Set(
      existingCategories.map((category) => category.nameKey),
    );

    const created: string[] = [];
    const existing: string[] = [];

    for (const rawName of DEFAULT_CATEGORY_NAMES) {
      const name = normalizeCategoryName(rawName);
      const nameKey = buildCategoryNameKey(name);

      if (existingKeys.has(nameKey)) {
        existing.push(name);
        continue;
      }

      if (!apply) {
        created.push(name);
        existingKeys.add(nameKey);
        continue;
      }

      let inserted = false;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
          await prisma.category.create({
            data: { name, nameKey, slug: generateCategorySlug(name) },
          });
          inserted = true;
          break;
        } catch (error) {
          const fields = prismaUniqueFields(error);
          if (fields.some((field) => field.toLowerCase().includes('slug'))) {
            continue;
          }
          if (fields.some((field) => field.toLowerCase().includes('name'))) {
            existing.push(name);
            existingKeys.add(nameKey);
            break;
          }
          throw error;
        }
      }

      if (inserted) {
        created.push(name);
        existingKeys.add(nameKey);
      } else if (!existing.includes(name)) {
        throw new Error(`Unable to create category "${name}"`);
      }
    }

    const totalAfter = apply
      ? await prisma.category.count()
      : existingCategories.length +
        created.filter((name) => !existing.includes(name)).length;

    log(`Categories seed (${apply ? 'APPLY' : 'DRY RUN'})`);
    log(`Database: ${databaseLabel()}`);
    log(`Would create/create: ${created.join(', ') || '(none)'}`);
    log(`Already present: ${existing.join(', ') || '(none)'}`);
    if (!apply) {
      log('No writes performed. Re-run with --apply to create missing categories.');
    }

    return { apply, created, existing, totalAfter };
  } finally {
    if (ownsClient) {
      await prisma.$disconnect();
    }
  }
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  await seedDefaultCategories({ apply });
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  try {
    await main();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error(`Category seed failed: ${redactSecrets(message)}`);
    process.exitCode = 1;
  }
}
