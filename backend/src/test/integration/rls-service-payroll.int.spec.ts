import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asc, eq, inArray, sql } from 'drizzle-orm';
import { AuditService } from '../../common/audit/audit.service.js';
import { DatabaseService } from '../../database/database.service.js';
import { PayrollService } from '../../modules/payroll/payroll.service.js';
import {
  auditLog,
  crewMembers,
  crews,
  operatorAccountEntries,
  operatorCompensation,
  payrollAdjustments,
  payrollLines,
  payrollPeriods,
  pointsLedger,
} from '../../database/schema/index.js';
import {
  createAppDatabaseService,
  createAppLoginRole,
  createProfile,
  createTestContext,
  createUser,
  destroyTestContext,
  dropAppLoginRole,
  halfOpen,
  resetDatabase,
  seedRoles,
  type TestContext,
} from '../support/harness.js';
import { PG, expectRejectedBy } from '../support/pg-errors.js';

/**
 * Barrido RLS del rol de produccion sobre `payroll_lines` y `points_ledger`: las
 * dos tablas con FORCE ROW LEVEL SECURITY que `PayrollService` escribe y que el
 * barrido anterior (`rls-service-writes.int.spec.ts`) no cubria. Todo corre con
 * un rol de login real que hereda `agency_app` en los dos pools, asi que RLS se
 * aplica igual que en produccion; con el superusuario de la suite ninguna
 * politica se evaluaria y una escritura que muere con 42501 en produccion
 * pasaria como verde.
 */

const APP_LOGIN_ROLE = 'agency_app_payroll_sweep_test';
const APP_LOGIN_PASS = 'agency_app_payroll_sweep_pass_2026';

let ctx: TestContext;
let appDb: DatabaseService;
let payroll: PayrollService;

/** Fecha de hoy en Bogota (la zona con la que el servicio fecha turnos y periodos). */
function bogotaDate(offsetDays = 0): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(Date.now() + offsetDays * 86_400_000));
}

/** Periodo que contiene hoy: `summary()` sin periodId resuelve el de hoy. */
const PERIOD = { name: 'Barrido nomina', startsOn: bogotaDate(-3), endsOn: bogotaDate(3), defaultPointsToCopRate: 10 };

beforeAll(async () => {
  ctx = await createTestContext();
  const appUrl = await createAppLoginRole(ctx, APP_LOGIN_ROLE, APP_LOGIN_PASS);
  appDb = await createAppDatabaseService(ctx, appUrl);

  // El rol no es superusuario, no salta RLS y hereda agency_app en ambos pools.
  const identityQuery = sql`
    SELECT current_user AS role_name,
           (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS is_super,
           (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS bypass_rls,
           pg_has_role(current_user, 'agency_app', 'MEMBER') AS has_app
  `;
  const expected = { role_name: APP_LOGIN_ROLE, is_super: false, bypass_rls: false, has_app: true };
  expect((await appDb.db.execute(identityQuery)).rows[0]).toEqual(expected);
  await appDb.independentTransaction('00000000-0000-4000-8000-000000000000', 'OPERADOR', async () => {
    expect((await appDb.db.execute(identityQuery)).rows[0]).toEqual(expected);
  });

  payroll = new PayrollService(appDb, new AuditService(appDb));
});

afterAll(async () => {
  await appDb?.onModuleDestroy();
  await dropAppLoginRole(ctx, APP_LOGIN_ROLE);
  await destroyTestContext(ctx);
});

beforeEach(async () => {
  await resetDatabase(ctx);
  await seedRoles(ctx);
});

/** Fila del ledger que en produccion escribe el ETL (rol JOB); se siembra como superusuario. */
async function ledgerRow(operatorId: string, profileId: string, businessDate: string, points: string): Promise<void> {
  await ctx.db.insert(pointsLedger).values({
    operatorId,
    profileId,
    businessDate,
    shiftBusinessDate: businessDate,
    points,
    source: 'TABLEAU_ETL',
  });
}

/** Compensacion vigente alrededor de hoy; sin ella `compute` se niega a pagar. */
async function compensate(operatorId: string, adminId: string, commissionRate = '1.0000', pointsToCopRate = '10.0000'): Promise<void> {
  await ctx.db.insert(operatorCompensation).values({
    operatorId,
    commissionRate,
    pointsToCopRate,
    validRange: halfOpen(new Date(Date.now() - 86_400_000), new Date(Date.now() + 30 * 86_400_000)),
    createdBy: adminId,
  });
}

async function putInCrew(coordinatorId: string, operatorId: string, name = 'Barrido Crew'): Promise<void> {
  const [crew] = await ctx.db.insert(crews).values({ name, coordinatorId }).returning({ id: crews.id });
  await ctx.db.insert(crewMembers).values({
    crewId: crew.id,
    userId: operatorId,
    validRange: halfOpen(new Date(Date.now() - 3_600_000), new Date(Date.now() + 3_600_000)),
  });
}

describe('PayrollService writes under production agency_app role', () => {
  it('lets ADMIN create, compute twice, adjust, add points, lock and close a period, writing payroll_lines and points_ledger', async () => {
    const admin = await createUser(ctx, { role: 'ADMIN' });
    const operator = await createUser(ctx, { role: 'OPERADOR' });
    const profile = await createProfile(ctx);
    await compensate(operator.id, admin.id, '0.5000', '10.0000');
    await ledgerRow(operator.id, profile.id, bogotaDate(0), '100.0000');
    // FR-35: el consumo de cafeteria lo escribe el flujo de cafeteria; `compute` lo lee
    // (operator_account_entries tiene FORCE RLS) y lo deduce de la linea.
    await ctx.db.insert(operatorAccountEntries).values({
      operatorId: operator.id,
      entryType: 'DEBIT_CAFETERIA',
      amountCop: '-8500.00',
      referenceType: 'cafeteria_order',
      referenceId: randomUUID(),
      businessDate: bogotaDate(0),
    });

    const observed = await appDb.withRequestContext(admin.id, 'ADMIN', async () => {
      const period = await payroll.createPeriod(PERIOD, admin.id);
      const computed = await payroll.compute(period.id, admin.id);
      const [draft] = await payroll.lines(period.id);
      const adjustment = await payroll.adjustment(draft.id, { type: 'BONUS', amountCop: 50000, reason: 'bono puntual' }, admin.id);
      const points = await payroll.addPointsAdjustment(
        { operatorId: operator.id, profileId: profile.id, businessDate: bogotaDate(0), points: 25, reason: 'ajuste manual' },
        admin.id,
      );
      // Segundo compute: ejercita el ON CONFLICT DO UPDATE (politica UPDATE de la tabla).
      const recomputed = await payroll.compute(period.id, admin.id);
      const [afterSecondCompute] = await payroll.lines(period.id);
      const locked = await payroll.setStatus(period.id, 'LOCKED', admin.id);
      const closed = await payroll.setStatus(period.id, 'CLOSED', admin.id);
      return { period, computed, draft, adjustment, points, recomputed, afterSecondCompute, locked, closed };
    });

    expect(observed.period).toMatchObject({ name: PERIOD.name, status: 'OPEN', defaultPointsToCopRate: '10.0000' });
    expect(observed.computed).toEqual({ periodId: observed.period.id, linesComputed: 1 });
    expect(observed.draft).toMatchObject({
      operatorId: operator.id,
      pointsTotal: '100.0000',
      commissionRateSnapshot: '0.5000',
      pointsToCopRateSnapshot: '10.0000',
      grossCop: '1000.00',
      netCop: '500.00',
      cafeteriaDebitCop: '8500.00',
      status: 'DRAFT',
    });
    expect(observed.adjustment).toMatchObject({ type: 'BONUS', amountCop: '50000.00' });
    expect(observed.points).toMatchObject({
      operatorId: operator.id,
      points: '25.0000',
      source: 'MANUAL_ADJUSTMENT',
      businessDate: bogotaDate(0),
    });
    expect(observed.recomputed).toEqual({ periodId: observed.period.id, linesComputed: 1 });
    expect(observed.afterSecondCompute).toMatchObject({ pointsTotal: '125.0000', grossCop: '1250.00', netCop: '625.00', version: 1 });
    expect(observed.locked).toEqual({ id: observed.period.id, status: 'LOCKED' });
    expect(observed.closed).toEqual({ id: observed.period.id, status: 'CLOSED' });

    // Estado persistido, leido por el superusuario (fuera de RLS): las filas existen de verdad.
    const lines = await ctx.db.select().from(payrollLines).where(eq(payrollLines.periodId, observed.period.id));
    expect(lines).toMatchObject([
      { operatorId: operator.id, pointsTotal: '125.0000', netCop: '625.00', cafeteriaDebitCop: '8500.00', status: 'DRAFT', computedBy: admin.id },
    ]);
    const ledger = await ctx.db
      .select({ operatorId: pointsLedger.operatorId, points: pointsLedger.points, source: pointsLedger.source, attributionMethod: pointsLedger.attributionMethod, attributionBasis: pointsLedger.attributionBasis })
      .from(pointsLedger)
      .orderBy(asc(pointsLedger.id));
    expect(ledger).toHaveLength(2);
    expect(ledger[0]).toMatchObject({ operatorId: operator.id, points: '100.0000', source: 'TABLEAU_ETL' });
    expect(ledger[1]).toMatchObject({
      operatorId: operator.id,
      points: '25.0000',
      source: 'MANUAL_ADJUSTMENT',
      attributionMethod: 'MANUAL',
      attributionBasis: { reason: 'ajuste manual', actorId: admin.id },
    });
    const adjustments = await ctx.db.select().from(payrollAdjustments);
    expect(adjustments).toMatchObject([{ lineId: lines[0]!.id, type: 'BONUS', amountCop: '50000.00', reason: 'bono puntual', createdBy: admin.id }]);
    const [periodRow] = await ctx.db.select().from(payrollPeriods).where(eq(payrollPeriods.id, observed.period.id));
    expect(periodRow).toMatchObject({ status: 'CLOSED', createdBy: admin.id });
    expect(periodRow?.lockedAt).toBeInstanceOf(Date);
    expect(periodRow?.closedAt).toBeInstanceOf(Date);

    // La bitacora se escribe bajo agency_app en la misma transaccion, sin perder la accion.
    const actions = (await ctx.db.select({ action: auditLog.action }).from(auditLog)).map((row) => row.action).sort();
    expect(actions).toEqual([
      'payroll.adjustment.created',
      'payroll.period.computed',
      'payroll.period.computed',
      'payroll.period.status_changed',
      'payroll.period.status_changed',
      'payroll.points_adjusted',
    ]);
  });

  it('refuses COORDINADOR and OPERADOR payroll writes with 42501 and leaves payroll_lines and points_ledger untouched', async () => {
    const admin = await createUser(ctx, { role: 'ADMIN' });
    const coordinator = await createUser(ctx, { role: 'COORDINADOR' });
    const operator = await createUser(ctx, { role: 'OPERADOR' });
    const profile = await createProfile(ctx);
    await putInCrew(coordinator.id, operator.id, 'Barrido Refuse');
    await compensate(operator.id, admin.id);
    await ledgerRow(operator.id, profile.id, bogotaDate(0), '100.0000');
    const period = await appDb.withRequestContext(admin.id, 'ADMIN', () => payroll.createPeriod(PERIOD, admin.id));

    // El COORDINADOR si lee el ledger del operador de su cuadrilla: cuando el compute
    // falla, falla por la escritura y no por un SELECT vacio que devolveria 0 lineas.
    const readable = await appDb.withRequestContext(coordinator.id, 'COORDINADOR', () => payroll.summary(operator.id, period.id));
    expect(readable).toMatchObject({ periodId: period.id, points: '100.0000' });

    await expectRejectedBy(PG.insufficientPrivilege, () =>
      appDb.withRequestContext(coordinator.id, 'COORDINADOR', () => payroll.compute(period.id, coordinator.id)),
    );
    await expectRejectedBy(PG.insufficientPrivilege, () =>
      appDb.withRequestContext(coordinator.id, 'COORDINADOR', () =>
        payroll.addPointsAdjustment(
          { operatorId: operator.id, profileId: profile.id, businessDate: bogotaDate(0), points: 10, reason: 'coordinador no puede' },
          coordinator.id,
        ),
      ),
    );

    // El OPERADOR tampoco: ni insertando lineas para si mismo ni puntos a su favor.
    await expectRejectedBy(PG.insufficientPrivilege, () =>
      appDb.withRequestContext(operator.id, 'OPERADOR', () => payroll.compute(period.id, operator.id)),
    );
    await expectRejectedBy(PG.insufficientPrivilege, () =>
      appDb.withRequestContext(operator.id, 'OPERADOR', () =>
        payroll.addPointsAdjustment(
          { operatorId: operator.id, profileId: profile.id, businessDate: bogotaDate(0), points: 10, reason: 'operador no puede' },
          operator.id,
        ),
      ),
    );

    expect(await ctx.db.select({ id: payrollLines.id }).from(payrollLines)).toEqual([]);
    expect(await ctx.db.select({ source: pointsLedger.source }).from(pointsLedger)).toEqual([{ source: 'TABLEAU_ETL' }]);
    expect(await ctx.db.select({ id: payrollAdjustments.id }).from(payrollAdjustments)).toEqual([]);
    const [periodRow] = await ctx.db.select({ status: payrollPeriods.status }).from(payrollPeriods).where(eq(payrollPeriods.id, period.id));
    expect(periodRow?.status).toBe('OPEN');
  });
});

describe('PayrollService reads under production agency_app role', () => {
  it('scopes lines and summary: ADMIN sees every line, COORDINADOR only their crew, OPERADOR only their own numbers', async () => {
    const admin = await createUser(ctx, { role: 'ADMIN' });
    const coordinator = await createUser(ctx, { role: 'COORDINADOR' });
    const inCrew = await createUser(ctx, { role: 'OPERADOR' });
    const outsider = await createUser(ctx, { role: 'OPERADOR' });
    const inCrewProfile = await createProfile(ctx);
    const outsiderProfile = await createProfile(ctx);
    await putInCrew(coordinator.id, inCrew.id, 'Barrido Read');
    await compensate(inCrew.id, admin.id, '0.5000', '10.0000');
    await compensate(outsider.id, admin.id, '1.0000', '20.0000');
    await ledgerRow(inCrew.id, inCrewProfile.id, bogotaDate(0), '100.0000');
    await ledgerRow(outsider.id, outsiderProfile.id, bogotaDate(0), '200.0000');

    const asAdmin = await appDb.withRequestContext(admin.id, 'ADMIN', async () => {
      const period = await payroll.createPeriod(PERIOD, admin.id);
      await payroll.compute(period.id, admin.id);
      return { period, lines: await payroll.lines(period.id) };
    });
    expect(asAdmin.lines.map((line) => line.operatorId).sort()).toEqual([inCrew.id, outsider.id].sort());

    // COORDINADOR: solo la cuadrilla que coordina (app_can_access_operator).
    const asCoordinator = await appDb.withRequestContext(coordinator.id, 'COORDINADOR', async () => ({
      lines: await payroll.lines(asAdmin.period.id),
      inCrewSummary: await payroll.summary(inCrew.id, asAdmin.period.id),
      outsiderSummary: await payroll.summary(outsider.id, asAdmin.period.id),
    }));
    expect(asCoordinator.lines.map((line) => line.operatorId)).toEqual([inCrew.id]);
    // FR-28: el resumen entrega puntos ya comisionados (100 x 0.5), no los crudos.
    expect(asCoordinator.inCrewSummary).toEqual({
      periodId: asAdmin.period.id,
      points: '50.0000',
      netCop: '500.00',
      compensationConfigured: true,
    });
    // El ajeno tiene 200 puntos en el ledger: el coordinador ve ceros, no sus cifras.
    expect(asCoordinator.outsiderSummary).toEqual({
      periodId: asAdmin.period.id,
      points: '0.0000',
      netCop: '0.00',
      compensationConfigured: true,
    });

    // OPERADOR: solo su propia fila y sus propias cifras, sin la tasa por defecto del periodo.
    const asOperator = await appDb.withRequestContext(inCrew.id, 'OPERADOR', async () => ({
      lines: await payroll.lines(asAdmin.period.id),
      periods: await payroll.myPeriods(),
      ownSummary: await payroll.summary(inCrew.id),
      otherSummary: await payroll.summary(outsider.id, asAdmin.period.id),
      rawLedger: await appDb.db.select({ operatorId: pointsLedger.operatorId }).from(pointsLedger),
    }));
    expect(asOperator.lines.map((line) => line.operatorId)).toEqual([inCrew.id]);
    expect(asOperator.periods).toEqual([
      { id: asAdmin.period.id, name: PERIOD.name, startsOn: PERIOD.startsOn, endsOn: PERIOD.endsOn, status: 'OPEN' },
    ]);
    expect(asOperator.ownSummary).toEqual({
      periodId: asAdmin.period.id,
      points: '50.0000',
      netCop: '500.00',
      compensationConfigured: true,
    });
    expect(asOperator.otherSummary).toEqual({
      periodId: asAdmin.period.id,
      points: '0.0000',
      netCop: '0.00',
      compensationConfigured: true,
    });
    // Y ni siquiera una consulta directa al servicio de datos ve el ledger ajeno.
    expect(asOperator.rawLedger).toEqual([{ operatorId: inCrew.id }]);

    // El rol de produccion no puede saltarse RLS con una lectura sin filtro.
    const adminLedger = await appDb.withRequestContext(admin.id, 'ADMIN', () =>
      appDb.db.select({ id: pointsLedger.id }).from(pointsLedger).where(inArray(pointsLedger.operatorId, [inCrew.id, outsider.id])),
    );
    expect(adminLedger).toHaveLength(2);
  });
});
