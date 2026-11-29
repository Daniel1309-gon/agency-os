import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { AdminService } from '../../modules/admin/admin.service.js';
import { AuthService } from '../../modules/auth/auth.service.js';
import { AuditService } from '../../common/audit/audit.service.js';
import { AuthVersionService } from '../../common/auth/auth-version.service.js';
import { hashToken } from '../../common/auth/crypto.js';
import { ShiftAccessService } from '../../common/auth/shift-access.service.js';
import { RealtimeService } from '../../modules/realtime/realtime.service.js';
import { auditLog, refreshTokens, users } from '../../database/schema/index.js';
import { createTestContext, createUser, destroyTestContext, resetDatabase, seedRoles, type TestContext } from '../support/harness.js';

let ctx: TestContext;
let admin: AdminService;

beforeAll(async () => {
  ctx = await createTestContext();
  admin = new AdminService(ctx.database, ctx.config, new AuditService(ctx.database), new AuthVersionService(ctx.database, new RealtimeService(ctx.database)));
});

afterAll(async () => {
  await destroyTestContext(ctx);
});

beforeEach(async () => {
  await resetDatabase(ctx);
  await seedRoles(ctx);
});

async function stored(id: string) {
  const [row] = await ctx.db.select({ status: users.status, authVersion: users.authVersion }).from(users).where(eq(users.id, id));
  return row;
}

async function auditCount(action: 'user.enabled' | 'user.disabled', entityId: string) {
  const rows = await ctx.db.select({ id: auditLog.id, actorUserId: auditLog.actorUserId }).from(auditLog).where(and(eq(auditLog.action, action), eq(auditLog.entityId, entityId)));
  return rows;
}

describe('AdminService.enableUser', () => {
  it('reactivates a disabled user, audits it and bumps the auth version', async () => {
    const actor = await createUser(ctx, { role: 'ADMIN' });
    const target = await createUser(ctx, { status: 'DISABLED' });
    const before = await stored(target.id);

    const result = await admin.enableUser(target.id, actor.id);

    expect(result).toEqual({ id: target.id, status: 'ACTIVE' });
    const after = await stored(target.id);
    expect(after.status).toBe('ACTIVE');
    expect(after.authVersion).toBe(before.authVersion + 1);
    const audits = await auditCount('user.enabled', target.id);
    expect(audits).toHaveLength(1);
    expect(audits[0].actorUserId).toBe(actor.id);
  });

  it('refuses a user that is not disabled with 409 and changes nothing', async () => {
    const actor = await createUser(ctx, { role: 'ADMIN' });
    const target = await createUser(ctx, { status: 'ACTIVE' });
    const before = await stored(target.id);

    await expect(admin.enableUser(target.id, actor.id)).rejects.toBeInstanceOf(ConflictException);

    expect(await stored(target.id)).toEqual(before);
    expect(await auditCount('user.enabled', target.id)).toHaveLength(0);
  });

  it('refuses a missing user with 404', async () => {
    const actor = await createUser(ctx, { role: 'ADMIN' });
    await expect(admin.enableUser(randomUUID(), actor.id)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('refuses a SUSPENDED user with 409 and changes nothing', async () => {
    const actor = await createUser(ctx, { role: 'ADMIN' });
    const target = await createUser(ctx, { status: 'SUSPENDED' });
    const before = await stored(target.id);

    await expect(admin.enableUser(target.id, actor.id)).rejects.toBeInstanceOf(ConflictException);

    expect(await stored(target.id)).toEqual(before);
    expect(await auditCount('user.enabled', target.id)).toHaveLength(0);
  });

  it('refuses a soft-deleted DISABLED user with 404 and changes nothing', async () => {
    const actor = await createUser(ctx, { role: 'ADMIN' });
    const target = await createUser(ctx, { status: 'DISABLED' });
    await ctx.db.update(users).set({ deletedAt: new Date() }).where(eq(users.id, target.id));
    const before = await stored(target.id);

    await expect(admin.enableUser(target.id, actor.id)).rejects.toBeInstanceOf(NotFoundException);

    expect(await stored(target.id)).toEqual(before);
    expect(await auditCount('user.enabled', target.id)).toHaveLength(0);
  });

  it('prevents a pre-disable refresh token from minting a session after disable and reactivation', async () => {
    const actor = await createUser(ctx, { role: 'ADMIN' });
    const target = await createUser(ctx, { status: 'ACTIVE' });
    const rawRefresh = 'pre-disable-refresh-token-regression-0123456789';
    await ctx.db.insert(refreshTokens).values({
      userId: target.id,
      tokenHash: hashToken(rawRefresh),
      familyId: randomUUID(),
      expiresAt: new Date(Date.now() + 7 * 86_400_000),
    });

    await admin.disableUser(target.id, actor.id);
    await admin.enableUser(target.id, actor.id);

    const unrevoked = await ctx.db
      .select({ id: refreshTokens.id })
      .from(refreshTokens)
      .where(and(eq(refreshTokens.userId, target.id), isNull(refreshTokens.revokedAt)));
    expect(unrevoked).toHaveLength(0);

    const auth = new AuthService(
      ctx.database,
      ctx.config,
      ctx.redis,
      new ShiftAccessService(ctx.database),
      new AuthVersionService(ctx.database, new RealtimeService(ctx.database)),
      new AuditService(ctx.database),
    );
    await expect(auth.refresh(rawRefresh, '127.0.0.1', 'test-agent')).rejects.toBeInstanceOf(ConflictException);
  });

  it('revokes legacy unrevoked refresh tokens held by an already-disabled user upon reactivation', async () => {
    const actor = await createUser(ctx, { role: 'ADMIN' });
    const target = await createUser(ctx, { status: 'DISABLED' });
    const rawRefresh = 'legacy-disabled-refresh-token-regression-9876543210';
    await ctx.db.insert(refreshTokens).values({
      userId: target.id,
      tokenHash: hashToken(rawRefresh),
      familyId: randomUUID(),
      expiresAt: new Date(Date.now() + 7 * 86_400_000),
    });

    await admin.enableUser(target.id, actor.id);

    const unrevoked = await ctx.db
      .select({ id: refreshTokens.id })
      .from(refreshTokens)
      .where(and(eq(refreshTokens.userId, target.id), isNull(refreshTokens.revokedAt)));
    expect(unrevoked).toHaveLength(0);

    const auth = new AuthService(
      ctx.database,
      ctx.config,
      ctx.redis,
      new ShiftAccessService(ctx.database),
      new AuthVersionService(ctx.database, new RealtimeService(ctx.database)),
      new AuditService(ctx.database),
    );
    await expect(auth.refresh(rawRefresh, '127.0.0.1', 'test-agent')).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('AdminService.disableUser (preserved)', () => {
  it('still disables an active user, audits it and bumps the auth version', async () => {
    const actor = await createUser(ctx, { role: 'ADMIN' });
    const target = await createUser(ctx);
    const before = await stored(target.id);

    expect(await admin.disableUser(target.id, actor.id)).toEqual({ id: target.id, status: 'DISABLED' });
    const after = await stored(target.id);
    expect(after.status).toBe('DISABLED');
    expect(after.authVersion).toBe(before.authVersion + 1);
    expect(await auditCount('user.disabled', target.id)).toHaveLength(1);
  });
});
