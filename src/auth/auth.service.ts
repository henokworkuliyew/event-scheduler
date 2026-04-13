import { ConflictException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as argon2 from 'argon2';
import { User } from './entities/user.entity';
import { RefreshToken } from './entities/refresh-token.entity';
import { TokenService } from './token.service';

type IssueTokensResult = {
  accessToken: string;
  refreshToken: string;
  refreshTokenId: string;
  refreshExpiresAt: Date;
};

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(RefreshToken) private readonly refreshTokens: Repository<RefreshToken>,
    private readonly tokens: TokenService,
  ) {}

  private normalizeEmail(email: string) {
    return email.trim().toLowerCase();
  }

  async register(email: string, password: string) {
    const normalized = this.normalizeEmail(email);
    const existing = await this.users.findOne({ where: { email: normalized } });
    if (existing) throw new ConflictException('Email already registered');

    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    const user = this.users.create({ email: normalized, passwordHash, role: 'user' });
    const saved = await this.users.save(user);
    return { id: saved.id, email: saved.email, role: saved.role };
  }

  async validateUser(email: string, password: string) {
    const normalized = this.normalizeEmail(email);
    const user = await this.users.findOne({ where: { email: normalized } });
    if (!user) {
      this.logger.warn(`Auth failed (unknown email): ${normalized}`);
      throw new UnauthorizedException('Invalid credentials');
    }
    const ok = await argon2.verify(user.passwordHash, password);
    if (!ok) {
      this.logger.warn(`Auth failed (bad password): userId=${user.id}`);
      throw new UnauthorizedException('Invalid credentials');
    }
    return user;
  }

  private async issueTokensForUser(user: User): Promise<IssueTokensResult> {
    const refreshTokenId = globalThis.crypto?.randomUUID
      ? globalThis.crypto.randomUUID()
      : (await import('node:crypto')).randomUUID();
    const refreshToken = await this.tokens.signRefreshToken(
      { sub: user.id, tv: user.tokenVersion },
      refreshTokenId,
    );
    const accessToken = await this.tokens.signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    const refreshExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const tokenHash = await argon2.hash(refreshToken, { type: argon2.argon2id });
    await this.refreshTokens.save(
      this.refreshTokens.create({
        id: refreshTokenId,
        userId: user.id,
        tokenHash,
        expiresAt: refreshExpiresAt,
        revokedAt: null,
        replacedByTokenId: null,
        tokenVersion: user.tokenVersion,
      }),
    );

    return { accessToken, refreshToken, refreshTokenId, refreshExpiresAt };
  }

  async login(email: string, password: string) {
    const user = await this.validateUser(email, password);
    const issued = await this.issueTokensForUser(user);
    return { user: { id: user.id, email: user.email, role: user.role }, ...issued };
  }

  private async revokeAllForUser(userId: string) {
    await this.refreshTokens
      .createQueryBuilder()
      .update(RefreshToken)
      .set({ revokedAt: () => 'NOW()' })
      .where('userId = :userId', { userId })
      .andWhere('revokedAt IS NULL')
      .execute();
    await this.users.increment({ id: userId }, 'tokenVersion', 1);
  }

  async rotateRefreshToken(input: {
    userId: string;
    tokenVersion: number;
    refreshToken: string;
    tokenId: string;
  }) {
    const user = await this.users.findOne({ where: { id: input.userId } });
    if (!user) throw new UnauthorizedException();

    // tokenVersion mismatch = old token after global revocation
    if (input.tokenVersion !== user.tokenVersion) throw new UnauthorizedException();

    const stored = await this.refreshTokens.findOne({
      where: { id: input.tokenId, userId: input.userId },
    });

    if (!stored) {
      await this.revokeAllForUser(input.userId);
      throw new UnauthorizedException();
    }

    // Reuse detection: using an already-revoked token is suspicious
    if (stored.revokedAt) {
      await this.revokeAllForUser(input.userId);
      throw new UnauthorizedException();
    }

    const hashOk = await argon2.verify(stored.tokenHash, input.refreshToken);
    if (!hashOk) {
      await this.revokeAllForUser(input.userId);
      throw new UnauthorizedException();
    }

    // Rotate: revoke old, issue new
    const issued = await this.issueTokensForUser(user);
    stored.revokedAt = new Date();
    stored.replacedByTokenId = issued.refreshTokenId;
    await this.refreshTokens.save(stored);

    return { user: { id: user.id, email: user.email, role: user.role }, ...issued };
  }

  async logoutCurrentRefreshToken(input: { userId: string; tokenId: string }) {
    await this.refreshTokens
      .createQueryBuilder()
      .update(RefreshToken)
      .set({ revokedAt: () => 'NOW()' })
      .where('id = :id', { id: input.tokenId })
      .andWhere('userId = :userId', { userId: input.userId })
      .andWhere('revokedAt IS NULL')
      .execute();
  }
}

