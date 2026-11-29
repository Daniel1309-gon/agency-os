import { useState, type FormEvent } from 'react';
import type { ManagedUser } from '@agency-os/shared';
import { ApiError, apiClient } from '../../services/api-client';
import { errorMessage } from './management-view';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, passwordResetError } from './user-admin-view';

interface UserPasswordResetFormProps {
  target: ManagedUser;
  onClose: () => void;
  onDone: (message: string) => void;
}

/**
 * La contraseña vive solo en el estado de este componente: el padre lo desmonta
 * al cerrar, así que el valor no sobrevive al formulario ni se registra.
 */
export function UserPasswordResetForm({ target, onClose, onDone }: UserPasswordResetFormProps) {
  const [password, setPassword] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = passwordResetError(password);
    if (invalid) {
      setError(invalid);
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await apiClient.request('/auth/password/reset', { method: 'POST', body: JSON.stringify({ userId: target.id, newPassword: password }) });
      setPassword('');
      onDone(`Contraseña de ${target.fullName} restablecida. Deberá cambiarla en su próximo acceso.`);
    } catch (nextError) {
      setError(nextError instanceof ApiError ? nextError.message : errorMessage(nextError, 'No pudimos restablecer la contraseña.'));
    } finally {
      setIsSaving(false);
    }
  }

  function close() {
    setPassword('');
    onClose();
  }

  return (
    <form className="management-form" onSubmit={(event) => void submit(event)} autoComplete="off">
      <div className="management-form__heading"><div><span className="panel-kicker">Restablecer contraseña</span><strong>{target.fullName}</strong></div><button className="quiet-button" type="button" onClick={close}>Cerrar</button></div>
      {error && <p className="form-notice form-notice--error" role="alert">{error}</p>}
      <div className="management-form__grid">
        <label><span>Nueva contraseña temporal</span><input required autoFocus minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      </div>
      <p className="management-panel__note">El usuario deberá cambiarla en su próximo inicio de sesión. Entréguela por un canal seguro.</p>
      <div className="management-form__actions"><button className="primary-button" type="submit" disabled={isSaving}>{isSaving ? 'Guardando…' : 'Restablecer contraseña'} <span aria-hidden="true">↗</span></button></div>
    </form>
  );
}
