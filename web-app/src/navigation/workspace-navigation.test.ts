import { describe, expect, it } from 'vitest';
import { defaultWorkspaceRoute, getWorkspaceRoutes, groupWorkspaceRoutes, isPlainLeftClick, resolveWorkspaceRoute } from './workspace-navigation';

const noModifiers = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };

describe('workspace navigation', () => {
  it('orders the first useful route by role', () => {
    expect(defaultWorkspaceRoute('OPERADOR', ['profiles.read']).path).toBe('/app/perfiles');
    expect(defaultWorkspaceRoute('COORDINADOR', ['operators.monitor']).path).toBe('/app/equipo');
    expect(defaultWorkspaceRoute('CAFETERIA', ['cafeteria.manage']).path).toBe('/app/pedidos');
    expect(defaultWorkspaceRoute('DIRECTOR_OPERATIVO', ['metrics.audit']).path).toBe('/app/metricas');
    expect(defaultWorkspaceRoute('ADMIN', ['*']).path).toBe('/app/metricas');
    expect(getWorkspaceRoutes('ADMIN', ['*']).map((route) => route.path)).toEqual([
      '/app/metricas',
      '/app/usuarios',
      '/app/perfiles',
      '/app/asignaciones',
      '/app/cuadrillas',
      '/app/turnos',
      '/app/nomina',
      '/app/ventas',
      '/app/inventario',
      '/app/icebreakers-revision',
      '/app/mensajes',
      '/app/canales',
      '/app/seguridad',
      '/app/acceso-ip',
      '/app/entregas',
      '/app/auditoria',
    ]);
  });

  it('hides the crew section from roles without crews.read', () => {
    expect(getWorkspaceRoutes('ADMIN', ['*']).some((route) => route.path === '/app/cuadrillas')).toBe(true);
    expect(getWorkspaceRoutes('COORDINADOR', ['crews.read']).map((route) => route.path)).toContain('/app/cuadrillas');
    expect(getWorkspaceRoutes('OPERADOR', ['profiles.read', 'shifts.read']).map((route) => route.path)).not.toContain('/app/cuadrillas');
  });

  it('filters routes by effective permission', () => {
    const routes = getWorkspaceRoutes('ADMIN', ['metrics.audit', 'audit.read']);

    expect(routes.map((route) => route.path)).toEqual(['/app/metricas', '/app/auditoria']);
  });

  it('gates all cafeteria pages behind cafeteria.manage with no pending placeholders', () => {
    const routes = getWorkspaceRoutes('CAFETERIA', ['cafeteria.manage']);

    expect(routes.map((route) => route.path)).toEqual(['/app/pedidos', '/app/menu', '/app/ventas', '/app/inventario']);
    expect(routes.every((route) => !route.pending && route.permission === 'cafeteria.manage')).toBe(true);
    expect(getWorkspaceRoutes('CAFETERIA', [])).toEqual([]);
  });

  it('lets the director and the admin supervise cafeteria sales and inventory, but not run the kitchen', () => {
    for (const role of ['DIRECTOR_OPERATIVO', 'ADMIN'] as const) {
      const paths = getWorkspaceRoutes(role, ['cafeteria.manage']).map((route) => route.path);
      expect(paths).toEqual(['/app/ventas', '/app/inventario']);
      expect(resolveWorkspaceRoute(role, ['cafeteria.manage'], '/app/ventas').path).toBe('/app/ventas');
      expect(resolveWorkspaceRoute(role, ['cafeteria.manage', 'metrics.audit'], '/app/pedidos').path).toBe('/app/metricas');
    }
    expect(getWorkspaceRoutes('DIRECTOR_OPERATIVO', ['metrics.audit']).map((route) => route.path)).not.toContain('/app/ventas');
  });

  it('puts the Rocket.Chat channels screen right after messages for chat.manage, and keeps it from operators and the kitchen', () => {
    const coordinator = getWorkspaceRoutes('COORDINADOR', ['chat.manage', 'audit.read']).map((route) => route.path);
    expect(coordinator).toEqual(['/app/mensajes', '/app/canales', '/app/auditoria']);
    expect(getWorkspaceRoutes('DIRECTOR_OPERATIVO', ['chat.manage']).map((route) => route.path)).toEqual(['/app/mensajes', '/app/canales']);
    expect(getWorkspaceRoutes('ADMIN', ['*']).map((route) => route.path)).toContain('/app/canales');
    expect(getWorkspaceRoutes('COORDINADOR', ['audit.read']).map((route) => route.path)).not.toContain('/app/canales');
    expect(getWorkspaceRoutes('OPERADOR', ['chat.manage']).map((route) => route.path)).not.toContain('/app/canales');
    expect(getWorkspaceRoutes('CAFETERIA', ['chat.manage']).map((route) => route.path)).not.toContain('/app/canales');
  });

  it('gives the operator their own payroll screen behind payroll.read, and keeps managers on the period list', () => {
    expect(getWorkspaceRoutes('OPERADOR', ['profiles.read', 'shifts.read', 'payroll.read']).map((route) => route.path)).toEqual(['/app/perfiles', '/app/turno', '/app/icebreakers', '/app/mi-nomina', '/app/cafeteria']);
    expect(resolveWorkspaceRoute('OPERADOR', ['payroll.read'], '/app/mi-nomina').id).toBe('operatorPayroll');
    expect(resolveWorkspaceRoute('OPERADOR', ['payroll.read'], '/app/nomina').id).not.toBe('payroll');
    expect(getWorkspaceRoutes('DIRECTOR_OPERATIVO', ['payroll.read']).map((route) => route.path)).not.toContain('/app/mi-nomina');
  });

  it('gives the operator an icebreaker workspace right after the shift', () => {
    expect(getWorkspaceRoutes('OPERADOR', ['profiles.read', 'shifts.read']).map((route) => route.path)).toEqual(['/app/perfiles', '/app/turno', '/app/icebreakers', '/app/cafeteria']);
    expect(resolveWorkspaceRoute('OPERADOR', ['profiles.read'], '/app/icebreakers').path).toBe('/app/icebreakers');
    expect(getWorkspaceRoutes('COORDINADOR', ['*']).map((route) => route.path)).not.toContain('/app/icebreakers');
  });

  it('resolves unknown and forbidden paths to the role default', () => {
    expect(resolveWorkspaceRoute('OPERADOR', ['profiles.read'], '/app/metricas').path).toBe('/app/perfiles');
    expect(resolveWorkspaceRoute('ADMIN', ['*'], '/app/no-existe').path).toBe('/app/metricas');
  });

  it('gives reviewers access to /app/icebreakers-revision behind icebreaker.review', () => {
    for (const role of ['COORDINADOR', 'DIRECTOR_OPERATIVO', 'ADMIN'] as const) {
      expect(getWorkspaceRoutes(role, ['icebreaker.review']).map((route) => route.path)).toEqual(['/app/icebreakers-revision']);
    }
    expect(getWorkspaceRoutes('OPERADOR', ['icebreaker.review']).map((route) => route.path)).not.toContain('/app/icebreakers-revision');
  });

  it('gives coordinators crew-scoped /app/metricas behind metrics.audit while keeping operators out', () => {
    expect(getWorkspaceRoutes('COORDINADOR', ['operators.monitor', 'metrics.audit']).map((route) => route.path)).toEqual(['/app/equipo', '/app/metricas']);
    expect(getWorkspaceRoutes('OPERADOR', ['metrics.audit']).map((route) => route.path)).not.toContain('/app/metricas');
  });

  it('groups routes in declaration order for the navbar', () => {
    const groups = groupWorkspaceRoutes(getWorkspaceRoutes('ADMIN', ['*']));

    expect(groups.map(([group]) => group)).toEqual(['Operación', 'Punto', 'Control']);
    expect(groups[0][1].map((route) => route.path)).toEqual(['/app/metricas', '/app/usuarios', '/app/perfiles', '/app/asignaciones', '/app/cuadrillas', '/app/turnos', '/app/nomina']);
    expect(groups[1][1].map((route) => route.path)).toEqual(['/app/ventas', '/app/inventario']);
    expect(groups[2][1].map((route) => route.path)).toEqual(['/app/icebreakers-revision', '/app/mensajes', '/app/canales', '/app/seguridad', '/app/acceso-ip', '/app/entregas', '/app/auditoria']);
  });

  it('intercepts only plain primary clicks so new-tab gestures keep working', () => {
    expect(isPlainLeftClick(noModifiers)).toBe(true);
    expect(isPlainLeftClick({ ...noModifiers, button: 1 })).toBe(false);
    expect(isPlainLeftClick({ ...noModifiers, metaKey: true })).toBe(false);
    expect(isPlainLeftClick({ ...noModifiers, ctrlKey: true })).toBe(false);
    expect(isPlainLeftClick({ ...noModifiers, shiftKey: true })).toBe(false);
    expect(isPlainLeftClick({ ...noModifiers, altKey: true })).toBe(false);
  });
});
