import { describe, expect, it } from 'vitest';
import { applyBands, round2 } from './bands.js';
import { AZ_PRIVATE_NON_OIL, AZ_STANDARD, NO_TAX, resolveRateTable } from './rates.js';
import { computePayslip } from './payslip.js';

describe('applyBands', () => {
  const bands = [
    { from: 0, to: 200, base: 0, rate: 0.03 },
    { from: 200, to: null, base: 6, rate: 0.1 },
  ];

  it('charges the first band proportionally', () => {
    expect(applyBands(100, bands)).toBe(3);
  });

  it('charges base plus the excess in the open-ended band', () => {
    // 6 + 10% of (1000 - 200)
    expect(applyBands(1000, bands)).toBe(86);
  });

  it('treats the band boundary as belonging to the lower band', () => {
    expect(applyBands(200, bands)).toBe(6);
  });

  it('charges nothing on zero or negative pay', () => {
    expect(applyBands(0, bands)).toBe(0);
    expect(applyBands(-500, bands)).toBe(0);
  });
});

describe('round2', () => {
  it('does not leave float dust in payroll figures', () => {
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(round2(1.005)).toBe(1.01);
  });
});

describe('Azerbaijan private non-oil rates', () => {
  const t = AZ_PRIVATE_NON_OIL;

  it('exempts employment income up to 8,000 AZN from income tax', () => {
    expect(applyBands(8000, t.incomeTax)).toBe(0);
    expect(applyBands(2500, t.incomeTax)).toBe(0);
  });

  it('charges 14% only on the part above 8,000', () => {
    expect(applyBands(9000, t.incomeTax)).toBe(140);
  });

  it('charges social insurance as 3% then 6 + 10%', () => {
    expect(applyBands(150, t.socialInsurance.employee)).toBe(4.5);
    expect(applyBands(1200, t.socialInsurance.employee)).toBe(106);
  });

  it('charges 0.5% unemployment insurance on each side', () => {
    expect(applyBands(1000, t.unemploymentInsurance.employee)).toBe(5);
    expect(applyBands(1000, t.unemploymentInsurance.employer)).toBe(5);
  });

  it('charges 2% medical insurance below the 8,000 threshold', () => {
    expect(applyBands(1000, t.medicalInsurance.employee)).toBe(20);
  });
});

describe('Azerbaijan standard regime', () => {
  it('taxes employment income from the first manat', () => {
    expect(applyBands(1000, AZ_STANDARD.incomeTax)).toBe(140);
  });

  it('charges 350 plus 25% above 2,500', () => {
    expect(applyBands(3500, AZ_STANDARD.incomeTax)).toBe(600);
  });
});

describe('resolveRateTable', () => {
  it('defaults Azerbaijan to the private non-oil regime', () => {
    expect(resolveRateTable('AZ', null).id).toBe('AZ_PRIVATE_NON_OIL');
  });

  it('falls back to no charges for a country with no table', () => {
    expect(resolveRateTable('DE', null).id).toBe(NO_TAX.id);
  });

  it('lets a company select a different regime', () => {
    expect(resolveRateTable('AZ', { tableId: 'AZ_STANDARD' }).id).toBe('AZ_STANDARD');
  });

  it('ignores a table id that does not exist rather than throwing', () => {
    expect(resolveRateTable('AZ', { tableId: 'NONSENSE' }).id).toBe('AZ_PRIVATE_NON_OIL');
  });
});

describe('computePayslip', () => {
  const base = {
    expectedDays: 22,
    workedDays: 22,
    vacationDays: 0,
    paidLeaveDays: 0,
    unpaidLeaveDays: 0,
    holidayDays: 0,
  };

  it('pays a full month at the contractual salary', () => {
    const r = computePayslip({ ...base, baseSalary: 1000 }, AZ_PRIVATE_NON_OIL);
    expect(r.grossPay).toBe(1000);
    expect(r.incomeTax).toBe(0);
    expect(r.socialInsurance).toBe(86);
    expect(r.unemploymentInsurance).toBe(5);
    expect(r.medicalInsurance).toBe(20);
    expect(r.totalDeductions).toBe(111);
    expect(r.netPay).toBe(889);
  });

  it('treats annual leave as paid', () => {
    const r = computePayslip(
      { ...base, baseSalary: 1000, workedDays: 17, vacationDays: 5 },
      AZ_PRIVATE_NON_OIL
    );
    expect(r.grossPay).toBe(1000);
    expect(r.absentDays).toBe(0);
  });

  it('does not pay unpaid leave', () => {
    const r = computePayslip(
      { ...base, baseSalary: 1100, workedDays: 11, unpaidLeaveDays: 11 },
      AZ_PRIVATE_NON_OIL
    );
    expect(r.grossPay).toBe(550);
    // Unpaid leave is accounted for separately, not counted as absence too.
    expect(r.absentDays).toBe(0);
  });

  it('counts unexplained absence as unpaid', () => {
    const r = computePayslip(
      { ...base, baseSalary: 1100, workedDays: 11 },
      AZ_PRIVATE_NON_OIL
    );
    expect(r.grossPay).toBe(550);
    expect(r.absentDays).toBe(11);
  });

  it('charges tax on pro-rated pay, not the contractual salary', () => {
    // 8,400/month is above the exemption, but half a month is not.
    const half = computePayslip(
      { ...base, baseSalary: 8400, workedDays: 11 },
      AZ_PRIVATE_NON_OIL
    );
    expect(half.grossPay).toBe(4200);
    expect(half.incomeTax).toBe(0);

    const full = computePayslip({ ...base, baseSalary: 8400 }, AZ_PRIVATE_NON_OIL);
    expect(full.incomeTax).toBe(56);
  });

  it('cannot pay more than a full month from over-entered attendance', () => {
    const r = computePayslip(
      { ...base, baseSalary: 1000, workedDays: 40 },
      AZ_PRIVATE_NON_OIL
    );
    expect(r.grossPay).toBe(1000);
  });

  it('pays in full rather than dividing by zero when a month has no working days', () => {
    const r = computePayslip(
      { ...base, baseSalary: 1000, expectedDays: 0, workedDays: 0 },
      AZ_PRIVATE_NON_OIL
    );
    expect(r.grossPay).toBe(1000);
  });

  it('reports employer cost on top of gross, not deducted from it', () => {
    const r = computePayslip({ ...base, baseSalary: 1000 }, AZ_PRIVATE_NON_OIL);
    expect(r.employerSocialInsurance).toBe(164);
    expect(r.employerCost).toBe(round2(1000 + 164 + 5 + 20));
    expect(r.netPay).toBe(889);
  });

  it('records the rate table used so a historic payslip can be explained', () => {
    const r = computePayslip({ ...base, baseSalary: 1000 }, AZ_PRIVATE_NON_OIL);
    expect(r.breakdown.tableId).toBe('AZ_PRIVATE_NON_OIL');
    expect(r.breakdown.effectiveFrom).toBe('2019-01-01');
  });

  it('applies no charges at all under the empty table', () => {
    const r = computePayslip({ ...base, baseSalary: 1000 }, NO_TAX);
    expect(r.totalDeductions).toBe(0);
    expect(r.netPay).toBe(1000);
  });
});
