import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { REFRESH_COOKIE_NAME } from '../auth.cookies';
import type { RefreshTokenPayload } from '../token.service';

function cookieExtractor(name: string) {
  return (req: any): string | null => {
    return (req?.cookies?.[name] as string | undefined) ?? null;
  };
}

@Injectable()
export class RefreshTokenStrategy extends PassportStrategy(Strategy, 'refresh') {
  constructor(config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([cookieExtractor(REFRESH_COOKIE_NAME)]),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      passReqToCallback: true,
    });
  }

  validate(req: any, payload: RefreshTokenPayload) {
    const token = (req?.cookies?.[REFRESH_COOKIE_NAME] as string | undefined) ?? null;
    // passport-jwt places jwtid in payload as "jti"
    const tokenId = (payload as any)?.jti as string | undefined;
    if (!payload?.sub || !token || !tokenId) throw new UnauthorizedException();
    return { userId: payload.sub, tokenVersion: payload.tv, refreshToken: token, tokenId };
  }
}

