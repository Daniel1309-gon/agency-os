import { Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service.js';
import { refreshTokens, users } from '../../database/schema/index.js';
import { RealtimeService } from '../../modules/realtime/realtime.service.js';

/**
 * Sube `users.auth_version` y corta los sockets del usuario. Cualquier token
 * emitido antes deja de servir, tanto en HTTP (JwtAuthGuard) como al reconectar
 * el WebSocket (RealtimeGateway).
 */
@Injectable()
export class AuthVersionService {
  constructor(
    private readonly db: DatabaseService,
    private readonly realtime: RealtimeService,
  ) {}

  async bump(userId: string): Promise<void> {
    await this.db.db
      .update(users)
      .set({ authVersion: sql`${users.authVersion} + 1` })
      .where(eq(users.id, userId));
    this.realtime.disconnectUser(userId);
  }

  /**
   * Revoca todos los refresh tokens activos del usuario. Acepta un `tx` de Drizzle
   * para ejecutarse en la misma transacción que un cambio de estado (`disable`/`enable`)
   * y evitar cualquier ventana en la que un token previo vuelva a ser válido.
   */
  async revokeUserRefreshTokens(
    userId: string,
    reason = 'ADMIN_REVOKE',
    executor: Pick<DatabaseService['db'], 'update'> = this.db.db,
  ): Promise<void> {
    await executor
      .update(refreshTokens)
      .set({ revokedAt: new Date(), revokedReason: reason })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  }
}
