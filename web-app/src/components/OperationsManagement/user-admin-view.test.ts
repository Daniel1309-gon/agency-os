import { describe, expect, it } from 'vitest';
import { canReactivateUser, canResetPassword, passwordResetError } from './user-admin-view';

describe('canResetPassword', () => {
  it('requires users.update or the wildcard', () => {
    expect(canResetPassword(['users.update'])).toBe(true);
    expect(canResetPassword(['*'])).toBe(true);
    expect(canResetPassword(['users.read', 'users.disable'])).toBe(false);
  });
});

describe('canReactivateUser', () => {
  it('shows only for DISABLED users when the viewer holds users.disable', () => {
    expect(canReactivateUser(['users.disable'], 'DISABLED')).toBe(true);
    expect(canReactivateUser(['*'], 'DISABLED')).toBe(true);
    expect(canReactivateUser(['users.disable'], 'ACTIVE')).toBe(false);
    expect(canReactivateUser(['users.disable'], 'SUSPENDED')).toBe(false);
    expect(canReactivateUser(['users.update'], 'DISABLED')).toBe(false);
  });
});

describe('passwordResetError', () => {
  it('accepts 12 to 72 characters', () => {
    expect(passwordResetError('a'.repeat(12))).toBeNull();
    expect(passwordResetError('a'.repeat(72))).toBeNull();
  });
  it('rejects shorter or longer passwords', () => {
    expect(passwordResetError('a'.repeat(11))).toBe('La contraseña debe tener entre 12 y 72 caracteres.');
    expect(passwordResetError('a'.repeat(73))).toBe('La contraseña debe tener entre 12 y 72 caracteres.');
  });
});
