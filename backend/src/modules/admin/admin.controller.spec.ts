import { ForbiddenException, RequestMethod } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { IS_PUBLIC_KEY, REQUIRED_PERMISSIONS_KEY, STATION_AUTH_KEY } from '../../common/auth/decorators.js';
import { PermissionsGuard } from '../../common/auth/guards.js';
import { rolePermissionCodes } from '../../database/seeds/role-permissions.js';
import { AdminController } from './admin.controller.js';

describe('AdminController.enable access policy', () => {
  const reflector = new Reflector();
  const handler = AdminController.prototype.enable;

  it('declares POST users/:id/enable protected by users.disable and not public', () => {
    expect(Reflect.getMetadata('path', handler)).toBe('users/:id/enable');
    expect(Reflect.getMetadata('method', handler)).toBe(RequestMethod.POST);
    expect(reflector.getAllAndOverride(REQUIRED_PERMISSIONS_KEY, [handler, AdminController])).toEqual(['users.disable']);
    expect(reflector.getAllAndOverride(IS_PUBLIC_KEY, [handler, AdminController])).toBeUndefined();
    expect(reflector.getAllAndOverride(STATION_AUTH_KEY, [handler, AdminController])).toBeUndefined();
  });

  it('allows holders of users.disable and denies all non-admin seeded roles', async () => {
    const audit = { record: async () => undefined };
    const guard = new PermissionsGuard(reflector, audit as never);
    const contextFor = (permissions: readonly string[]) => ({
      getHandler: () => handler,
      getClass: () => AdminController,
      switchToHttp: () => ({
        getRequest: () => ({
          user: { sub: 'actor-1', role: 'TEST', permissions: [...permissions] },
          ip: '127.0.0.1',
          id: 'req-1',
          raw: { url: '/api/v1/users/u1/enable' },
        }),
      }),
    });

    await expect(guard.canActivate(contextFor(['users.disable']) as never)).resolves.toBe(true);
    for (const role of ['DIRECTOR_OPERATIVO', 'COORDINADOR', 'OPERADOR', 'CAFETERIA'] as const) {
      await expect(guard.canActivate(contextFor(rolePermissionCodes[role]) as never)).rejects.toBeInstanceOf(ForbiddenException);
    }
  });
});
