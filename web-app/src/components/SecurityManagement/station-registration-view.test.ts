import { describe, expect, it } from 'vitest';
import { canRegisterCertificate, enrollmentCodeNotice, normalizeCertFingerprint, validateCertificateForm, validateStationForm } from './station-registration-view';

const HEX = 'ab'.repeat(32);

describe('normalizeCertFingerprint', () => {
  it('lowercases and strips colons and whitespace', () => {
    expect(normalizeCertFingerprint(` ${'AB:'.repeat(31)}AB `)).toBe(HEX);
    expect(normalizeCertFingerprint('AB CD')).toBe('abcd');
  });
});

describe('validateCertificateForm', () => {
  it('accepts a 64-hex fingerprint and returns the normalized body', () => {
    expect(validateCertificateForm({ certFingerprint: HEX.toUpperCase(), certNotAfter: '' })).toEqual({ ok: true, body: { certFingerprint: HEX } });
  });

  it('rejects fingerprints that are not 64 hex characters', () => {
    expect(validateCertificateForm({ certFingerprint: 'ab'.repeat(31), certNotAfter: '' })).toEqual({ ok: false, error: 'La huella debe ser el SHA-256 del certificado: 64 caracteres hexadecimales.' });
    expect(validateCertificateForm({ certFingerprint: 'zz'.repeat(32), certNotAfter: '' }).ok).toBe(false);
    expect(validateCertificateForm({ certFingerprint: '', certNotAfter: '' }).ok).toBe(false);
  });

  it('converts an optional Bogota expiry to ISO and rejects invalid dates', () => {
    const result = validateCertificateForm({ certFingerprint: HEX, certNotAfter: '2027-01-31T10:00' });
    expect(result.ok && result.body.certNotAfter).toBe('2027-01-31T15:00:00.000Z');
    expect(validateCertificateForm({ certFingerprint: HEX, certNotAfter: 'nope' })).toEqual({ ok: false, error: 'La fecha de vencimiento no es válida.' });
  });
});

describe('validateStationForm', () => {
  it('trims fields and defaults to STATION', () => {
    expect(validateStationForm({ hostname: ' PC-01 ', label: ' Caja 1 ', deviceKind: 'STATION' })).toEqual({ ok: true, body: { hostname: 'PC-01', label: 'Caja 1', deviceKind: 'STATION' } });
  });

  it('requires hostname and label within backend limits', () => {
    expect(validateStationForm({ hostname: '  ', label: 'x', deviceKind: 'STATION' })).toEqual({ ok: false, error: 'Indica el nombre de equipo (hostname).' });
    expect(validateStationForm({ hostname: 'pc', label: '', deviceKind: 'ADMIN' })).toEqual({ ok: false, error: 'Indica una etiqueta para el equipo.' });
    expect(validateStationForm({ hostname: 'a'.repeat(256), label: 'x', deviceKind: 'STATION' }).ok).toBe(false);
    expect(validateStationForm({ hostname: 'pc', label: 'a'.repeat(161), deviceKind: 'STATION' }).ok).toBe(false);
  });
});

describe('canRegisterCertificate', () => {
  it('only allows approved devices, as the backend requires', () => {
    expect(canRegisterCertificate('APPROVED')).toBe(true);
    expect(canRegisterCertificate('PENDING')).toBe(false);
    expect(canRegisterCertificate('REVOKED')).toBe(false);
  });
});

describe('enrollmentCodeNotice', () => {
  it('states the code is shown once and when it expires', () => {
    const notice = enrollmentCodeNotice('2026-11-25T15:15:00.000Z');
    expect(notice).toContain('solo se muestra ahora');
    expect(notice).toContain('--enroll-code-file');
  });
});
