import { describe, expect, it } from 'vitest';
import { DEMO_PAYROLL_SEED_MARKER, validateDemoPayrollSeedConfig } from './demo-payroll-seed.js';

describe('demo payroll seed config', () => {
  it('refuses to run outside development, like the accounts seed', () => {
    expect(() => validateDemoPayrollSeedConfig('production')).toThrow('only allowed in development');
    expect(() => validateDemoPayrollSeedConfig('test')).toThrow('only allowed in development');
    expect(() => validateDemoPayrollSeedConfig('development')).not.toThrow();
  });

  it('marks its ledger rows so reruns can recognize them', () => {
    expect(DEMO_PAYROLL_SEED_MARKER).toBe('demo-payroll-seed');
  });
});
