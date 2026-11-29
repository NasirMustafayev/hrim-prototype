import express from 'express';
import { z } from 'zod';
import { LeaveStatus, LeaveType } from '@prisma/client';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { requirePermission, denyDemoWrites } from '../middleware/permissions.middleware.js';
import { demoPrisma as prisma } from '../lib/prisma-demo.js';
import { countLeaveDays } from '../lib/calendar.service.js';
import { createNotification } from '../lib/notification.service.js';
import { leaveDecisionMail, sendMail } from '../lib/mail.service.js';

const router = express.Router();

const STATUTORY_ANNUAL_DAYS = 21;

/** Parse YYYY-MM-DD into UTC midnight, matching how leave dates are stored. */
function parseDay(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
}

const dayString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const createSchema = z.object({
  employeeId: z.string().min(1),
  type: z.nativeEnum(LeaveType).default('ANNUAL'),
  startDate: dayString,
  endDate: dayString,
  reason: z.string().max(2000).optional(),
});

const reviewSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'CANCELLED']),
  reviewNote: z.string().max(2000).optional(),
});

/**
 * List leave requests, newest first.
 *
 * Scoped to the caller's company by the where clause rather than by filtering
 * afterwards, so a crafted employeeId cannot reach another company's rows.
 */
router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const { status, employeeId, year } = req.query as Record<string, string | undefined>;

    const where: any = { companyId: req.companyId };
    if (status && status in LeaveStatus) where.status = status as LeaveStatus;
    if (employeeId) where.employeeId = employeeId;
    if (year && /^\d{4}$/.test(year)) {
      where.startDate = {
        gte: new Date(Date.UTC(Number(year), 0, 1)),
        lte: new Date(Date.UTC(Number(year), 11, 31)),
      };
    }

    const requests = await prisma.leaveRequest.findMany({
      where,
      orderBy: [{ status: 'asc' }, { startDate: 'desc' }],
      include: {
        employee: { select: { id: true, name: true, position: true, email: true } },
      },
      take: 500,
    });

    res.json({ requests });
  } catch (error) {
    next(error);
  }
});

/**
 * Remaining entitlement for one employee in one year.
 *
 * Only APPROVED and PENDING requests count against the balance: a pending
 * request is money not yet spent but already committed, and letting someone book
 * the same days twice while the first is under review is the obvious way to
 * oversubscribe an entitlement.
 */
router.get('/balance/:employeeId', async (req: AuthRequest, res, next) => {
  try {
    const year = Number(req.query.year) || new Date().getUTCFullYear();
    const employeeId = req.params.employeeId;

    const employee = await prisma.employee.findFirst({
      where: { id: employeeId, companyId: req.companyId },
      select: { id: true, name: true },
    });
    if (!employee) return res.status(404).json({ message: 'Employee not found' });

    const balances = await prisma.leaveBalance.findMany({
      where: { employeeId, year },
    });

    const taken = await prisma.leaveRequest.groupBy({
      by: ['type', 'status'],
      where: {
        employeeId,
        status: { in: ['APPROVED', 'PENDING'] },
        startDate: {
          gte: new Date(Date.UTC(year, 0, 1)),
          lte: new Date(Date.UTC(year, 11, 31)),
        },
      },
      _sum: { days: true },
    });

    const byType = Object.values(LeaveType).map((type) => {
      const balance = balances.find((b) => b.type === type);
      const entitled =
        balance?.entitledDays ?? (type === 'ANNUAL' ? STATUTORY_ANNUAL_DAYS : 0);
      const carried = balance?.carriedOverDays ?? 0;
      const approved = taken
        .filter((t) => t.type === type && t.status === 'APPROVED')
        .reduce((s, t) => s + (t._sum.days ?? 0), 0);
      const pending = taken
        .filter((t) => t.type === type && t.status === 'PENDING')
        .reduce((s, t) => s + (t._sum.days ?? 0), 0);

      return {
        type,
        entitledDays: entitled,
        carriedOverDays: carried,
        approvedDays: approved,
        pendingDays: pending,
        remainingDays: entitled + carried - approved - pending,
      };
    });

    res.json({ employee, year, balances: byType });
  } catch (error) {
    next(error);
  }
});

/** Submit a request. Anyone who can manage attendance can file one for a report. */
router.post(
  '/',
  requirePermission('manageAttendance'),
  denyDemoWrites,
  async (req: AuthRequest, res, next) => {
    try {
      const data = createSchema.parse(req.body);

      const employee = await prisma.employee.findFirst({
        where: { id: data.employeeId, companyId: req.companyId },
        select: { id: true, name: true, email: true },
      });
      if (!employee) return res.status(404).json({ message: 'Employee not found' });

      const start = parseDay(data.startDate);
      const end = parseDay(data.endDate);
      if (start > end) {
        return res.status(400).json({ message: 'Start date must be on or before end date' });
      }

      const company = await prisma.company.findUnique({
        where: { id: req.companyId },
        select: { workingDays: true },
      });

      // Weekends and public holidays inside the period are not charged to the
      // entitlement, so this is a working-day count, not a date subtraction.
      const days = await countLeaveDays(req.companyId!, start, end, company?.workingDays ?? []);
      if (days <= 0) {
        return res
          .status(400)
          .json({ message: 'That period contains no working days' });
      }

      // Overlapping requests would double-count against the balance and leave
      // the attendance calendar ambiguous for the overlapping days.
      const clash = await prisma.leaveRequest.findFirst({
        where: {
          employeeId: employee.id,
          status: { in: ['PENDING', 'APPROVED'] },
          startDate: { lte: end },
          endDate: { gte: start },
        },
        select: { id: true, startDate: true, endDate: true },
      });
      if (clash) {
        return res.status(409).json({
          message: 'This employee already has leave booked that overlaps these dates',
        });
      }

      const created = await prisma.leaveRequest.create({
        data: {
          companyId: req.companyId!,
          employeeId: employee.id,
          type: data.type,
          startDate: start,
          endDate: end,
          days,
          reason: data.reason ?? null,
        },
        include: { employee: { select: { id: true, name: true, position: true } } },
      });

      void createNotification({
        companyId: req.companyId!,
        type: 'LEAVE_REQUESTED',
        title: `${employee.name} requested leave`,
        description: `${data.startDate} to ${data.endDate} (${days} working day${days === 1 ? '' : 's'})`,
        data: { leaveRequestId: created.id, employeeId: employee.id },
      });

      res.status(201).json(created);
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

/**
 * Approve, reject or cancel.
 *
 * Approving writes ON_LEAVE / ON_VACATION across the working days it covers, so
 * the attendance calendar, the monthly report and payroll all agree without
 * anyone marking the days by hand.
 */
router.patch(
  '/:id',
  requirePermission('manageAttendance'),
  denyDemoWrites,
  async (req: AuthRequest, res, next) => {
    try {
      const { status, reviewNote } = reviewSchema.parse(req.body);

      const existing = await prisma.leaveRequest.findFirst({
        where: { id: req.params.id, companyId: req.companyId },
        include: { employee: { select: { id: true, name: true, email: true } } },
      });
      if (!existing) return res.status(404).json({ message: 'Leave request not found' });
      if (existing.status !== 'PENDING' && status !== 'CANCELLED') {
        return res
          .status(409)
          .json({ message: `This request has already been ${existing.status.toLowerCase()}` });
      }

      const updated = await prisma.leaveRequest.update({
        where: { id: existing.id },
        data: {
          status,
          reviewNote: reviewNote ?? null,
          reviewedById: req.userId ?? null,
          reviewedByName: req.userName ?? null,
          reviewedAt: new Date(),
        },
        include: { employee: { select: { id: true, name: true, position: true } } },
      });

      const company = await prisma.company.findUnique({
        where: { id: req.companyId },
        select: { workingDays: true },
      });

      if (status === 'APPROVED') {
        await applyLeaveToAttendance(
          req.companyId!,
          existing.employeeId,
          existing.startDate,
          existing.endDate,
          existing.type,
          company?.workingDays ?? []
        );
      } else if (existing.status === 'APPROVED' && status === 'CANCELLED') {
        // Cancelling previously approved leave has to take the marks back off,
        // or the employee stays on the calendar as absent on paid leave.
        await clearLeaveFromAttendance(existing.employeeId, existing.startDate, existing.endDate);
      }

      void createNotification({
        companyId: req.companyId!,
        type: 'LEAVE_REVIEWED',
        title: `Leave ${status.toLowerCase()} for ${existing.employee.name}`,
        description: reviewNote ?? undefined,
        data: { leaveRequestId: existing.id, employeeId: existing.employeeId },
      });

      if (existing.employee.email && (status === 'APPROVED' || status === 'REJECTED')) {
        void sendMail(
          leaveDecisionMail(
            existing.employee.email,
            existing.employee.name,
            status,
            existing.startDate.toISOString().slice(0, 10),
            existing.endDate.toISOString().slice(0, 10),
            reviewNote
          )
        );
      }

      res.json(updated);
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

/** Set an employee's entitlement for a year. */
router.put(
  '/balance/:employeeId',
  requirePermission('manageEmployees'),
  denyDemoWrites,
  async (req: AuthRequest, res, next) => {
    try {
      const schema = z.object({
        year: z.number().int().min(2000).max(2100),
        type: z.nativeEnum(LeaveType).default('ANNUAL'),
        entitledDays: z.number().min(0).max(365),
        carriedOverDays: z.number().min(0).max(365).default(0),
      });
      const data = schema.parse(req.body);

      const employee = await prisma.employee.findFirst({
        where: { id: req.params.employeeId, companyId: req.companyId },
        select: { id: true },
      });
      if (!employee) return res.status(404).json({ message: 'Employee not found' });

      const balance = await prisma.leaveBalance.upsert({
        where: {
          employeeId_year_type: { employeeId: employee.id, year: data.year, type: data.type },
        },
        create: {
          companyId: req.companyId!,
          employeeId: employee.id,
          year: data.year,
          type: data.type,
          entitledDays: data.entitledDays,
          carriedOverDays: data.carriedOverDays,
        },
        update: {
          entitledDays: data.entitledDays,
          carriedOverDays: data.carriedOverDays,
        },
      });

      res.json(balance);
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

/**
 * Write the attendance marks an approved request implies.
 *
 * Annual leave shows as ON_VACATION and everything else as ON_LEAVE, matching
 * the statuses the rest of the app already understands, so no report or payroll
 * code needs to learn about leave requests to benefit from them.
 */
async function applyLeaveToAttendance(
  companyId: string,
  employeeId: string,
  start: Date,
  end: Date,
  type: LeaveType,
  workingDays: number[]
) {
  const { getHolidayMap, countWorkingDays } = await import('../lib/calendar.service.js');
  const holidays = await getHolidayMap(companyId, start, end);
  const { workingDates } = countWorkingDays(start, end, workingDays, holidays);
  const status = type === 'ANNUAL' ? 'ON_VACATION' : 'ON_LEAVE';

  for (const date of workingDates) {
    await prisma.attendanceRecord.upsert({
      where: { employeeId_date: { employeeId, date } },
      create: { employeeId, date, status, checkIn: null, checkOut: null, hours: null },
      update: { status, checkIn: null, checkOut: null, hours: null },
    });
  }
}

/** Remove the marks a cancelled request had written. */
async function clearLeaveFromAttendance(employeeId: string, start: Date, end: Date) {
  await prisma.attendanceRecord.deleteMany({
    where: {
      employeeId,
      date: { gte: start, lte: end },
      status: { in: ['ON_LEAVE', 'ON_VACATION'] },
    },
  });
}

export { router as leaveRoutes };
