import { type Mock, vi } from 'vitest';
import {
  parseResetTarget,
  resetDevDatabase,
  type ResetConnection,
  type ResetOptions,
  type ResetTarget,
} from './db-reset-dev.js';

const DATABASE_URL = 'mysql://local-user:local-secret@127.0.0.1:3309/redefine_dev';

interface TestOptions extends ResetOptions {
  connect: Mock<(options: Record<string, unknown>) => Promise<ResetConnection>>;
  runMigrations: Mock<(target: ResetTarget) => Promise<void>>;
  log: Mock<(message: string) => void>;
  connection: ResetConnection;
  execute: Mock<(sql: string) => Promise<unknown>>;
  end: Mock<() => Promise<void>>;
}

function createOptions(overrides: Partial<TestOptions> = {}): TestOptions {
  const execute = vi
    .fn<(sql: string) => Promise<unknown>>()
    .mockResolvedValue(undefined);
  const end = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const connection: ResetConnection = { execute, end };

  return {
    databaseUrl: DATABASE_URL,
    nodeEnv: 'development',
    argv: ['--yes'],
    connect: vi
      .fn<(options: Record<string, unknown>) => Promise<ResetConnection>>()
      .mockResolvedValue(connection),
    runMigrations: vi
      .fn<(target: ResetTarget) => Promise<void>>()
      .mockResolvedValue(undefined),
    log: vi.fn<(message: string) => void>(),
    connection,
    execute,
    end,
    ...overrides,
  };
}

describe('db-reset-dev', () => {
  it('refuses to run without --yes', async () => {
    const options = createOptions({ argv: [] });

    await expect(resetDevDatabase(options)).rejects.toThrow(/--yes/);
    expect(options.connect).not.toHaveBeenCalled();
  });

  it('refuses to run in production', async () => {
    const options = createOptions({ nodeEnv: 'production' });

    await expect(resetDevDatabase(options)).rejects.toThrow(/production/);
    expect(options.connect).not.toHaveBeenCalled();
  });

  it('refuses a non-local database host', async () => {
    const options = createOptions({
      databaseUrl: 'mysql://user:pass@db.example.com:3306/redefine_dev',
    });

    await expect(resetDevDatabase(options)).rejects.toThrow(/local database host/);
    expect(options.connect).not.toHaveBeenCalled();
  });

  it('refuses a non-development database name', async () => {
    const options = createOptions({
      databaseUrl: 'mysql://user:pass@127.0.0.1:3309/redefine_production',
    });

    await expect(resetDevDatabase(options)).rejects.toThrow(
      /development\/test database/,
    );
  });

  it('refuses unsafe database identifiers', async () => {
    const options = createOptions({
      databaseUrl:
        'mysql://user:pass@127.0.0.1:3309/redefine_dev%3BDROP%20DATABASE%20other',
    });

    await expect(resetDevDatabase(options)).rejects.toThrow(
      /unsupported characters/,
    );
  });

  it('requires a database URL', () => {
    expect(() => parseResetTarget(undefined, 'development')).toThrow(
      /DATABASE_URL is required/,
    );
  });

  it('drops, recreates and re-migrates the local database without logging credentials', async () => {
    const options = createOptions();

    const target = await resetDevDatabase(options);

    expect(target).toMatchObject({
      host: '127.0.0.1',
      port: 3309,
      user: 'local-user',
      database: 'redefine_dev',
    });
    expect(options.connect).toHaveBeenCalledWith(
      expect.objectContaining({ host: '127.0.0.1', port: 3309 }),
    );
    expect(options.execute).toHaveBeenNthCalledWith(
      1,
      'DROP DATABASE IF EXISTS `redefine_dev`',
    );
    expect(options.execute).toHaveBeenNthCalledWith(
      2,
      'CREATE DATABASE `redefine_dev` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci',
    );
    expect(options.end).toHaveBeenCalledOnce();
    expect(options.runMigrations).toHaveBeenCalledWith(
      expect.objectContaining({ database: 'redefine_dev', url: DATABASE_URL }),
    );
    expect(options.log).toHaveBeenCalledWith(
      expect.stringContaining('redefine_dev'),
    );
    expect(JSON.stringify(options.log.mock.calls)).not.toContain('local-secret');
  });
});
