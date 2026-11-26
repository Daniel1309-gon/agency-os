import { describe, expect, it } from 'vitest';
import type { CrewRecord } from '@agency-os/shared';
import {
  allowedPurposes,
  buildChannelCreatePayload,
  buildChannelUpdatePayload,
  canCreateCrewless,
  canInspectDrift,
  manageableCrews,
  summarizeDrift,
  type ChannelFormValues,
} from './rocketchat-channels-view';

const CREW_A = '11111111-1111-1111-1111-111111111111';
const CREW_B = '22222222-2222-2222-2222-222222222222';
const COORD = '33333333-3333-3333-3333-333333333333';

const crew = (id: string, coordinatorId: string | null, isActive = true): CrewRecord => ({
  id, name: `Cuadrilla ${id.slice(0, 1)}`, coordinatorId, isActive, createdAt: '', updatedAt: '', createdBy: null, updatedBy: null,
});

const base: ChannelFormValues = { crewId: '', rcRoomId: '  abc123  ', name: '  General  ', type: 'CHANNEL', purpose: 'GENERAL' };

describe('crewless channels by role', () => {
  it('allows only ADMIN and DIRECTOR_OPERATIVO to create channels without a crew', () => {
    expect(canCreateCrewless('ADMIN')).toBe(true);
    expect(canCreateCrewless('DIRECTOR_OPERATIVO')).toBe(true);
    expect(canCreateCrewless('COORDINADOR')).toBe(false);
    expect(canCreateCrewless('OPERADOR')).toBe(false);
  });

  it('limits a coordinator to their active crews and CREW purpose', () => {
    const crews = [crew(CREW_A, COORD), crew(CREW_B, 'x'), crew('44444444-4444-4444-4444-444444444444', COORD, false)];
    expect(manageableCrews(crews, 'COORDINADOR', COORD).map((item) => item.id)).toEqual([CREW_A]);
    expect(manageableCrews(crews, 'ADMIN', COORD).map((item) => item.id)).toEqual([CREW_A, CREW_B]);
    expect(allowedPurposes('COORDINADOR')).toEqual(['CREW']);
    expect(allowedPurposes('ADMIN')).toEqual(['CREW', 'ALERTS', 'GENERAL', 'BOT']);
  });
});

describe('channel create payload', () => {
  it('trims fields and omits an empty crew for global roles', () => {
    expect(buildChannelCreatePayload(base, 'ADMIN')).toEqual({ rcRoomId: 'abc123', name: 'General', type: 'CHANNEL', purpose: 'GENERAL' });
    expect(buildChannelCreatePayload({ ...base, crewId: CREW_A }, 'DIRECTOR_OPERATIVO')).toMatchObject({ crewId: CREW_A });
  });

  it('requires a crew and CREW purpose for coordinators', () => {
    expect(() => buildChannelCreatePayload(base, 'COORDINADOR')).toThrow('Elige una de tus cuadrillas');
    expect(() => buildChannelCreatePayload({ ...base, crewId: CREW_A }, 'COORDINADOR')).toThrow('propósito Cuadrilla');
    expect(buildChannelCreatePayload({ ...base, crewId: CREW_A, purpose: 'CREW' }, 'COORDINADOR')).toEqual({ crewId: CREW_A, rcRoomId: 'abc123', name: 'General', type: 'CHANNEL', purpose: 'CREW' });
  });

  it('rejects empty or overlong room id and name', () => {
    expect(() => buildChannelCreatePayload({ ...base, rcRoomId: '   ' }, 'ADMIN')).toThrow('ID de sala');
    expect(() => buildChannelCreatePayload({ ...base, name: ' ' }, 'ADMIN')).toThrow('nombre');
    expect(() => buildChannelCreatePayload({ ...base, name: 'a'.repeat(161) }, 'ADMIN')).toThrow('160');
  });
});

describe('channel update payload', () => {
  const existing = { crewId: CREW_A, name: 'General', purpose: 'GENERAL' as const };

  it('sends only changed fields and null to unlink a crew', () => {
    expect(buildChannelUpdatePayload(existing, { crewId: '', name: ' Nuevo ', purpose: 'GENERAL' }, 'ADMIN')).toEqual({ crewId: null, name: 'Nuevo' });
    expect(() => buildChannelUpdatePayload(existing, { crewId: CREW_A, name: 'General', purpose: 'GENERAL' }, 'ADMIN')).toThrow('No hay cambios');
  });

  it('keeps coordinators from unlinking the crew', () => {
    expect(() => buildChannelUpdatePayload({ ...existing, purpose: 'CREW' }, { crewId: '', name: 'General', purpose: 'CREW' }, 'COORDINADOR')).toThrow('Elige una de tus cuadrillas');
  });
});

describe('drift', () => {
  it('applies only to crew channels that are not DMs', () => {
    expect(canInspectDrift({ crewId: CREW_A, type: 'GROUP' })).toBe(true);
    expect(canInspectDrift({ crewId: null, type: 'GROUP' })).toBe(false);
    expect(canInspectDrift({ crewId: CREW_A, type: 'DM' })).toBe(false);
  });

  it('summarizes the reported differences', () => {
    const report = { inSyncCount: 4, driftCount: 3, missingInRocketChat: [{ userId: 'u', fullName: 'Ana', rocketchatUserId: 'r' }], unlinkedCrewMembers: [{ userId: 'v', fullName: 'Luis' }], unexpectedInRocketChat: [{ rocketchatUserId: 'z', username: 'zeta', name: null }] };
    expect(summarizeDrift(report)).toBe('3 diferencias: 1 sin agregar en Rocket.Chat, 1 sin cuenta de Rocket.Chat vinculada, 1 sobrante en la sala. 4 miembros coinciden.');
    expect(summarizeDrift({ ...report, driftCount: 0, missingInRocketChat: [], unlinkedCrewMembers: [], unexpectedInRocketChat: [] })).toBe('Sin diferencias: los 4 miembros coinciden.');
  });
});
