import { Body, Controller, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  buildAuthCookieOptions,
} from './auth.cookies';
import { RefreshTokenGuard } from './guards/refresh-token.guard';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Throttle({ login: { ttl: 60_000, limit: 20 } })
  @Post('register')
  @ApiOperation({ summary: 'Register a new user' })
  async register(@Body() dto: RegisterDto) {
    return this.auth.register(dto.email, dto.password);
  }

  @Throttle({ login: { ttl: 60_000, limit: 10 } })
  @HttpCode(200)
  @Post('login')
  @ApiOperation({ summary: 'Login and set auth cookies' })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.auth.login(dto.email, dto.password);
    this.setAuthCookies(res, result.accessToken, result.refreshToken, result.refreshExpiresAt);
    return { user: result.user };
  }

  @UseGuards(RefreshTokenGuard)
  @HttpCode(200)
  @Post('refresh')
  @ApiOperation({ summary: 'Rotate refresh token and set new auth cookies' })
  @ApiCookieAuth('access_token')
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const user = req.user as any;
    const result = await this.auth.rotateRefreshToken(user);
    this.setAuthCookies(res, result.accessToken, result.refreshToken, result.refreshExpiresAt);
    return { user: result.user };
  }

  @UseGuards(RefreshTokenGuard)
  @HttpCode(200)
  @Post('logout')
  @ApiOperation({ summary: 'Logout (revoke current refresh token) and clear cookies' })
  @ApiCookieAuth('access_token')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const user = req.user as any;
    await this.auth.logoutCurrentRefreshToken({ userId: user.userId, tokenId: user.tokenId });
    this.clearAuthCookies(res);
    return { ok: true };
  }

  private setAuthCookies(res: Response, access: string, refresh: string, refreshExpiresAt: Date) {
    const base = buildAuthCookieOptions(this.config);
    res.cookie(ACCESS_COOKIE_NAME, access, {
      ...base,
      maxAge: 15 * 60 * 1000,
    });
    res.cookie(REFRESH_COOKIE_NAME, refresh, {
      ...base,
      maxAge: refreshExpiresAt.getTime() - Date.now(),
    });
  }

  private clearAuthCookies(res: Response) {
    const base = buildAuthCookieOptions(this.config);
    res.clearCookie(ACCESS_COOKIE_NAME, base);
    res.clearCookie(REFRESH_COOKIE_NAME, base);
  }
}

