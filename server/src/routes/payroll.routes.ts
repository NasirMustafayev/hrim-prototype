import express from 'express';
import { z } from 'zod';
import { AuthRequest } from '../middleware/auth.middleware.js';
import {
  requirePermission,
  denyDemoWrites,
  canSeeSalary,
} from '../middleware/permissions.middleware.js';
import { demoPrisma as prisma } from '../lib/prisma-demo.js';
import { countWorkingDays, getHolidayMap, toDateKey } from '../lib/calendar.service.js';
import { computePayslip, resolveRateTable } from '../lib/tax/index.js';
import { createNotification } from '../lib/notification.service.js';

const router = express.Router();

/**
 * Payroll is salary data by definition, so the whole router is behind the same
 * check that guards the salary column rather than behind manageEmployees.
 */
router.use((req: AuthRequest, res, next) => {
  if (!canSeeSalary(req)) {
    return res.status(403).json({ message: 'You do not have permission to view payroll' });
  }
  next();
});

const periodSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
});

/**
 * Compute every employee's pay for a month.
 *
 * Shared by the preview and the saved run so the numbers cannot diverge between
 * "what you are about to create" and "what got created".
 */
async function calculatePeriod(companyId: string, year: number, month: number) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { workingDays: true, taxCountry: true, taxSettings: true },
  });
  if (!company) throw Object.assign(new Error('Company not found'), { statusCode: 404 });

  const table = resolveRateTable(company.taxCountry, company.taxSettings);

  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

  const holidays = await getHolidayMap(companyId, start, end);
  const { expectedDays, holidayDays } = countWorkingDays(
    start,
    end,
    company.workingDays ?? [],
    holidays
  );

  const employees = await prisma.employee.findMany({
    where: { companyId, status: { not: 'INACTIVE' } },
    select: { id: true, name: true, position: true, salary: true },
    orderBy: { name: 'asc' },
  });

  const attendance = await prisma.attendanceRecord.findMany({
    where: { employee: { companyId }, date: { gte: start, lte: end } },
    select: { employeeId: true, date: true, status: true },
  });

  // Unpaid leave is the one absence that must not be paid, and attendance alone
  // cannot tell it apart from sick leave — both land as ON_LEAVE. The approved
  // requests are the only place that distinction exists.
  const unpaidLeave = await prisma.leaveRequest.findMany({
    where: {
      companyId,
      status: 'APPROVED',
      type: 'UNPAID',
      startDate: { lte: end },
      endDate: { gte: start },
    },
    select: { employeeId: true, startDate: true, endDate: true },
  });

  const unpaidDaysByEmployee = new Map<string, Set<string>>();
  for (const leave of unpaidLeave) {
    const from = leave.startDate < start ? start : leave.startDate;
    const to = leave.endDate > end ? end : leave.endDate;
    const { workingDates } = countWorkingDays(from, to, company.workingDays ?? [], holidays);
    const set = unpaidDaysByEmployee.get(leave.employeeId) ?? new Set<string>();
    workingDates.forEach((d) => set.add(toDateKey(d)));
    unpaidDaysByEmployee.set(leave.employeeId, set);
  }

  const byEmployee = new Map<string, { worked: number; vacation: number; leave: number }>();
  for (const record of attendance) {
    const bucket = byEmployee.get(record.employeeId) ?? { worked: 0, vacation: 0, leave: 0 };
    if (record.status === 'PRESENT' || record.status === 'LATE') bucket.worked++;
    else if (record.status === 'ON_VACATION') bucket.vacation++;
    else if (record.status === 'ON_LEAVE') bucket.leave++;
    byEmployee.set(record.employeeId, bucket);
  }

  const rows = employees.map((employee) => {
    const counts = byEmployee.get(employee.id) ?? { worked: 0, vacation: 0, leave: 0 };
    const unpaidDays = unpaidDaysByEmployee.get(employee.id)?.size ?? 0;
    // ON_LEAVE days covered by an approved unpaid request are not paid leave.
    const paidLeaveDays = Math.max(0, counts.leave - unpaidDays);

    const result = computePayslip(
      {
        baseSalary: employee.salary ? Number(employee.salary) : 0,
        expectedDays,
        workedDays: counts.worked,
        vacationDays: counts.vacation,
        paidLeaveDays,
        unpaidLeaveDays: unpaidDays,
        holidayDays,
      },
      table
    );

    return {
      employeeId: employee.id,
      employeeName: employee.name,
      position: employee.position,
      baseSalary: employee.salary ? Number(employee.salary) : 0,
      leaveDays: counts.leave,
      vacationDays: counts.vacation,
      holidayDays,
      ...result,
    };
  });

  return { table, expectedDays, holidayDays, rows };
}

/** Preview a month without writing anything. */
router.post('/preview', async (req: AuthRequest, res, next) => {
  try {
    const { year, month } = periodSchema.parse(req.body);
    const result = await calculatePeriod(req.companyId!, year, month);
    res.json({
      year,
      month,
      expectedDays: result.expectedDays,
      holidayDays: result.holidayDays,
      currency: result.table.currency,
      taxTable: { id: result.table.id, label: result.table.label },
      rows: result.rows,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res
        .status(400)
        .json({ message: 'Validation error', errors: error.flatten().fieldErrors });
    }
    next(error);
  }
});

router.get('/runs', async (req: AuthRequest, res, next) => {
  try {
    const runs = await prisma.payrollRun.findMany({
      where: { companyId: req.companyId },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
      include: { _count: { select: { payslips: true } } },
      take: 60,
    });
    res.json({ runs });
  } catch (error) {
    next(error);
  }
});

router.get('/runs/:id', async (req: AuthRequest, res, next) => {
  try {
    const run = await prisma.payrollRun.findFirst({
      where: { id: req.params.id, companyId: req.companyId },
      include: { payslips: { orderBy: { employeeName: 'asc' } } },
    });
    if (!run) return res.status(404).json({ message: 'Payroll run not found' });
    res.json(run);
  } catch (error) {
    next(error);
  }
});

/**
 * Create or refresh the draft run for a month.
 *
 * Re-running replaces the draft's payslips, so a correction to attendance can be
 * picked up. A finalised run is never touched — that is the whole point of
 * finalising — and returns 409 instead.
 */
router.post(
  '/runs',
  requirePermission('canEditSalary'),
  denyDemoWrites,
  async (req: AuthRequest, res, next) => {
    try {
      const { year, month } = periodSchema.parse(req.body);

      const existing = await prisma.payrollRun.findFirst({
        where: { companyId: req.companyId, year, month },
        select: { id: true, status: true },
      });
      if (existing?.status === 'FINALISED') {
        return res.status(409).json({
          message: 'That month has already been finalised. Payslips can no longer change.',
        });
      }

      const { table, rows } = await calculatePeriod(req.companyId!, year, month);

      const run = await prisma.payrollRun.upsert({
        where: { companyId_year_month: { companyId: req.companyId!, year, month } },
        create: {
          companyId: req.companyId!,
          year,
          month,
          currency: table.currency,
          createdById: req.userId ?? null,
          createdByName: req.userName ?? null,
        },
        update: { currency: table.currency },
      });

      // Rebuild rather than upsert row by row: an employee who left since the
      // last draft should disappear from it, not linger with stale figures.
      await prisma.payslip.deleteMany({ where: { payrollRunId: run.id } });
      await prisma.payslip.createMany({
        data: rows.map((row) => ({
          payrollRunId: run.id,
          employeeId: row.employeeId,
          employeeName: row.employeeName,
          position: row.position,
          baseSalary: row.baseSalary,
          expectedDays: row.expectedDays,
          workedDays: row.workedDays,
          absentDays: row.absentDays,
          leaveDays: row.leaveDays,
          vacationDays: row.vacationDays,
          holidayDays: row.holidayDays,
          grossPay: row.grossPay,
          incomeTax: row.incomeTax,
          socialInsurance: row.socialInsurance,
          unemploymentInsurance: row.unemploymentInsurance,
          medicalInsurance: row.medicalInsurance,
          totalDeductions: row.totalDeductions,
          netPay: row.netPay,
          employerSocialInsurance: row.employerSocialInsurance,
          employerUnemploymentInsurance: row.employerUnemploymentInsurance,
          employerMedicalInsurance: row.employerMedicalInsurance,
          breakdown: row.breakdown as any,
        })),
      });

      const saved = await prisma.payrollRun.findUnique({
        where: { id: run.id },
        include: { payslips: { orderBy: { employeeName: 'asc' } } },
      });

      res.status(201).json(saved);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res
          .status(400)
          .json({ message: 'Validation error', errors: error.flatten().fieldErrors });
      }
      next(error);
    }
  }
);

/** Freeze a run. After this its payslips are read-only history. */
router.post(
  '/runs/:id/finalise',
  requirePermission('canEditSalary'),
  denyDemoWrites,
  async (req: AuthRequest, res, next) => {
    try {
      const run = await prisma.payrollRun.findFirst({
        where: { id: req.params.id, companyId: req.companyId },
        select: { id: true, status: true, year: true, month: true, _count: { select: { payslips: true } } },
      });
      if (!run) return res.status(404).json({ message: 'Payroll run not found' });
      if (run.status === 'FINALISED') {
        return res.status(409).json({ message: 'That run is already finalised' });
      }
      if (run._count.payslips === 0) {
        return res.status(400).json({ message: 'There is nothing to finalise in that run' });
      }

      const updated = await prisma.payrollRun.update({
        where: { id: run.id },
        data: { status: 'FINALISED', finalisedAt: new Date() },
      });

      void createNotification({
        companyId: req.companyId!,
        type: 'PAYROLL_FINALISED',
        title: `Payroll finalised for ${run.month}/${run.year}`,
        description: `${run._count.payslips} payslip${run._count.payslips === 1 ? '' : 's'}`,
        data: { payrollRunId: run.id },
      });

      res.json(updated);
    } catch (error) {
      next(error);
    }
  }
);

/** Discard a draft. Finalised runs cannot be deleted. */
router.delete(
  '/runs/:id',
  requirePermission('canEditSalary'),
  denyDemoWrites,
  async (req: AuthRequest, res, next) => {
    try {
      const run = await prisma.payrollRun.findFirst({
        where: { id: req.params.id, companyId: req.companyId },
        select: { id: true, status: true },
      });
      if (!run) return res.status(404).json({ message: 'Payroll run not found' });
      if (run.status === 'FINALISED') {
        return res
          .status(409)
          .json({ message: 'A finalised run is a permanent record and cannot be deleted' });
      }
      await prisma.payrollRun.delete({ where: { id: run.id } });
      res.json({ message: 'Draft discarded' });
    } catch (error) {
      next(error);
    }
  }
);

/** One employee's payslip history. */
router.get('/employees/:employeeId/payslips', async (req: AuthRequest, res, next) => {
  try {
    const employee = await prisma.employee.findFirst({
      where: { id: req.params.employeeId, companyId: req.companyId },
      select: { id: true, name: true },
    });
    if (!employee) return res.status(404).json({ message: 'Employee not found' });

    const payslips = await prisma.payslip.findMany({
      where: { employeeId: employee.id, payrollRun: { companyId: req.companyId } },
      include: { payrollRun: { select: { year: true, month: true, status: true, currency: true } } },
      orderBy: [{ payrollRun: { year: 'desc' } }, { payrollRun: { month: 'desc' } }],
      take: 36,
    });

    res.json({ employee, payslips });
  } catch (error) {
    next(error);
  }
});

export { router as payrollRoutes };
