import { and, eq, inArray, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { pathToFileURL } from 'node:url';
import { ConfigService } from '../../config/config.service.js';
import { operatorCompensation, payrollPeriods, pointsLedger, ttProfiles, users } from '../schema/index.js';

/**
 * Datos de nómina para la demostración: dos periodos, la comisión de la operadora
 * demo y puntos por día que el ETL escribiría en producción. Idempotente: cada
 * pieza se reconoce por nombre, por rango o por la marca `attribution_basis.seed`,
 * así que correrlo dos veces no duplica nada.
 */

export const DEMO_PAYROLL_SEED_MARKER = 'demo-payroll-seed';

export function validateDemoPayrollSeedConfig(nodeEnv: string | undefined): void {
  if (nodeEnv !== 'development') throw new Error('Demo payroll seed is only allowed in development');
}

const DEMO_OPERATOR_EMAIL = 'operador@agency.test';
const DEMO_PROFILE_LOGIN_EMAIL = 'luna.demo@talkytimes.test';
const DEMO_COMMISSION_RATE = '0.3500';
const DEMO_POINTS_TO_COP_RATE = '120.0000';
const DEMO_MONTHLY_GOAL_POINTS = '900.0000';
const DEMO_COMPENSATION_RANGE = '[2026-10-01T05:00:00.000Z,2027-01-01T05:00:00.000Z)';

const demoPeriods = [
  { name: 'Octubre 2026', startsOn: '2026-10-01', endsOn: '2026-10-31', defaultPointsToCopRate: 120 },
  { name: 'Noviembre 2026', startsOn: '2026-11-01', endsOn: '2026-11-30', defaultPointsToCopRate: 120 },
] as const;

const demoLedger: ReadonlyArray<{ date: string; points: string }> = [
  { date: '2026-10-05', points: '210.0000' },
  { date: '2026-10-08', points: '195.5000' },
  { date: '2026-10-12', points: '300.0000' },
  { date: '2026-10-15', points: '185.0000' },
  { date: '2026-10-20', points: '240.5000' },
  { date: '2026-10-27', points: '265.0000' },
  { date: '2026-11-03', points: '180.0000' },
  { date: '2026-11-05', points: '210.5000' },
  { date: '2026-11-07', points: '195.0000' },
  { date: '2026-11-10', points: '220.5000' },
  { date: '2026-11-12', points: '240.0000' },
  { date: '2026-11-14', points: '185.5000' },
  { date: '2026-11-17', points: '230.0000' },
  { date: '2026-11-19', points: '205.0000' },
  { date: '2026-11-21', points: '250.5000' },
  { date: '2026-11-23', points: '190.0000' },
];

export async function seedDemoPayroll(): Promise<void> {
  validateDemoPayrollSeedConfig(process.env.NODE_ENV);
  const config = new ConfigService();
  const pool = new Pool({ connectionString: config.get('DATABASE_URL'), max: 1 });
  const db = drizzle({ client: pool });
  const created = { periods: 0, compensations: 0, ledgerRows: 0 };

  try {
    // Sin `SET ROLE`: 0009 fuerza RLS en points_ledger y la unica politica de
    // insercion exige app.role_code ADMIN/JOB, asi que ni siquiera agency_owner
    // puede escribir ahi. El seed es una herramienta de desarrollo y corre con
    // el superusuario de la base (DATABASE_URL), que no esta sujeto a RLS.
    await db.transaction(async (tx) => {
      const [operator] = await tx.select({ id: users.id }).from(users).where(eq(users.email, DEMO_OPERATOR_EMAIL)).limit(1);
      if (!operator) throw new Error(`Run the accounts seed first: ${DEMO_OPERATOR_EMAIL} is missing`);
      const [profile] = await tx.select({ id: ttProfiles.id }).from(ttProfiles).where(eq(ttProfiles.loginEmail, DEMO_PROFILE_LOGIN_EMAIL)).limit(1);
      if (!profile) throw new Error(`Run db:seed:demo first: ${DEMO_PROFILE_LOGIN_EMAIL} is missing`);
      const [admin] = await tx
        .select({ id: users.id })
        .from(users)
        .where(sql`exists (select 1 from roles r where r.id = ${users.roleId} and r.code = 'ADMIN')`)
        .limit(1);
      if (!admin) throw new Error('No ADMIN user found to attribute the demo rows');

      for (const period of demoPeriods) {
        const [existing] = await tx.select({ id: payrollPeriods.id }).from(payrollPeriods).where(eq(payrollPeriods.name, period.name)).limit(1);
        if (existing) continue;
        await tx.insert(payrollPeriods).values({
          name: period.name,
          startsOn: period.startsOn,
          endsOn: period.endsOn,
          defaultPointsToCopRate: String(period.defaultPointsToCopRate),
          createdBy: admin.id,
        });
        created.periods += 1;
      }

      const [compensation] = await tx
        .select({ id: operatorCompensation.id })
        .from(operatorCompensation)
        .where(and(eq(operatorCompensation.operatorId, operator.id), sql`${operatorCompensation.validRange} && ${DEMO_COMPENSATION_RANGE}::tstzrange`))
        .limit(1);
      if (!compensation) {
        await tx.insert(operatorCompensation).values({
          operatorId: operator.id,
          commissionRate: DEMO_COMMISSION_RATE,
          pointsToCopRate: DEMO_POINTS_TO_COP_RATE,
          monthlyGoalPoints: DEMO_MONTHLY_GOAL_POINTS,
          validRange: DEMO_COMPENSATION_RANGE,
          note: 'Comisión ficticia para demostración local.',
          createdBy: admin.id,
        });
        created.compensations += 1;
      }

      const demoDates = demoLedger.map((row) => row.date);
      const [alreadySeeded] = await tx
        .select({ id: pointsLedger.id })
        .from(pointsLedger)
        .where(and(
          eq(pointsLedger.operatorId, operator.id),
          eq(pointsLedger.source, 'TABLEAU_ETL'),
          inArray(pointsLedger.businessDate, demoDates),
        ))
        .limit(1);
      if (!alreadySeeded) {
        await tx.insert(pointsLedger).values(demoLedger.map((row) => ({
          operatorId: operator.id,
          profileId: profile.id,
          businessDate: row.date,
          shiftBusinessDate: row.date,
          points: row.points,
          source: 'TABLEAU_ETL',
          attributionMethod: 'DIRECT',
          attributionBasis: { seed: DEMO_PAYROLL_SEED_MARKER },
        })));
        created.ledgerRows += demoLedger.length;
      }
    });
  } finally {
    await pool.end();
  }

  console.info(`Demo payroll seed ready: ${created.periods} periods, ${created.compensations} compensation, ${created.ledgerRows} ledger rows (0 means they already existed).`);
}

const entryPath = process.argv[1];
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  seedDemoPayroll().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
