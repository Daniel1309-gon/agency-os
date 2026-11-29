import { canManage } from './management-view';

/** Mismo permiso que exige `POST /auth/password/reset`. */
export function canResetPassword(permissions: string[]): boolean {
  return canManage(permissions, 'users.update');
}

/** `POST /users/:id/enable` exige `users.disable` y solo acepta usuarios DISABLED. */
export function canReactivateUser(permissions: string[], status: string): boolean {
  return status === 'DISABLED' && canManage(permissions, 'users.disable');
}

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 72;

export function passwordResetError(password: string): string | null {
  return password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH
    ? 'La contraseña debe tener entre 12 y 72 caracteres.'
    : null;
}
