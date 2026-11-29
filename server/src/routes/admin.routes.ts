import express from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma-demo.js';
import { enforceFreeLimits, FREE_EMPLOYEE_LIMIT, FREE_JOB_LIMIT } from '../lib/plan.js';
import { Prisma } from '@prisma/client';
import { ADMIN_JWT_SECRET, ADMIN_PASSWORD_SHA256 } from '../lib/secrets.js';

const router = express.Router();

function hashPassword(password: string) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

/** Constant-time hex-digest comparison, so a wrong password cannot be narrowed
 *  down by timing the response. */
function digestsMatch(a: string, b: string) {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function requireAdminToken(req: express.Request, res: express.Response, next: express.NextFunction) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Admin authentication required' });
  try {
    const decoded = jwt.verify(token, ADMIN_JWT_SECRET) as any;
    if (!decoded?.isAdmin) throw new Error('Not admin');
    (req as any).admin = true;
    next();
  } catch {
    return res.status(403).json({ message: 'Invalid admin token' });
  }
}

router.post('/login', async (req, res) => {
  const schema = z.object({ password: z.string().min(6) });
  const data = schema.safeParse(req.body);
  if (!data.success) {
    return res.status(400).json({ message: 'Invalid password' });
  }

  const storedHash = ADMIN_PASSWORD_SHA256;
  if (!storedHash) {
    return res.status(500).json({ message: 'Admin password not configured. Set ADMIN_PASSWORD_SHA256 env to a SHA-256 hash.' });
  }

  const incomingHash = hashPassword(data.data.password);
  if (!digestsMatch(incomingHash, storedHash)) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }

  const token = jwt.sign({ isAdmin: true }, ADMIN_JWT_SECRET, { expiresIn: '12h' });
  res.json({ token });
});

router.get('/stats', requireAdminToken, async (_req, res, next) => {
  try {
    const [companies, users, employees, jobs, freeCount, advancedCount] = await Promise.all([
      prisma.company.count(),
      prisma.user.count(),
      prisma.employee.count(),
      prisma.job.count(),
      prisma.company.count({ where: { planType: 'FREE' } }),
      prisma.company.count({ where: { planType: 'ADVANCED' } }),
    ]);

    res.json({
      companies,
      users,
      employees,
      jobs,
      freeCompanies: freeCount,
      advancedCompanies: advancedCount,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/companies', requireAdminToken, async (req, res, next) => {
  try {
    const search = (req.query.search as string)?.trim();
    const list = await prisma.company.findMany({
      select: {
        id: true,
        name: true,
        planType: true,
        employeeLimit: true,
        jobOpeningLimit: true,
        planExpiresAt: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { users: true, employees: true, jobs: true } },
      },
      where: search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { slug: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: { createdAt: 'desc' },
    });
    res.json(list);
  } catch (error) {
    next(error);
  }
});

router.get('/companies/:id', requireAdminToken, async (req, res, next) => {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        name: true,
        slug: true,
        planType: true,
        employeeLimit: true,
        jobOpeningLimit: true,
        planExpiresAt: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { users: true, employees: true, jobs: true } },
        users: {
          select: { id: true, name: true, email: true, role: true, createdAt: true },
          orderBy: { createdAt: 'asc' },
        },
        employees: {
          select: {
            id: true,
            name: true,
            email: true,
            position: true,
            status: true,
            department: { select: { name: true } },
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        },
        jobs: {
          select: {
            id: true,
            title: true,
            status: true,
            postedDate: true,
            _count: { select: { applicants: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
      },
    });
    if (!company) return res.status(404).json({ message: 'Company not found' });
    res.json(company);
  } catch (error) {
    next(error);
  }
});

router.patch('/companies/:id/plan', requireAdminToken, async (req, res, next) => {
  try {
    const schema = z.object({
      planType: z.enum(['FREE', 'ADVANCED']),
      employeeLimit: z.number().int().nullable().optional(),
      jobOpeningLimit: z.number().int().nullable().optional(),
      subscriptionDuration: z.enum(['MONTH', 'YEAR']).optional(),
    });
    const data = schema.parse(req.body);

    let planExpiresAt: Date | null = null;
    if (data.planType === 'ADVANCED') {
      const now = new Date();
      const duration = data.subscriptionDuration || 'MONTH';
      planExpiresAt =
        duration === 'YEAR'
          ? new Date(now.setFullYear(now.getFullYear() + 1))
          : new Date(now.setMonth(now.getMonth() + 1));
    }

    const updated = await prisma.company.update({
      where: { id: req.params.id },
      data: {
        planType: data.planType,
        employeeLimit: data.employeeLimit ?? null,
        jobOpeningLimit: data.jobOpeningLimit ?? null,
        planExpiresAt,
      },
      select: {
        id: true,
        name: true,
        planType: true,
        employeeLimit: true,
        jobOpeningLimit: true,
        planExpiresAt: true,
      },
    });

    if (data.planType === 'FREE') {
      // enforce free limits: cap stored limits and deactivate extras
      await prisma.company.update({
        where: { id: req.params.id },
        data: {
          employeeLimit: FREE_EMPLOYEE_LIMIT,
          jobOpeningLimit: FREE_JOB_LIMIT,
        },
      });
      await enforceFreeLimits(prisma, req.params.id);
    }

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

router.delete('/companies/:id', requireAdminToken, async (req, res, next) => {
  try {
    await prisma.company.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return res.status(404).json({ message: 'Company not found' });
    }
    next(error);
  }
});

router.patch('/users/:id', requireAdminToken, async (req, res, next) => {
  try {
    const schema = z.object({
      name: z.string().min(1).optional(),
      email: z.string().email().optional(),
      role: z.enum(['ADMIN', 'HR_MANAGER', 'MANAGER', 'USER']).optional(),
    });
    const data = schema.parse(req.body);

    const updated = await prisma.user.update({
      where: { id: req.params.id },
      data,
      select: { id: true, name: true, email: true, role: true, companyId: true, createdAt: true },
    });
    res.json(updated);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return res.status(404).json({ message: 'User not found' });
    }
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Validation error', errors: error.flatten().fieldErrors });
    }
    next(error);
  }
});

router.delete('/users/:id', requireAdminToken, async (req, res, next) => {
  try {
    await prisma.user.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return res.status(404).json({ message: 'User not found' });
    }
    next(error);
  }
});

export { router as adminRoutes };
