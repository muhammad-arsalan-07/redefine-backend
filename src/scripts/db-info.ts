import 'dotenv/config';
import mariadb from 'mariadb';
import { PROGRAM_IMAGE_MAX_STORED_BYTES } from '../programs/programs.constants.js';

interface VersionRow {
  version: string;
}

interface TableRow {
  table_name: string;
  engine: string | null;
  table_collation: string | null;
}

interface PacketRow {
  max_allowed_packet: number | string;
}

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is required for npm run db:info');
  }

  const parsed = new URL(url);
  const connection = await mariadb.createConnection({
    host: parsed.hostname,
    port: Number.parseInt(parsed.port || '3306', 10),
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: decodeURIComponent(parsed.pathname.slice(1)),
    allowPublicKeyRetrieval: true,
  });
  try {
    const versionRows = await connection.query<VersionRow[]>(
      'SELECT VERSION() AS version',
    );
    const tables = await connection.query<TableRow[]>(
      `SELECT TABLE_NAME AS table_name, ENGINE AS engine, TABLE_COLLATION AS table_collation
       FROM INFORMATION_SCHEMA.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
         AND TABLE_NAME <> '_prisma_migrations'
       ORDER BY TABLE_NAME`,
    );
    const packetRows = await connection.query<PacketRow[]>(
      'SELECT @@max_allowed_packet AS max_allowed_packet',
    );

    console.log(`Server: ${versionRows[0]?.version ?? 'unknown'}`);
    console.log(`Tables: ${tables.length}`);
    for (const table of tables) {
      console.log(
        `- ${table.table_name}: ${table.engine ?? '?'} / ${
          table.table_collation ?? '?'
        }`,
      );
    }

    const maxPacket = Number(packetRows[0]?.max_allowed_packet ?? 0);
    const required = PROGRAM_IMAGE_MAX_STORED_BYTES;
    console.log(
      `max_allowed_packet: ${maxPacket} bytes (required >= ${required} bytes for one processed image)`,
    );
    if (!Number.isFinite(maxPacket) || maxPacket < required) {
      console.warn(
        `WARNING: max_allowed_packet is too small for a ${required}-byte program image. ` +
          'Raise it on the MySQL/MariaDB server before uploading images.',
      );
    }
  } finally {
    await connection.end();
  }
}

await main();
