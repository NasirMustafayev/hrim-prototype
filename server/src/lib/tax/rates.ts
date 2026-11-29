import type { Band } from './bands.js';

/**
 * A complete payroll charge table for one jurisdiction and regime.
 *
 * Employee charges reduce net pay. Employer charges do not — they are the cost
 * of employment and are reported separately so a payslip can show both without
 * conflating them.
 */
export interface TaxRateTable {
  id: string;
  country: string;
  currency: string;
  label: string;
  /** ISO date the table takes effect. Payslips record which table they used. */
  effectiveFrom: string;
  incomeTax: Band[];
  socialInsurance: { employee: Band[]; employer: Band[] };
  unemploymentInsurance: { employee: Band[]; employer: Band[] };
  medicalInsurance: { employee: Band[]; employer: Band[] };
}

const pct = (n: number) => n / 100;

/**
 * Azerbaijan, private sector outside oil and gas.
 *
 * This is the regime the overwhelming majority of companies using this system
 * fall under, so it is the default. The exemption on employment income up to
 * 8,000 AZN/month is the headline difference from the standard regime below.
 *
 * IMPORTANT: these figures encode the rules as of the effectiveFrom date and are
 * not legal advice. Rates and thresholds change; a company can override any of
 * them through Company.taxSettings, and the table used is stored on each payslip
 * so historic pay can still be explained after a change. Confirm against the
 * current Tax Code before running real payroll.
 */
export const AZ_PRIVATE_NON_OIL: TaxRateTable = {
  id: 'AZ_PRIVATE_NON_OIL',
  country: 'AZ',
  currency: 'AZN',
  label: 'Azerbaijan — private sector (non oil & gas)',
  effectiveFrom: '2019-01-01',
  incomeTax: [
    { from: 0, to: 8000, base: 0, rate: 0 },
    { from: 8000, to: null, base: 0, rate: pct(14) },
  ],
  socialInsurance: {
    employee: [
      { from: 0, to: 200, base: 0, rate: pct(3) },
      { from: 200, to: null, base: 6, rate: pct(10) },
    ],
    employer: [
      { from: 0, to: 200, base: 0, rate: pct(22) },
      { from: 200, to: null, base: 44, rate: pct(15) },
    ],
  },
  unemploymentInsurance: {
    employee: [{ from: 0, to: null, base: 0, rate: pct(0.5) }],
    employer: [{ from: 0, to: null, base: 0, rate: pct(0.5) }],
  },
  medicalInsurance: {
    employee: [
      { from: 0, to: 8000, base: 0, rate: pct(2) },
      { from: 8000, to: null, base: 160, rate: pct(0.5) },
    ],
    employer: [
      { from: 0, to: 8000, base: 0, rate: pct(2) },
      { from: 8000, to: null, base: 160, rate: pct(0.5) },
    ],
  },
};

/**
 * Azerbaijan, standard regime: the public sector, and oil & gas.
 *
 * Same contributions, but employment income is taxed from the first manat.
 */
export const AZ_STANDARD: TaxRateTable = {
  ...AZ_PRIVATE_NON_OIL,
  id: 'AZ_STANDARD',
  label: 'Azerbaijan — public sector / oil & gas',
  incomeTax: [
    { from: 0, to: 2500, base: 0, rate: pct(14) },
    { from: 2500, to: null, base: 350, rate: pct(25) },
  ],
};

/**
 * A jurisdiction with no payroll charges at all.
 *
 * Used when a company's country has no table yet: showing gross as net is
 * honest, whereas applying Azerbaijani brackets to a company elsewhere would be
 * silently wrong.
 */
export const NO_TAX: TaxRateTable = {
  id: 'NONE',
  country: 'XX',
  currency: 'AZN',
  label: 'No payroll charges configured',
  effectiveFrom: '1970-01-01',
  incomeTax: [{ from: 0, to: null, base: 0, rate: 0 }],
  socialInsurance: {
    employee: [{ from: 0, to: null, base: 0, rate: 0 }],
    employer: [{ from: 0, to: null, base: 0, rate: 0 }],
  },
  unemploymentInsurance: {
    employee: [{ from: 0, to: null, base: 0, rate: 0 }],
    employer: [{ from: 0, to: null, base: 0, rate: 0 }],
  },
  medicalInsurance: {
    employee: [{ from: 0, to: null, base: 0, rate: 0 }],
    employer: [{ from: 0, to: null, base: 0, rate: 0 }],
  },
};

export const RATE_TABLES: Record<string, TaxRateTable> = {
  [AZ_PRIVATE_NON_OIL.id]: AZ_PRIVATE_NON_OIL,
  [AZ_STANDARD.id]: AZ_STANDARD,
  [NO_TAX.id]: NO_TAX,
};

export const DEFAULT_TABLE_BY_COUNTRY: Record<string, string> = {
  AZ: AZ_PRIVATE_NON_OIL.id,
};

/**
 * Resolve the table for a company.
 *
 * `taxSettings.tableId` picks a different regime (an oil & gas company selects
 * AZ_STANDARD); `taxSettings.overrides` replaces individual band arrays for a
 * company with a negotiated or updated rate, without needing a code change.
 */
export function resolveRateTable(
  country: string | null | undefined,
  settings: unknown
): TaxRateTable {
  const s = (settings ?? {}) as { tableId?: string; overrides?: Partial<TaxRateTable> };
  const fallbackId = DEFAULT_TABLE_BY_COUNTRY[country ?? ''] ?? NO_TAX.id;
  const base = RATE_TABLES[s.tableId ?? fallbackId] ?? RATE_TABLES[fallbackId] ?? NO_TAX;

  if (!s.overrides) return base;
  return {
    ...base,
    ...s.overrides,
    socialInsurance: { ...base.socialInsurance, ...(s.overrides.socialInsurance ?? {}) },
    unemploymentInsurance: {
      ...base.unemploymentInsurance,
      ...(s.overrides.unemploymentInsurance ?? {}),
    },
    medicalInsurance: { ...base.medicalInsurance, ...(s.overrides.medicalInsurance ?? {}) },
  };
}
