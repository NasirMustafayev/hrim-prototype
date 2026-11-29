import express from 'express';
import { z } from 'zod';
import { authenticateToken, AuthRequest } from '../middleware/auth.middleware.js';
import { requirePermission, denyDemoWrites, canSelfClock } from '../middleware/permissions.middleware.js';
import { format } from 'date-fns';
import { demoPrisma as prisma } from '../lib/prisma-demo.js';
import { getClockPhotoUrl } from '../lib/clock-photo.service.js';
import { createNotification } from '../lib/notification.service.js';

import { recordAttendanceAudit, snapshot, userActor } from '../lib/attendance-audit.service.js';

const router = express.Router();

// Helper function to format date as YYYY-MM-DD to avoid timezone issues
// Use UTC methods since dates are stored as UTC in PostgreSQL DATE column
function formatDateAsString(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Get attendance records
router.get('/', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const startDate = req.query.startDate as string;
    const endDate = req.query.endDate as string;
    const employeeId = req.query.employeeId as string;

    const where: any = {
      employee: {
        companyId: req.companyId,
      },
    };

    if (employeeId) {
      where.employeeId = employeeId;
    }

    if (startDate || endDate) {
      // Filter by date column to include all records (including ON_LEAVE without checkIn)
      const dateFilter: any = {};
      if (startDate) {
        // Parse YYYY-MM-DD string manually to avoid UTC interpretation
        // new Date('YYYY-MM-DD') treats it as UTC, which can shift the date
        const [year, month, day] = startDate.split('-').map(Number);
        const start = new Date(year, month - 1, day, 0, 0, 0, 0); // month is 0-indexed
        dateFilter.gte = start;
      }
      if (endDate) {
        // Parse YYYY-MM-DD string manually to avoid UTC interpretation
        const [year, month, day] = endDate.split('-').map(Number);
        const end = new Date(year, month - 1, day, 23, 59, 59, 999); // month is 0-indexed
        dateFilter.lte = end;
      }
      // Filter by date column to include ON_LEAVE records that might not have checkIn
      where.date = dateFilter;
    }

    console.log('[Attendance API] Fetching records with filters:', {
      companyId: req.companyId,
      startDate,
      endDate,
      employeeId,
    });

    // First, let's check if there are any employees for this company
    const employeeCount = await prisma.employee.count({
      where: {
        companyId: req.companyId,
      },
    });
    console.log('[Attendance API] Total employees in company:', employeeCount);

    const records = await prisma.attendanceRecord.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: { date: 'desc' },
    });

    console.log('[Attendance API] Found', records.length, 'records');
    if (records.length > 0) {
      console.log('[Attendance API] Sample record:', {
        id: records[0].id,
        employeeId: records[0].employeeId,
        employeeName: records[0].employee.name,
        date: records[0].date,
        checkIn: records[0].checkIn,
        status: records[0].status,
      });
    }

    res.json(records.map((record: any) => {
      return {
        id: record.id,
        employeeId: record.employeeId,
        employeeName: record.employee.name,
        employee: record.employee, // Keep for compatibility
        date: formatDateAsString(record.date), // Return as YYYY-MM-DD string instead of ISO
        checkIn: record.checkIn?.toISOString(),
        checkOut: record.checkOut?.toISOString(),
        status: record.status,
        hours: record.hours,
      };
    }));
  } catch (error) {
    console.error('[Attendance API] Error:', error);
    next(error);
  }
});

// Check in
router.post('/check-in', requirePermission('manageAttendance'), denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    // Get employeeId and date from body if provided (for admin manual check-in)
    let employeeId: string | undefined = req.body.employeeId;
    let targetDate: Date | undefined = req.body.date ? new Date(req.body.date) : undefined;
    
    // Check if this is an admin manual action
    const isAdminAction = !!employeeId;
    
    // If employeeId is provided, verify admin authorization
    if (employeeId) {
      if (!req.permissions?.fields.attendance.editRecords) {
        return res.status(403).json({ 
          message: 'You do not have permission to check in other employees' 
        });
      }
    } else if (!canSelfClock(req)) {
      // Clocking yourself is its own permission, separate from editRecords:
      // a payroll clerk may correct other people's records without being
      // someone who clocks in at all. It was stored and shown in the role
      // editor but never read, so switching it off changed nothing.
      return res.status(403).json({
        message: 'You do not have permission to check yourself in',
      });
    }
    
    if (!employeeId) {
      // Get user email from database
      const user = await prisma.user.findUnique({
        where: { id: req.userId },
        select: { email: true },
      });

      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      // Find employee by matching user email
      const employee = await prisma.employee.findFirst({
        where: {
          email: user.email,
          companyId: req.companyId,
        },
      });

      if (!employee) {
        return res.status(404).json({ 
          message: 'Employee record not found. Please ensure your email matches your employee profile.' 
        });
      }

      employeeId = employee.id;
    }

    // Verify employee belongs to company
    const employee = await prisma.employee.findFirst({
      where: {
        id: employeeId,
        companyId: req.companyId,
      },
    });

    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    // Determine target date: use provided date or today
    // Use UTC to avoid timezone shifts when storing in PostgreSQL DATE
    let targetDateObj: Date;
    if (targetDate) {
      // Use provided date - convert to UTC midnight
      const year = targetDate.getUTCFullYear();
      const month = targetDate.getUTCMonth();
      const day = targetDate.getUTCDate();
      targetDateObj = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
    } else {
      // Get today's date - use UTC to avoid timezone shifts
      const now = new Date();
      const year = now.getUTCFullYear();
      const month = now.getUTCMonth(); // 0-indexed
      const day = now.getUTCDate();
      targetDateObj = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
    }

    // Find or create record for target date
    let record = await prisma.attendanceRecord.findUnique({
      where: {
        employeeId_date: {
          employeeId,
          date: targetDateObj,
        },
      },
    });

    // Only restrict if not an admin action
    if (!isAdminAction && record && record.checkIn) {
      const dateStr = format(targetDateObj, 'yyyy-MM-dd');
      return res.status(400).json({ 
        message: `Already checked in on ${dateStr}` 
      });
    }

    // Use provided checkIn time or current time
    const checkInTime = req.body.checkInTime ? new Date(req.body.checkInTime) : new Date();

    // Calculate hours if checkOut exists
    let hours = record?.hours || null;
    if (record?.checkOut && checkInTime) {
      hours = (record.checkOut.getTime() - checkInTime.getTime()) / (1000 * 60 * 60);
      hours = Math.round(hours * 100) / 100;
    }

    const auditBefore = snapshot(record);

    if (record) {
      // Admin can update existing record (override previous check-in)
      record = await prisma.attendanceRecord.update({
        where: { id: record.id },
        data: {
          checkIn: checkInTime,
          status: 'PRESENT',
          hours: hours, // Update hours if checkOut exists
        },
      });
    } else {
      record = await prisma.attendanceRecord.create({
        data: {
          employeeId,
          date: targetDateObj,
          checkIn: checkInTime,
          status: 'PRESENT',
        },
      });
    }

    await recordAttendanceAudit({
      companyId: employee.companyId,
      employeeId: employee.id,
      employeeName: employee.name,
      attendanceId: record.id,
      date: record.date,
      action: 'CHECK_IN',
      actor: userActor(req.userId, req.userName),
      before: auditBefore,
      after: snapshot(record),
    });

    // Notify company admins/HR about check-in
    void createNotification({
      companyId: employee.companyId,
      type: 'CHECK_IN',
      title: `${employee.name} checked in`,
      description: `Checked in on ${formatDateAsString(record.date)}`,
      data: {
        employeeId,
        employeeName: employee.name,
        attendanceId: record.id,
        date: formatDateAsString(record.date),
      },
    });

    res.status(201).json({
      id: record.id,
      employeeId: record.employeeId,
      employeeName: employee.name,
      date: formatDateAsString(record.date), // Return as YYYY-MM-DD string
      checkIn: record.checkIn?.toISOString(),
      checkOut: record.checkOut?.toISOString(),
      status: record.status,
      hours: record.hours,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        message: 'Validation error',
        errors: error.flatten().fieldErrors,
      });
    }
    next(error);
  }
});

// Check out
router.post('/check-out', requirePermission('manageAttendance'), denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    // Get employeeId and date from body if provided (for admin manual check-out)
    let employeeId: string | undefined = req.body.employeeId;
    let targetDate: Date | undefined = req.body.date ? new Date(req.body.date) : undefined;
    
    // Check if this is an admin manual action
    const isAdminAction = !!employeeId;
    
    // If employeeId is provided, verify admin authorization
    if (employeeId) {
      if (!req.permissions?.fields.attendance.editRecords) {
        return res.status(403).json({ 
          message: 'You do not have permission to check out other employees' 
        });
      }
    } else if (!canSelfClock(req)) {
      // Clocking yourself is its own permission, separate from editRecords:
      // a payroll clerk may correct other people's records without being
      // someone who clocks in at all. It was stored and shown in the role
      // editor but never read, so switching it off changed nothing.
      return res.status(403).json({
        message: 'You do not have permission to check yourself out',
      });
    }
    
    if (!employeeId) {
      // Get user email from database
      const user = await prisma.user.findUnique({
        where: { id: req.userId },
        select: { email: true },
      });

      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      // Find employee by matching user email
      const employee = await prisma.employee.findFirst({
        where: {
          email: user.email,
          companyId: req.companyId,
        },
      });

      if (!employee) {
        return res.status(404).json({ 
          message: 'Employee record not found. Please ensure your email matches your employee profile.' 
        });
      }

      employeeId = employee.id;
    }

    // Verify employee belongs to company
    const employee = await prisma.employee.findFirst({
      where: {
        id: employeeId,
        companyId: req.companyId,
      },
    });

    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    // Determine target date: use provided date or today
    // Use UTC to avoid timezone shifts when storing in PostgreSQL DATE
    let targetDateObj: Date;
    if (targetDate) {
      // Use provided date - convert to UTC midnight
      const year = targetDate.getUTCFullYear();
      const month = targetDate.getUTCMonth();
      const day = targetDate.getUTCDate();
      targetDateObj = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
    } else {
      // Get today's date - use UTC to avoid timezone shifts
      const now = new Date();
      const year = now.getUTCFullYear();
      const month = now.getUTCMonth();
      const day = now.getUTCDate();
      targetDateObj = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
    }

    let record = await prisma.attendanceRecord.findUnique({
      where: {
        employeeId_date: {
          employeeId,
          date: targetDateObj,
        },
      },
    });

    // Only restrict if not an admin action
    if (!isAdminAction) {
      if (!record || !record.checkIn) {
        return res.status(400).json({ message: 'Must check in before checking out' });
      }

      if (record.checkOut) {
        const dateStr = format(targetDateObj, 'yyyy-MM-dd');
        return res.status(400).json({ 
          message: `Already checked out on ${dateStr}` 
        });
      }
    }

    // Use provided checkOut time or current time
    const checkOutTime = req.body.checkOutTime ? new Date(req.body.checkOutTime) : new Date();
    
    const auditBefore = snapshot(record);

    // If no record exists and admin is doing manual check-out, create record with check-in if needed
    if (!record) {
      // For admin, create record even if no check-in exists
      const checkInTime = req.body.checkInTime ? new Date(req.body.checkInTime) : checkOutTime; // Use checkOutTime as fallback
      record = await prisma.attendanceRecord.create({
        data: {
          employeeId,
          date: targetDateObj,
          checkIn: checkInTime,
          checkOut: checkOutTime,
          status: 'PRESENT',
          hours: (checkOutTime.getTime() - checkInTime.getTime()) / (1000 * 60 * 60),
        },
      });
    } else {
      // Calculate hours based on check-in time (use existing or provided)
      const checkInTime = record.checkIn || (req.body.checkInTime ? new Date(req.body.checkInTime) : checkOutTime);
      const hours = (checkOutTime.getTime() - checkInTime.getTime()) / (1000 * 60 * 60);

      // Update record (admin can override existing check-out)
      record = await prisma.attendanceRecord.update({
        where: { id: record.id },
        data: {
          checkOut: checkOutTime,
          checkIn: checkInTime, // Update check-in if provided (for admin override)
          hours: Math.round(hours * 100) / 100, // Round to 2 decimal places
        },
      });
    }

    await recordAttendanceAudit({
      companyId: employee.companyId,
      employeeId: employee.id,
      employeeName: employee.name,
      attendanceId: record.id,
      date: record.date,
      action: 'CHECK_OUT',
      actor: userActor(req.userId, req.userName),
      before: auditBefore,
      after: snapshot(record),
    });

    const updated = record;

    // Notify about check-out
    void createNotification({
      companyId: employee.companyId,
      type: 'CHECK_OUT',
      title: `${employee.name} checked out`,
      description: `Checked out on ${formatDateAsString(updated.date)}`,
      data: {
        employeeId,
        employeeName: employee.name,
        attendanceId: updated.id,
        date: formatDateAsString(updated.date),
      },
    });

    res.json({
      id: updated.id,
      employeeId: updated.employeeId,
      employeeName: employee.name,
      date: formatDateAsString(updated.date), // Return as YYYY-MM-DD string
      checkIn: updated.checkIn?.toISOString(),
      checkOut: updated.checkOut?.toISOString(),
      status: updated.status,
      hours: updated.hours,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        message: 'Validation error',
        errors: error.flatten().fieldErrors,
      });
    }
    next(error);
  }
});

// Mark employee as on leave for date range
router.post('/on-leave', requirePermission('manageAttendance'), denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      employeeId: z.string(),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    });

    const { employeeId, startDate, endDate } = schema.parse(req.body);

    // Verify employee belongs to company
    const employee = await prisma.employee.findFirst({
      where: {
        id: employeeId,
        companyId: req.companyId,
      },
    });

    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    // Parse dates - use UTC to avoid timezone shifts
    // Parse YYYY-MM-DD string manually to avoid UTC interpretation
    const [startYear, startMonth, startDay] = startDate.split('-').map(Number);
    const start = new Date(Date.UTC(startYear, startMonth - 1, startDay, 0, 0, 0, 0));
    const [endYear, endMonth, endDay] = endDate.split('-').map(Number);
    const end = new Date(Date.UTC(endYear, endMonth - 1, endDay, 0, 0, 0, 0));

    if (start > end) {
      return res.status(400).json({ message: 'Start date must be before end date' });
    }

    // Generate all dates in the range - use UTC
    const datesToMark: Date[] = [];
    for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
      const year = d.getUTCFullYear();
      const month = d.getUTCMonth();
      const day = d.getUTCDate();
      datesToMark.push(new Date(Date.UTC(year, month, day, 0, 0, 0, 0)));
    }

    // Mark each date as ON_LEAVE
    const results = [];
    for (const targetDate of datesToMark) {
      // Find or create attendance record for this date
      let record = await prisma.attendanceRecord.findUnique({
        where: {
          employeeId_date: {
            employeeId,
            date: targetDate,
          },
        },
      });

      const auditBefore = snapshot(record);

      if (record) {
        // Update existing record
        record = await prisma.attendanceRecord.update({
        where: { id: record.id },
          data: {
            status: 'ON_LEAVE',
            // Keep existing checkIn/checkOut if they exist, or clear them
            checkIn: null,
            checkOut: null,
            hours: null,
          },
        });
      } else {
        // Create new record with ON_LEAVE status
        record = await prisma.attendanceRecord.create({
          data: {
            employeeId,
            date: targetDate,
            status: 'ON_LEAVE',
            checkIn: null,
            checkOut: null,
            hours: null,
          },
        });
      }

      await recordAttendanceAudit({
        companyId: employee.companyId,
        employeeId: employee.id,
        employeeName: employee.name,
        attendanceId: record.id,
        date: record.date,
        action: 'MARK_ON_LEAVE',
        actor: userActor(req.userId, req.userName),
        before: auditBefore,
        after: snapshot(record),
      });

      results.push({
        date: record.date.toISOString().split('T')[0],
        status: record.status,
      });
    }

    res.json({
      message: `Marked employee as on leave for ${results.length} day(s)`,
      employeeName: employee.name,
      datesMarked: results.length,
      startDate,
      endDate,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        message: 'Validation error',
        errors: error.flatten().fieldErrors,
      });
    }
    next(error);
  }
});

// Mark employee as on vacation for date range
router.post('/on-vacation', requirePermission('manageAttendance'), denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      employeeId: z.string(),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    });

    const { employeeId, startDate, endDate } = schema.parse(req.body);

    // Verify employee belongs to company
    const employee = await prisma.employee.findFirst({
      where: {
        id: employeeId,
        companyId: req.companyId,
      },
      select: { id: true, name: true, companyId: true },
    });

    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    // Parse dates - use UTC to avoid timezone shifts
    // Parse YYYY-MM-DD string manually to avoid UTC interpretation
    const [startYear, startMonth, startDay] = startDate.split('-').map(Number);
    const start = new Date(Date.UTC(startYear, startMonth - 1, startDay, 0, 0, 0, 0));
    const [endYear, endMonth, endDay] = endDate.split('-').map(Number);
    const end = new Date(Date.UTC(endYear, endMonth - 1, endDay, 0, 0, 0, 0));

    if (start > end) {
      return res.status(400).json({ message: 'Start date must be before end date' });
    }

    // Generate all dates in the range - use UTC
    const datesToMark: Date[] = [];
    for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
      const year = d.getUTCFullYear();
      const month = d.getUTCMonth();
      const day = d.getUTCDate();
      datesToMark.push(new Date(Date.UTC(year, month, day, 0, 0, 0, 0)));
    }

    // Mark each date as ON_VACATION
    const results = [];
    for (const targetDate of datesToMark) {
      // Find or create attendance record for this date
      let record = await prisma.attendanceRecord.findUnique({
        where: {
          employeeId_date: {
            employeeId,
            date: targetDate,
          },
        },
      });

      const auditBefore = snapshot(record);

      if (record) {
        // Update existing record
        record = await prisma.attendanceRecord.update({
          where: { id: record.id },
          data: {
            status: 'ON_VACATION',
            // Keep existing checkIn/checkOut if they exist, or clear them
            checkIn: null,
            checkOut: null,
            hours: null,
          },
        });
      } else {
        // Create new record with ON_VACATION status
        record = await prisma.attendanceRecord.create({
          data: {
            employeeId,
            date: targetDate,
            status: 'ON_VACATION',
            checkIn: null,
            checkOut: null,
            hours: null,
          },
        });
      }

      await recordAttendanceAudit({
        companyId: employee.companyId,
        employeeId: employee.id,
        employeeName: employee.name,
        attendanceId: record.id,
        date: record.date,
        action: 'MARK_ON_VACATION',
        actor: userActor(req.userId, req.userName),
        before: auditBefore,
        after: snapshot(record),
      });

      results.push({
        date: record.date.toISOString().split('T')[0],
        status: record.status,
      });
    }

    res.json({
      message: `Marked employee as on vacation for ${results.length} day(s)`,
      employeeName: employee.name,
      datesMarked: results.length,
      startDate,
      endDate,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        message: 'Validation error',
        errors: error.flatten().fieldErrors,
      });
    }
    next(error);
  }
});

// Delete attendance record and mark as absent (admin only)
router.delete('/:id', requirePermission('manageAttendance'), denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    const recordId = req.params.id;

    // Find the record and verify it belongs to the company
    const record = await prisma.attendanceRecord.findFirst({
      where: {
        id: recordId,
        employee: {
          companyId: req.companyId,
        },
      },
      include: {
        employee: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!record) {
      return res.status(404).json({ message: 'Attendance record not found' });
    }

    const auditBefore = snapshot(record);

    // Update record to mark as ABSENT and clear check-in/check-out times
    const updated = await prisma.attendanceRecord.update({
      where: { id: recordId },
      data: {
        status: 'ABSENT',
        checkIn: null,
        checkOut: null,
        hours: null,
      },
    });

    await recordAttendanceAudit({
      companyId: req.companyId!,
      employeeId: record.employeeId,
      employeeName: record.employee.name,
      attendanceId: updated.id,
      date: updated.date,
      action: 'CLEAR',
      actor: userActor(req.userId, req.userName),
      before: auditBefore,
      after: snapshot(updated),
    });

    res.json({
      id: updated.id,
      employeeId: updated.employeeId,
      employeeName: record.employee.name,
      date: formatDateAsString(updated.date),
      checkIn: null,
      checkOut: null,
      status: 'ABSENT' as const,
      hours: null,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        message: 'Validation error',
        errors: error.flatten().fieldErrors,
      });
    }
    next(error);
  }
});

// ---------------------------------------------------------------------------
// Audit trail
//
// Gated on manageAttendance: the log names who changed what, and the people who
// need it are the ones resolving a dispute. Always scoped to the caller's own
// company.
// ---------------------------------------------------------------------------

const auditQuerySchema = z.object({
  employeeId: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

function serialiseAuditEntry(entry: any) {
  return {
    id: entry.id,
    attendanceId: entry.attendanceId,
    employeeId: entry.employeeId,
    employeeName: entry.employeeName,
    date: formatDateAsString(entry.date),
    action: entry.action,
    actorType: entry.actorType,
    actorId: entry.actorId,
    actorName: entry.actorName,
    before: entry.before ?? null,
    after: entry.after ?? null,
    createdAt: entry.createdAt.toISOString(),
  };
}

// History for the whole company, filterable by employee and date range.
router.get('/audit', requirePermission('manageAttendance'), async (req: AuthRequest, res, next) => {
  try {
    const query = auditQuerySchema.parse(req.query);

    const where: any = { companyId: req.companyId };
    if (query.employeeId) where.employeeId = query.employeeId;
    if (query.from || query.to) {
      where.date = {};
      if (query.from) where.date.gte = new Date(`${query.from}T00:00:00.000Z`);
      if (query.to) where.date.lte = new Date(`${query.to}T00:00:00.000Z`);
    }

    const [entries, total] = await Promise.all([
      prisma.attendanceAuditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: query.offset,
        take: query.limit,
      }),
      prisma.attendanceAuditLog.count({ where }),
    ]);

    res.json({
      entries: entries.map(serialiseAuditEntry),
      total,
      limit: query.limit,
      offset: query.offset,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Validation error', errors: error.flatten().fieldErrors });
    }
    next(error);
  }
});

// History for one attendance record — the "who changed my check-in?" view.
router.get('/:id/audit', requirePermission('manageAttendance'), async (req: AuthRequest, res, next) => {
  try {
    // Confirm the record belongs to the caller's company before revealing
    // anything about it.
    const record = await prisma.attendanceRecord.findFirst({
      where: { id: req.params.id, employee: { companyId: req.companyId } },
      select: { id: true },
    });

    if (!record) {
      return res.status(404).json({ message: 'Attendance record not found' });
    }

    const entries = await prisma.attendanceAuditLog.findMany({
      where: { companyId: req.companyId, attendanceId: record.id },
      orderBy: { createdAt: 'asc' },
    });

    res.json({ entries: entries.map(serialiseAuditEntry) });
  } catch (error) {
    next(error);
  }
});


/**
 * Clock-in photos attached to one attendance record.
 *
 * Behind editRecords rather than plain authentication: these are photographs of
 * a colleague, and someone who may only read the attendance grid has no business
 * pulling them up.
 */
router.get('/:id/photos', requirePermission('manageAttendance'), async (req: AuthRequest, res, next) => {
  try {
    if (!req.permissions?.fields.attendance.editRecords) {
      return res
        .status(403)
        .json({ message: 'You do not have permission to view clock-in photos' });
    }

    const record = await prisma.attendanceRecord.findFirst({
      where: { id: req.params.id, employee: { companyId: req.companyId } },
      select: { id: true },
    });
    if (!record) return res.status(404).json({ message: 'Attendance record not found' });

    const photos = await prisma.clockPhoto.findMany({
      where: { attendanceId: record.id, companyId: req.companyId },
      orderBy: { capturedAt: 'asc' },
      select: { id: true, kind: true, storedName: true, capturedAt: true, mimeType: true },
    });

    res.json({
      photos: photos.map((p) => ({
        id: p.id,
        kind: p.kind,
        capturedAt: p.capturedAt,
        url: getClockPhotoUrl(p.storedName),
      })),
    });
  } catch (error) {
    next(error);
  }
});

export { router as attendanceRoutes };

