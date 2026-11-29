import { applyBands, round2 } from './bands.js';
import type { TaxRateTable } from './rates.js';

export interface PayslipInput {
  baseSalary: number;
  /** Working days the employee was expected to attend, holidays already removed. */
  expectedDays: number;
  /** Days marked PRESENT or LATE. */
  workedDays: number;
  /** Days marked ON_VACATION — paid annual leave. */
  vacationDays: number;
  /** Days marked ON_LEAVE and covered by an approved paid leave request. */
  paidLeaveDays: number;
  /** Days covered by an approved UNPAID leave request. */
  unpaidLeaveDays: number;
  /** Public holidays in the period, for reporting. */
  holidayDays: number;
}

export interface PayslipResult {
  expectedDays: number;
  workedDays: number;
  absentDays: number;
  paidDays: number;
  grossPay: number;
  incomeTax: number;
  socialInsurance: number;
  unemploymentInsurance: number;
  medicalInsurance: number;
  totalDeductions: number;
  netPay: number;
  employerSocialInsurance: number;
  employerUnemploymentInsurance: number;
  employerMedicalInsurance: number;
  employerCost: number;
  breakdown: Record<string, unknown>;
}

/**
 * Compute one month of pay for one employee.
 *
 * Gross is pro-rated by paid days over expected days. Paid days are attendance
 * plus paid absence — annual leave and approved paid leave — because an employee
 * on holiday is still owed their salary; unpaid leave and unexplained absence
 * are the only things that reduce it.
 *
 * Deductions are then charged on the pro-rated gross rather than the contractual
 * salary. This matters at the thresholds: someone on 8,400 AZN who worked half
 * the month earns 4,200 and owes no income tax under the non-oil regime, which
 * charging the full salary would get wrong.
 */
export function computePayslip(input: PayslipInput, table: TaxRateTable): PayslipResult {
  const expectedDays = Math.max(0, Math.round(input.expectedDays));
  const workedDays = Math.max(0, Math.round(input.workedDays));
  const vacationDays = Math.max(0, Math.round(input.vacationDays));
  const paidLeaveDays = Math.max(0, Math.round(input.paidLeaveDays));
  const unpaidLeaveDays = Math.max(0, Math.round(input.unpaidLeaveDays));

  // Cap at the expected days: a data-entry mistake that marks more attendance
  // than the month contains must not inflate someone's pay.
  const paidDays = Math.min(expectedDays, workedDays + vacationDays + paidLeaveDays);
  const absentDays = Math.max(0, expectedDays - paidDays - unpaidLeaveDays);

  // A month with no expected working days (a company that works no days, or a
  // period entirely covered by holidays) pays the full salary rather than
  // dividing by zero.
  const ratio = expectedDays === 0 ? 1 : paidDays / expectedDays;
  const grossPay = round2(input.baseSalary * ratio);

  const incomeTax = applyBands(grossPay, table.incomeTax);
  const socialInsurance = applyBands(grossPay, table.socialInsurance.employee);
  const unemploymentInsurance = applyBands(grossPay, table.unemploymentInsurance.employee);
  const medicalInsurance = applyBands(grossPay, table.medicalInsurance.employee);

  const totalDeductions = round2(
    incomeTax + socialInsurance + unemploymentInsurance + medicalInsurance
  );
  const netPay = round2(grossPay - totalDeductions);

  const employerSocialInsurance = applyBands(grossPay, table.socialInsurance.employer);
  const employerUnemploymentInsurance = applyBands(
    grossPay,
    table.unemploymentInsurance.employer
  );
  const employerMedicalInsurance = applyBands(grossPay, table.medicalInsurance.employer);

  return {
    expectedDays,
    workedDays,
    absentDays,
    paidDays,
    grossPay,
    incomeTax,
    socialInsurance,
    unemploymentInsurance,
    medicalInsurance,
    totalDeductions,
    netPay,
    employerSocialInsurance,
    employerUnemploymentInsurance,
    employerMedicalInsurance,
    employerCost: round2(
      grossPay +
        employerSocialInsurance +
        employerUnemploymentInsurance +
        employerMedicalInsurance
    ),
    // Stored on the payslip so a historic calculation can still be explained
    // after the rate table changes.
    breakdown: {
      tableId: table.id,
      tableLabel: table.label,
      effectiveFrom: table.effectiveFrom,
      currency: table.currency,
      baseSalary: input.baseSalary,
      ratio: round2(ratio * 10000) / 10000,
      vacationDays,
      paidLeaveDays,
      unpaidLeaveDays,
      holidayDays: input.holidayDays,
    },
  };
}
