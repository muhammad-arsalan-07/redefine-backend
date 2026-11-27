import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../generated/prisma/client.js';

function poolSettings(url: string, configService: ConfigService) {
  const parsed = new URL(url);

  return {
    host: parsed.hostname,
    port: Number.parseInt(parsed.port || '3306', 10),
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: decodeURIComponent(parsed.pathname.slice(1)),
    connectionLimit: configService.getOrThrow<number>(
      'database.pool.connectionLimit',
    ),
    acquireTimeout: configService.getOrThrow<number>(
      'database.pool.acquireTimeoutMs',
    ),
    idleTimeout: configService.getOrThrow<number>(
      'database.pool.idleTimeoutMs',
    ),
    connectTimeout: 10_000,
    // Local MySQL 8 uses caching_sha2_password over unencrypted TCP.
    allowPublicKeyRetrieval: true,
    // DATE/DATETIME values are treated as UTC at the driver boundary.
    timezone: 'Z',
  };
}

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(configService: ConfigService) {
    const url = configService.getOrThrow<string>('database.url');

    super({
      adapter: new PrismaMariaDb(poolSettings(url, configService)),
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /** Parameterless ping used only by the health check. Never logs SQL or credentials. */
  async ping(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
