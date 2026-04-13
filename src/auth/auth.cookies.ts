import { ConfigService } from '@nestjs/config';
import type { CookieOptions } from 'express';

export const ACCESS_COOKIE_NAME = 'access_token';
export const REFRESH_COOKIE_NAME = 'refresh_token';

export function buildAuthCookieOptions(
  config: ConfigService,
  overrides?: Partial<CookieOptions>,
): CookieOptions {
  const secure = config.get<boolean>('COOKIE_SECURE') ?? false;
  const domain = (config.get<string>('COOKIE_DOMAIN') ?? '').trim() || undefined;
  return {
    httpOnly: true,
    secure,
    sameSite: 'strict',
    domain,
    path: '/',
    ...overrides,
  };
}

