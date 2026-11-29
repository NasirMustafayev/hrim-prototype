import express from 'express';
import { z } from 'zod';
import { authenticateToken, AuthRequest } from '../middleware/auth.middleware.js';
import { UserRole } from '@prisma/client';
import { demoPrisma as prisma } from '../lib/prisma-demo.js';
import { effectivePlan } from '../lib/plan.js';

const router = express.Router();

const permissionsSchema = z.object({
  manageEmployees: z.boolean().default(false),
  manageAttendance: z.boolean().default(false),
  manageRecruitment: z.boolean().default(false),
  manageOrganization: z.boolean().default(false),
  manageSettings: z.boolean().default(false),
  canEditSalary: z.boolean().default(false),
  canExport: z.boolean().default(false),
  fields: z.object({
    employees: z.object({
      salary: z.boolean().default(false),
      phone: z.boolean().default(false),
      status: z.boolean().default(false),
      department: z.boolean().default(false),
    }).partial().default({}),
    attendance: z.object({
      checkInOut: z.boolean().default(false),
      editRecords: z.boolean().default(false),
    }).partial().default({}),
  }).partial().default({}),
}).default({});

async function requireAdvancedPlan(companyId: string) {
  if (!companyId) return { status: 400, message: 'Company not found' };
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { planType: true, planExpiresAt: true },
  });
  if (!company) {
    return { status: 404, message: 'Company not found' };
  }
  // effectivePlan, not planType: an expired paid term must actually end.
  if (effectivePlan(company) !== 'ADVANCED') {
    return { status: 403, message: 'Custom roles are available on Advanced plans only.' };
  }
  return null;
}

function ensureAdmin(req: AuthRequest) {
  return req.userRole === 'ADMIN';
}

const SYSTEM_ROLES: UserRole[] = ['ADMIN', 'HR_MANAGER', 'MANAGER', 'USER'];

// List company roles
router.get('/', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    if (!ensureAdmin(req)) {
      return res.status(403).json({ message: 'Only admins can manage roles' });
    }
    const planCheck = await requireAdvancedPlan(req.companyId!);
    if (planCheck) {
      return res.status(planCheck.status).json({ message: planCheck.message });
    }

    const roles = await prisma.companyRole.findMany({
      where: { companyId: req.companyId! },
      orderBy: { createdAt: 'asc' },
    });

    res.json(roles);
  } catch (error) {
    next(error);
  }
});

// List system role permissions for this company
router.get('/system', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    if (!ensureAdmin(req)) {
      return res.status(403).json({ message: 'Only admins can manage roles' });
    }
    const planCheck = await requireAdvancedPlan(req.companyId!);
    if (planCheck) {
      return res.status(planCheck.status).json({ message: planCheck.message });
    }

    const rows = await prisma.systemRolePermission.findMany({
      where: { companyId: req.companyId! },
    });

    const merged = SYSTEM_ROLES.map((role) => {
      const existing = rows.find((r: any) => r.role === role);
      return existing ? existing : { role, permissions: {} };
    });

    res.json(merged);
  } catch (error) {
    next(error);
  }
});

// Create role
router.post('/', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    if (!ensureAdmin(req)) {
      return res.status(403).json({ message: 'Only admins can manage roles' });
    }
    if (req.isDemo) {
      return res.status(403).json({ message: 'Demo accounts are read-only' });
    }
    const planCheck = await requireAdvancedPlan(req.companyId!);
    if (planCheck) {
      return res.status(planCheck.status).json({ message: planCheck.message });
    }

    const schema = z.object({
      name: z.string().min(2),
      description: z.string().optional(),
      permissions: permissionsSchema.optional(),
    });

    const data = schema.parse(req.body);

    const role = await prisma.companyRole.create({
      data: {
        name: data.name,
        description: data.description,
        companyId: req.companyId!,
        permissions: data.permissions || {},
      },
    });

    res.status(201).json(role);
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

// Update role
router.patch('/:id', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    if (!ensureAdmin(req)) {
      return res.status(403).json({ message: 'Only admins can manage roles' });
    }
    if (req.isDemo) {
      return res.status(403).json({ message: 'Demo accounts are read-only' });
    }
    const planCheck = await requireAdvancedPlan(req.companyId!);
    if (planCheck) {
      return res.status(planCheck.status).json({ message: planCheck.message });
    }

    const schema = z.object({
      name: z.string().min(2).optional(),
      description: z.string().optional(),
      permissions: permissionsSchema.optional(),
    });

    const data = schema.parse(req.body);

    const existing = await prisma.companyRole.findUnique({
      where: { id: req.params.id },
      select: { id: true, companyId: true },
    });

    if (!existing || existing.companyId !== req.companyId) {
      return res.status(404).json({ message: 'Role not found' });
    }

    const updated = await prisma.companyRole.update({
      where: { id: req.params.id },
      data: {
        name: data.name,
        description: data.description,
        permissions: data.permissions,
      },
    });

    res.json(updated);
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

// Delete role
router.delete('/:id', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    if (!ensureAdmin(req)) {
      return res.status(403).json({ message: 'Only admins can manage roles' });
    }
    if (req.isDemo) {
      return res.status(403).json({ message: 'Demo accounts are read-only' });
    }
    const planCheck = await requireAdvancedPlan(req.companyId!);
    if (planCheck) {
      return res.status(planCheck.status).json({ message: planCheck.message });
    }

    const existing = await prisma.companyRole.findUnique({
      where: { id: req.params.id },
      select: { id: true, companyId: true },
    });

    if (!existing || existing.companyId !== req.companyId) {
      return res.status(404).json({ message: 'Role not found' });
    }

    // Remove assignment from users before delete
    await prisma.user.updateMany({
      where: { companyRoleId: req.params.id },
      data: { companyRoleId: null },
    });

    await prisma.companyRole.delete({ where: { id: req.params.id } });

    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// Update system role permissions
router.patch('/system/:role', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    if (!ensureAdmin(req)) {
      return res.status(403).json({ message: 'Only admins can manage roles' });
    }
    if (req.isDemo) {
      return res.status(403).json({ message: 'Demo accounts are read-only' });
    }
    const planCheck = await requireAdvancedPlan(req.companyId!);
    if (planCheck) {
      return res.status(planCheck.status).json({ message: planCheck.message });
    }

    const roleParam = req.params.role as UserRole;
    if (!SYSTEM_ROLES.includes(roleParam)) {
      return res.status(400).json({ message: 'Invalid system role' });
    }

    // Storing a restrictive override for ADMIN would lock every administrator
    // out of the company with no way to undo it, so ADMIN always keeps full
    // permissions (see resolvePermissions in permissions.middleware.ts).
    if (roleParam === 'ADMIN') {
      return res.status(400).json({
        message: 'Admin permissions cannot be restricted. Create a custom role instead.',
      });
    }

    const schema = z.object({
      permissions: permissionsSchema,
    });

    const data = schema.parse(req.body);

    const updated = await prisma.systemRolePermission.upsert({
      where: { companyId_role: { companyId: req.companyId!, role: roleParam } },
      create: {
        companyId: req.companyId!,
        role: roleParam,
        permissions: data.permissions,
      },
      update: {
        permissions: data.permissions,
        updatedAt: new Date(),
      },
    });

    res.json(updated);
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

export { router as rolesRoutes };
