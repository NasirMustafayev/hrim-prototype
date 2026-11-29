import express from 'express';
import { z } from 'zod';
import { authenticateToken, AuthRequest } from '../middleware/auth.middleware.js';
import { requirePermission, denyDemoWrites } from '../middleware/permissions.middleware.js';
import { uploadLogo, getLogoUrl, deleteFile, getLogoPath } from '../middleware/upload.middleware.js';
import path from 'path';
import { demoPrisma as prisma } from '../lib/prisma-demo.js';
import { effectivePlan, isPlanExpired } from '../lib/plan.js';
import { DEMO_COMPANY_ID, getDemoCompanyStore } from '../middleware/demo.middleware.js';
import { CompanySize } from '@prisma/client';
import { seedCompanyHolidays, getHolidayMap } from '../lib/calendar.service.js';

/**
 * What a company says it wants the system for, asked during onboarding.
 * Used to decide which parts of the app to surface first rather than to
 * restrict anything — a company that only ticked attendance can still open
 * recruitment.
 */
export const USAGE_PURPOSES = [
  'ATTENDANCE',
  'RECRUITMENT',
  'PAYROLL',
  'LEAVE',
  'ORG_DIRECTORY',
] as const;

const router = express.Router();

const departmentSchema = z.object({
  name: z.string().min(2),
  description: z.string().optional(),
  managerId: z.string().optional(),
});

// Get all departments
router.get('/departments', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const departments = await prisma.department.findMany({
      where: {
        companyId: req.companyId,
      },
      include: {
        _count: {
          select: {
            employees: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    const departmentsWithCount = departments.map((dept: any) => ({
      id: dept.id,
      name: dept.name,
      description: dept.description,
      managerId: dept.managerId,
      employeeCount: dept._count.employees,
    }));

    res.json(departmentsWithCount);
  } catch (error) {
    next(error);
  }
});

// Create department
router.post('/departments', requirePermission('manageOrganization'), denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    const data = departmentSchema.parse(req.body);

    const department = await prisma.department.create({
      data: {
        ...data,
        companyId: req.companyId!,
      },
    });

    res.status(201).json(department);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        message: 'Validation error',
        errors: error.flatten().fieldErrors,
      });
    }
    // Handle unique constraint violation
    if ((error as any).code === 'P2002') {
      return res.status(400).json({
        message: 'Department with this name already exists',
      });
    }
    next(error);
  }
});

// Update department
router.patch('/departments/:id', requirePermission('manageOrganization'), denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    const updateSchema = departmentSchema.partial();
    const data = updateSchema.parse(req.body);

    const existing = await prisma.department.findFirst({
      where: {
        id: req.params.id,
        companyId: req.companyId,
      },
    });

    if (!existing) {
      return res.status(404).json({ message: 'Department not found' });
    }

    const department = await prisma.department.update({
      where: { id: req.params.id },
      data,
    });

    res.json(department);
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

// Delete department
router.delete('/departments/:id', requirePermission('manageOrganization'), denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    const department = await prisma.department.findFirst({
      where: {
        id: req.params.id,
        companyId: req.companyId,
      },
    });

    if (!department) {
      return res.status(404).json({ message: 'Department not found' });
    }

    await prisma.department.delete({
      where: { id: req.params.id },
    });

    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// Get organization settings
router.get('/settings', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    if (req.companyId === DEMO_COMPANY_ID) {
      const demoStore = getDemoCompanyStore();
      // The demo store predates these fields, so spell them out rather than
      // letting the client see undefined and guess. The demo is a finished
      // company: it is onboarded, and it is not a kiosk.
      return res.json({
        ...demoStore.company,
        onboardingComplete: true,
        kioskMode: false,
        kioskPhotoRequired: false,
        planExpired: false,
        purchasedPlanType: demoStore.company.planType,
      });
    }

    const company = await prisma.company.findUnique({
      where: { id: req.companyId },
      select: {
        name: true,
        logo: true,
        industry: true,
        address: true,
        phone: true,
        email: true,
        workingDays: true,
        shiftStartTime: true,
        shiftEndTime: true,
        planType: true,
        employeeLimit: true,
        jobOpeningLimit: true,
        planExpiresAt: true,
        size: true,
        usagePurposes: true,
        onboardedAt: true,
        kioskMode: true,
        kioskPhotoRequired: true,
        taxCountry: true,
        taxSettings: true,
      },
    });

    if (!company) {
      return res.status(404).json({ message: 'Company not found' });
    }

    // planType is what was bought; effectivePlan is what is still in force. The
    // sidebar and every plan-gated screen read the latter, so an expired term
    // actually closes the features it paid for.
    res.json({
      ...company,
      planType: effectivePlan(company),
      purchasedPlanType: company.planType,
      planExpired: isPlanExpired(company),
      onboardingComplete: company.onboardedAt !== null,
    });
  } catch (error) {
    next(error);
  }
});

// Upload logo endpoint
router.post('/settings/logo', requirePermission('manageSettings'), denyDemoWrites, uploadLogo.single('logo'), async (req: AuthRequest, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    if (req.companyId === DEMO_COMPANY_ID) {
      const demoStore = getDemoCompanyStore();
      demoStore.company.logo = getLogoUrl(req.file.filename);
      demoStore.company.updatedAt = new Date();
      return res.json(demoStore.company);
    }

    const company = await prisma.company.findUnique({
      where: { id: req.companyId! },
      select: { logo: true },
    });

    // Delete old logo file if it exists
    if (company?.logo) {
      // Check if it's a file path (not a URL or base64)
      if (!company.logo.startsWith('http://') && !company.logo.startsWith('https://') && !company.logo.startsWith('data:')) {
        let oldFilename: string;
        if (company.logo.startsWith('/files/logos/')) {
          oldFilename = company.logo.replace('/files/logos/', '');
        } else if (company.logo.startsWith('/api/files/logos/')) {
          // Legacy support
          oldFilename = company.logo.replace('/api/files/logos/', '');
        } else {
          oldFilename = path.basename(company.logo);
        }
        const oldLogoPath = getLogoPath(oldFilename);
        try {
          deleteFile(oldLogoPath);
        } catch (error) {
          console.error('Failed to delete old logo:', error);
        }
      }
    }

    // Save new logo URL
    const logoUrl = getLogoUrl(req.file.filename);
    const updatedCompany = await prisma.company.update({
      where: { id: req.companyId! },
      data: { logo: logoUrl },
      select: {
        name: true,
        logo: true,
        industry: true,
        address: true,
        phone: true,
        email: true,
        workingDays: true,
        shiftStartTime: true,
        shiftEndTime: true,
      },
    });

    res.json(updatedCompany);
  } catch (error) {
    next(error);
  }
});

// Delete logo endpoint
router.delete('/settings/logo', requirePermission('manageSettings'), denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    if (req.companyId === DEMO_COMPANY_ID) {
      const demoStore = getDemoCompanyStore();
      demoStore.company.logo = null;
      demoStore.company.updatedAt = new Date();
      return res.json(demoStore.company);
    }

    const company = await prisma.company.findUnique({
      where: { id: req.companyId! },
      select: { logo: true },
    });

    if (company?.logo) {
      // Delete logo file if it exists
      if (!company.logo.startsWith('http://') && !company.logo.startsWith('https://') && !company.logo.startsWith('data:')) {
        let filename: string;
        if (company.logo.startsWith('/files/logos/')) {
          filename = company.logo.replace('/files/logos/', '');
        } else if (company.logo.startsWith('/api/files/logos/')) {
          // Legacy support
          filename = company.logo.replace('/api/files/logos/', '');
        } else {
          filename = path.basename(company.logo);
        }
        const logoPath = getLogoPath(filename);
        try {
          deleteFile(logoPath);
        } catch (error) {
          console.error('Failed to delete logo file:', error);
        }
      }
    }

    const updatedCompany = await prisma.company.update({
      where: { id: req.companyId! },
      data: { logo: null },
      select: {
        name: true,
        logo: true,
        industry: true,
        address: true,
        phone: true,
        email: true,
        workingDays: true,
        shiftStartTime: true,
        shiftEndTime: true,
        planType: true,
        employeeLimit: true,
        jobOpeningLimit: true,
      },
    });

    res.json(updatedCompany);
  } catch (error) {
    next(error);
  }
});

// Update organization settings
router.put('/settings', requirePermission('manageSettings'), denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    const updateSchema = z.object({
      companyName: z.string().min(2).optional(),
      industry: z.string().optional(),
      address: z.string().optional(),
      phone: z.string().optional(),
      email: z.string().email().optional(),
      workingDays: z.array(z.number().int().min(1).max(7)).optional(),
      shiftStartTime: z.string().regex(/^([0-1][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$/).optional(),
      shiftEndTime: z.string().regex(/^([0-1][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$/).optional(),
    });

    const data = updateSchema.parse(req.body);

    const updateData: any = {};
    if (data.companyName) updateData.name = data.companyName;
    if (data.industry !== undefined) updateData.industry = data.industry;
    if (data.address !== undefined) updateData.address = data.address;
    if (data.phone !== undefined) updateData.phone = data.phone;
    if (data.email !== undefined) updateData.email = data.email;
    if (data.workingDays !== undefined) updateData.workingDays = data.workingDays;
    if (data.shiftStartTime !== undefined) updateData.shiftStartTime = data.shiftStartTime;
    if (data.shiftEndTime !== undefined) updateData.shiftEndTime = data.shiftEndTime;

    if (req.companyId === DEMO_COMPANY_ID) {
      const demoStore = getDemoCompanyStore();
      demoStore.company = {
        ...demoStore.company,
        ...updateData,
        updatedAt: new Date(),
      };
      return res.json(demoStore.company);
    }

    const company = await prisma.company.update({
      where: { id: req.companyId! },
      data: updateData,
      select: {
        name: true,
        logo: true,
        industry: true,
        address: true,
        phone: true,
        email: true,
        workingDays: true,
        shiftStartTime: true,
        shiftEndTime: true,
        planType: true,
        employeeLimit: true,
        jobOpeningLimit: true,
      },
    });

    res.json(company);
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
// Onboarding
// ---------------------------------------------------------------------------

const onboardingSchema = z.object({
  industry: z.string().min(2).max(120),
  size: z.nativeEnum(CompanySize),
  usagePurposes: z.array(z.enum(USAGE_PURPOSES)).min(1),
  workingDays: z.array(z.number().int().min(1).max(7)).min(1).max(7).optional(),
  shiftStartTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  shiftEndTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  taxCountry: z.string().length(2).optional(),
});

/**
 * Finish the new-company wizard.
 *
 * Idempotent: re-submitting updates the answers rather than failing, so a user
 * who reopens the wizard from settings can change what they said. onboardedAt is
 * only stamped once, because it is what the app uses to decide whether to
 * redirect into the wizard at all.
 */
router.post(
  '/onboarding',
  requirePermission('manageSettings'),
  denyDemoWrites,
  async (req: AuthRequest, res, next) => {
    try {
      const data = onboardingSchema.parse(req.body);

      const company = await prisma.company.update({
        where: { id: req.companyId },
        data: {
          industry: data.industry,
          size: data.size,
          usagePurposes: data.usagePurposes,
          taxCountry: data.taxCountry ?? 'AZ',
          ...(data.workingDays ? { workingDays: data.workingDays } : {}),
          ...(data.shiftStartTime ? { shiftStartTime: normaliseTime(data.shiftStartTime) } : {}),
          ...(data.shiftEndTime ? { shiftEndTime: normaliseTime(data.shiftEndTime) } : {}),
          onboardedAt: new Date(),
        },
        select: {
          id: true,
          industry: true,
          size: true,
          usagePurposes: true,
          onboardedAt: true,
          taxCountry: true,
        },
      });

      // A company that says it tracks time needs a holiday calendar before its
      // first month closes, and seeding it now means absence and payroll are
      // right from day one instead of after someone notices Novruz was counted
      // as sixteen absences.
      const year = new Date().getUTCFullYear();
      let seeded = 0;
      for (const y of [year, year + 1]) {
        seeded += await seedCompanyHolidays(company.id, company.taxCountry, y);
      }

      res.json({ ...company, holidaysSeeded: seeded });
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

/** Times are stored as HH:MM:SS; the wizard sends HH:MM. */
function normaliseTime(value: string): string {
  return value.length === 5 ? `${value}:00` : value;
}

// ---------------------------------------------------------------------------
// Public holidays
// ---------------------------------------------------------------------------

router.get('/holidays', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const year = Number(req.query.year) || new Date().getUTCFullYear();
    const from = new Date(Date.UTC(year, 0, 1));
    const to = new Date(Date.UTC(year, 11, 31));

    const map = await getHolidayMap(req.companyId!, from, to);
    const stored = await prisma.holiday.findMany({
      where: { companyId: req.companyId },
      orderBy: { date: 'asc' },
    });

    // The resolved list expands recurring entries into this year's dates; the
    // stored rows are what the editor edits.
    const holidays = [...map.entries()]
      .map(([date, name]) => ({ date, name }))
      .sort((a, b) => a.date.localeCompare(b.date));

    res.json({ year, holidays, stored });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/holidays',
  requirePermission('manageSettings'),
  denyDemoWrites,
  async (req: AuthRequest, res, next) => {
    try {
      const schema = z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        name: z.string().min(2).max(120),
        recurring: z.boolean().default(false),
      });
      const data = schema.parse(req.body);
      const [y, m, d] = data.date.split('-').map(Number);

      const holiday = await prisma.holiday.create({
        data: {
          companyId: req.companyId!,
          date: new Date(Date.UTC(y, m - 1, d)),
          name: data.name,
          recurring: data.recurring,
        },
      });
      res.status(201).json(holiday);
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res
          .status(400)
          .json({ message: 'Validation error', errors: error.flatten().fieldErrors });
      }
      if (error?.code === 'P2002') {
        return res.status(409).json({ message: 'That date is already a holiday' });
      }
      next(error);
    }
  }
);

router.delete(
  '/holidays/:id',
  requirePermission('manageSettings'),
  denyDemoWrites,
  async (req: AuthRequest, res, next) => {
    try {
      const deleted = await prisma.holiday.deleteMany({
        where: { id: req.params.id, companyId: req.companyId },
      });
      if (!deleted.count) return res.status(404).json({ message: 'Holiday not found' });
      res.json({ message: 'Holiday removed' });
    } catch (error) {
      next(error);
    }
  }
);

/** Re-seed the statutory calendar for a year, skipping dates already present. */
router.post(
  '/holidays/seed',
  requirePermission('manageSettings'),
  denyDemoWrites,
  async (req: AuthRequest, res, next) => {
    try {
      const year = Number(req.body?.year) || new Date().getUTCFullYear();
      const company = await prisma.company.findUnique({
        where: { id: req.companyId },
        select: { taxCountry: true },
      });
      const count = await seedCompanyHolidays(req.companyId!, company?.taxCountry ?? 'AZ', year);
      res.json({ year, added: count });
    } catch (error) {
      next(error);
    }
  }
);

// ---------------------------------------------------------------------------
// Clock-app kiosk settings
// ---------------------------------------------------------------------------

router.put(
  '/kiosk',
  requirePermission('manageSettings'),
  denyDemoWrites,
  async (req: AuthRequest, res, next) => {
    try {
      const schema = z.object({
        kioskMode: z.boolean(),
        kioskPhotoRequired: z.boolean(),
        // Four to eight digits, or null to clear. Guards the exit from kiosk
        // mode on a shared tablet; it is not an authentication factor and is
        // deliberately not treated as one.
        kioskPin: z.string().regex(/^\d{4,8}$/).nullable().optional(),
      });
      const data = schema.parse(req.body);

      const company = await prisma.company.update({
        where: { id: req.companyId },
        data: {
          kioskMode: data.kioskMode,
          kioskPhotoRequired: data.kioskPhotoRequired,
          ...(data.kioskPin !== undefined ? { kioskPin: data.kioskPin } : {}),
        },
        select: { kioskMode: true, kioskPhotoRequired: true, kioskPin: true },
      });

      res.json({ ...company, kioskPin: company.kioskPin ? true : false });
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

export { router as organizationRoutes };

