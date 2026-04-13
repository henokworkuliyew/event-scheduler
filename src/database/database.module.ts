import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { User } from '../auth/entities/user.entity';
import { RefreshToken } from '../auth/entities/refresh-token.entity';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const isProd = config.get<string>('NODE_ENV') === 'production';
        const ssl = config.get<boolean>('DB_SSL') ?? false;
        const databaseUrl = (config.get<string>('DATABASE_URL') ?? '').trim();

        return databaseUrl
          ? {
              type: 'postgres' as const,
              url: databaseUrl,
              ssl: ssl ? { rejectUnauthorized: false } : { rejectUnauthorized: false },
              entities: [User, RefreshToken],
              synchronize: !isProd,
              logging: !isProd ? ['error', 'warn'] : ['error'],
            }
          : {
          type: 'postgres',
          host: config.getOrThrow<string>('DB_HOST'),
          port: Number(config.getOrThrow<number>('DB_PORT')),
          username: config.getOrThrow<string>('DB_USERNAME'),
          password: config.getOrThrow<string>('DB_PASSWORD'),
          database: config.getOrThrow<string>('DB_NAME'),
          ssl: ssl ? { rejectUnauthorized: false } : false,
          entities: [User, RefreshToken],
          synchronize: !isProd,
          logging: !isProd ? ['error', 'warn'] : ['error'],
        };
      },
    }),
  ],
})
export class DatabaseModule {}

