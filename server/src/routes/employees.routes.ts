import express from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { authenticateToken, AuthRequest } from '../middleware/auth.middleware.js';
import { requirePermission, denyDemoWrites, redactEmployee, redactEmployees, canSeeSalary } from '../middleware/permissions.middleware.js';
import { demoPrisma as prisma } from '../lib/prisma-demo.js';
import { getCompanyLimits } from '../lib/plan.js';
import { createNotification } from '../lib/notification.service.js';

const router = express.Router();

const employeeSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  phone: z.string().optional(),
  position: z.string(),
  departmentId: z.string(),
  hireDate: z.string().transform((str) => new Date(str)),
  avatar: z.string().optional(),
  salary: z.string().optional().transform((str) => str ? parseFloat(str) : null),
});

// Get all employees (with pagination and search)
router.get('/', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const search = req.query.search as string;
    const departmentId = req.query.departmentId as string;
    const position = req.query.position as string;
    const sort = (req.query.sort as string) || '';
    const skip = (page - 1) * limit;

    const where: any = {
      companyId: req.companyId,
    };

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { position: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (departmentId) {
      where.departmentId = departmentId;
    }

    if (position) {
      where.position = { contains: position, mode: 'insensitive' };
    }

    let orderBy: any = { createdAt: 'desc' };
    if (sort === 'name:asc') orderBy = { name: 'asc' };
    if (sort === 'name:desc') orderBy = { name: 'desc' };

    const [employees, total] = await Promise.all([
      prisma.employee.findMany({
        where,
        skip,
        take: limit,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          position: true,
          status: true,
          hireDate: true,
          avatar: true,
          salary: true,
          createdAt: true,
          updatedAt: true,
          department: {
            select: {
              id: true,
              name: true,
            },
          },
          companyId: true,
          departmentId: true,
          // Don't include password in response
        },
        orderBy,
      }),
      prisma.employee.count({ where }),
    ]);

    res.json({
      // Salary is stripped for roles without the employees.salary field permission.
      employees: redactEmployees(req, employees),
      total,
      page,
      limit,
    });
  } catch (error) {
    next(error);
  }
});

// Get employee by ID
router.get('/:id', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const employee = await prisma.employee.findFirst({
      where: {
        id: req.params.id,
        companyId: req.companyId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        position: true,
        status: true,
        hireDate: true,
        avatar: true,
        salary: true,
        createdAt: true,
        updatedAt: true,
        department: true,
        companyId: true,
        departmentId: true,
        // Don't include password in response
      },
    });

    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    res.json(redactEmployee(req, employee));
  } catch (error) {
    next(error);
  }
});

// Create employee
router.post('/', requirePermission('manageEmployees'), denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    const data = employeeSchema.parse(req.body);

    // Check company plan limits
    const company = await prisma.company.findUnique({
      where: { id: req.companyId! },
      select: { planType: true, employeeLimit: true, jobOpeningLimit: true },
    });

    if (!company) {
      return res.status(404).json({ message: 'Company not found' });
    }

    const { employeeLimit } = getCompanyLimits(company);
    if (employeeLimit !== null) {
      const currentCount = await prisma.employee.count({ where: { companyId: req.companyId! } });
      if (currentCount >= employeeLimit) {
        return res.status(403).json({ message: `Employee limit reached for your plan (${employeeLimit}). Contact support to upgrade.` });
      }
    }

    // Verify department belongs to company
    const department = await prisma.department.findFirst({
      where: {
        id: data.departmentId,
        companyId: req.companyId,
      },
    });

    if (!department) {
      return res.status(404).json({ message: 'Department not found' });
    }

    // Setting pay is a separate grant from managing the employee record.
    if (data.salary != null && !req.permissions?.canEditSalary) {
      return res.status(403).json({ message: 'You do not have permission to set salaries' });
    }

    // Hash password before storing
    const hashedPassword = await bcrypt.hash(data.password, 10);

    const employee = await prisma.employee.create({
      data: {
        ...data,
        password: hashedPassword,
        companyId: req.companyId!,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        position: true,
        status: true,
        hireDate: true,
        avatar: true,
        salary: true,
        createdAt: true,
        updatedAt: true,
        department: true,
        companyId: true,
        departmentId: true,
        // Don't include password in response
      },
    });

    // Notify company admins/HR that a new employee was added
    void createNotification({
      companyId: req.companyId!,
      type: 'NEW_EMPLOYEE',
      title: `${employee.name} was added`,
      description: 'Please complete missing employee information.',
      data: {
        employeeId: employee.id,
        employeeName: employee.name,
        email: employee.email,
        departmentId: employee.departmentId,
      },
    });

    res.status(201).json(redactEmployee(req, employee));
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

// Update employee
router.put('/:id', requirePermission('manageEmployees'), denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    const updateSchema = employeeSchema.partial();
    const data = updateSchema.parse(req.body);

    // Check employee exists and belongs to company
    const existing = await prisma.employee.findFirst({
      where: {
        id: req.params.id,
        companyId: req.companyId,
      },
    });

    if (!existing) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    // If department is being updated, verify it belongs to company
    if (data.departmentId) {
      const department = await prisma.department.findFirst({
        where: {
          id: data.departmentId,
          companyId: req.companyId,
        },
      });

      if (!department) {
        return res.status(404).json({ message: 'Department not found' });
      }
    }

    // Setting pay is a separate grant from managing the employee record.
    if (data.salary != null && !req.permissions?.canEditSalary) {
      return res.status(403).json({ message: 'You do not have permission to set salaries' });
    }

    // Hash password if being updated
    const updateData: any = { ...data };
    if (data.password) {
      updateData.password = await bcrypt.hash(data.password, 10);
    }

    const employee = await prisma.employee.update({
      where: { id: req.params.id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        position: true,
        status: true,
        hireDate: true,
        avatar: true,
        salary: true,
        createdAt: true,
        updatedAt: true,
        department: true,
        companyId: true,
        departmentId: true,
        // Don't include password in response
      },
    });

    res.json(redactEmployee(req, employee));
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

// Delete employee
router.delete('/:id', requirePermission('manageEmployees'), denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    const employee = await prisma.employee.findFirst({
      where: {
        id: req.params.id,
        companyId: req.companyId,
      },
    });

    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    await prisma.employee.delete({
      where: { id: req.params.id },
    });

    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// Calculate salary for employee based on attendance
router.get('/:id/salary', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    // A pay breakdown is salary data, whatever the route is called.
    if (!canSeeSalary(req)) {
      return res.status(403).json({ message: 'You do not have permission to view salary information' });
    }

    const { id } = req.params;
    const month = req.query.month as string; // Format: YYYY-MM
    const year = req.query.year as string; // Format: YYYY

    // Get employee
    const employee = await prisma.employee.findFirst({
      where: {
        id,
        companyId: req.companyId,
      },
      include: {
        company: {
          select: {
            workingDays: true,
            shiftStartTime: true,
            shiftEndTime: true,
          },
        },
      },
    });

    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    if (!employee.salary) {
      return res.status(400).json({ message: 'Employee salary not set' });
    }

    // Determine month/year for calculation
    let targetYear: number;
    let targetMonth: number;
    
    if (month && year) {
      targetYear = parseInt(year);
      targetMonth = parseInt(month) - 1; // 0-indexed
    } else {
      // Default to current month
      const now = new Date();
      targetYear = now.getFullYear();
      targetMonth = now.getMonth();
    }

    // Get first and last day of month
    const startDate = new Date(Date.UTC(targetYear, targetMonth, 1, 0, 0, 0, 0));
    const endDate = new Date(Date.UTC(targetYear, targetMonth + 1, 0, 23, 59, 59, 999));

    // Get company settings
    const workingDays = employee.company.workingDays || [1, 2, 3, 4, 5]; // Default Monday-Friday
    const shiftStartTime = employee.company.shiftStartTime || '09:00:00';
    const shiftEndTime = employee.company.shiftEndTime || '17:00:00';

    // Parse shift times
    const [startHour, startMinute] = shiftStartTime.split(':').map(Number);
    const [endHour, endMinute] = shiftEndTime.split(':').map(Number);
    const shiftHours = (endHour + endMinute / 60) - (startHour + startMinute / 60);

    // Get attendance records for the month
    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: {
        employeeId: id,
        date: {
          gte: startDate,
          lte: endDate,
        },
      },
      orderBy: {
        date: 'asc',
      },
    });

    // Calculate expected working days in the month
    let expectedWorkingDays = 0;
    const currentDate = new Date(startDate);
    while (currentDate <= endDate) {
      const dayOfWeek = currentDate.getUTCDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
      // Convert to ISO 8601: Monday=1, Tuesday=2, ..., Sunday=7
      const isoDay = dayOfWeek === 0 ? 7 : dayOfWeek;
      if (workingDays.includes(isoDay)) {
        expectedWorkingDays++;
      }
      currentDate.setUTCDate(currentDate.getUTCDate() + 1);
    }

    // Calculate actual hours worked and track days
    let actualHours = 0;
    let absentDays = 0;
    let onLeaveDays = 0;
    let onVacationDays = 0;
    let overtimeHours = 0;

    const workingDaysSet = new Set(workingDays);

    // Check each day in the month
    const checkDate = new Date(startDate);
    while (checkDate <= endDate) {
      const dayOfWeek = checkDate.getUTCDay();
      const isoDay = dayOfWeek === 0 ? 7 : dayOfWeek;
      const dateStr = `${checkDate.getUTCFullYear()}-${String(checkDate.getUTCMonth() + 1).padStart(2, '0')}-${String(checkDate.getUTCDate()).padStart(2, '0')}`;

      if (!workingDaysSet.has(isoDay)) {
        // Not a working day, skip
        checkDate.setUTCDate(checkDate.getUTCDate() + 1);
        continue;
      }

      const record = attendanceRecords.find((r: any) => {
        const recordDateStr = `${r.date.getUTCFullYear()}-${String(r.date.getUTCMonth() + 1).padStart(2, '0')}-${String(r.date.getUTCDate()).padStart(2, '0')}`;
        return recordDateStr === dateStr;
      });

      if (!record) {
        // No record = absent
        absentDays++;
      } else if (record.status === 'ON_LEAVE') {
        // On leave - don't count as missing
        onLeaveDays++;
      } else if (record.status === 'ON_VACATION') {
        // On vacation - don't count as missing
        onVacationDays++;
      } else if (record.status === 'ABSENT') {
        // Explicitly marked absent
        absentDays++;
      } else if (record.checkIn && record.checkOut) {
        // Calculate actual hours worked
        const workedHours = record.hours || 0;
        actualHours += workedHours;
      } else if (record.checkIn && !record.checkOut) {
        // Checked in but not out - count partial day
        // Extract time from check-in (hours and minutes only) - use local time
        const checkInDate = new Date(record.checkIn);
        const checkInHour = checkInDate.getHours();
        const checkInMinute = checkInDate.getMinutes();
        const checkInTimeMinutes = checkInHour * 60 + checkInMinute;
        
        // Calculate shift end time in minutes
        const shiftEndMinutes = endHour * 60 + endMinute;
        
        // Calculate hours from check-in time to expected end time (assuming they worked until end)
        let workedHours = 0;
        if (checkInTimeMinutes <= shiftEndMinutes) {
          const workedMinutes = shiftEndMinutes - checkInTimeMinutes;
          workedHours = workedMinutes / 60;
        }
        actualHours += Math.max(0, workedHours);
        
        // No overtime calculation since we don't know when they checked out
      }

      checkDate.setUTCDate(checkDate.getUTCDate() + 1);
    }

    // Calculate expected hours: total working days in the month (should show full month)
    const expectedHours = expectedWorkingDays * shiftHours;

    // Calculate missing hours: only count actual absences, not vacation/leave days
    // Missing hours = (expected working days - vacation days - leave days) × shift hours - actual hours
    // This ensures vacation and leave days don't cause deductions
    const expectedWorkingDaysAfterLeaveAndVacation = expectedWorkingDays - onLeaveDays - onVacationDays;
    const expectedHoursAfterLeaveAndVacation = expectedWorkingDaysAfterLeaveAndVacation * shiftHours;
    const missingHours = Math.max(0, expectedHoursAfterLeaveAndVacation - actualHours);

    // Calculate overtime: if actual hours > expected hours, the excess is overtime
    overtimeHours = Math.max(0, actualHours - expectedHours);

    // Calculate salary deduction
    const hourlyRate = Number(employee.salary) / expectedHours;
    const deduction = missingHours * hourlyRate;
    const finalSalary = Math.max(0, Number(employee.salary) - deduction);

    res.json({
      employeeId: employee.id,
      employeeName: employee.name,
      month: targetMonth + 1,
      year: targetYear,
      monthlySalary: Number(employee.salary),
      expectedWorkingDays,
      expectedHours: Math.round(expectedHours * 100) / 100,
      actualHours: Math.round(actualHours * 100) / 100,
      missingHours: Math.round(missingHours * 100) / 100,
      absentDays,
      onLeaveDays,
      onVacationDays,
      overtimeHours: Math.round(overtimeHours * 100) / 100,
      hourlyRate: Math.round(hourlyRate * 100) / 100,
      deduction: Math.round(deduction * 100) / 100,
      finalSalary: Math.round(finalSalary * 100) / 100,
    });
  } catch (error) {
    next(error);
  }
});

export { router as employeesRoutes };

