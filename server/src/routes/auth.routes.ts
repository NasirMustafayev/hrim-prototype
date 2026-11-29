import express from 'express';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { authenticateToken, AuthRequest } from '../middleware/auth.middleware.js';
import { demoPrisma as prisma } from '../lib/prisma-demo.js';
import { effectivePlan } from '../lib/plan.js';
import { loadPermissions } from '../middleware/permissions.middleware.js';
import { DEMO_COMPANY_NAME, DEMO_COMPANY_ID, DEMO_USER_ID, clearDemoStore, seedDemoData } from '../middleware/demo.middleware.js';
import { verifyTurnstile } from '../lib/turnstile.js';
import { JWT_SECRET } from '../lib/secrets.js';
import { authLimiter } from '../middleware/rate-limit.middleware.js';
import { createHash, randomBytes } from 'node:crypto';
import { APP_URL } from '../lib/secrets.js';
import { passwordResetMail, sendMail } from '../lib/mail.service.js';
import { seedCompanyHolidays } from '../lib/calendar.service.js';

const router = express.Router();
const seedPrisma = new PrismaClient();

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

// Validation schemas
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  turnstileToken: z.string().optional(),
});

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  confirmPassword: z.string(),
  companyName: z.string().min(2),
  industry: z.string().optional(),
  address: z.string().optional(),
  turnstileToken: z.string().optional(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

// Login
router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const { email, password, turnstileToken } = loginSchema.parse(req.body);

    const isTurnstileValid = await verifyTurnstile(turnstileToken);
    if (!isTurnstileValid) {
      return res.status(400).json({ message: 'Turnstile verification failed' });
    }

    // Find user
    const user = await prisma.user.findUnique({
      where: { email },
      include: { company: true, companyRole: true },
    });

    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Verify password
    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    if (user.companyId !== DEMO_COMPANY_ID) {
      try {
        await seedPrisma.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        });
        await seedPrisma.company.update({
          where: { id: user.companyId },
          data: { lastActiveAt: new Date() },
        });
      } catch (err) {
        console.warn('[Auth] Failed to update last login/activity', err);
      }
    }

    // Generate JWT token
    const token = jwt.sign(
      {
        userId: user.id,
        companyId: user.companyId,
        role: user.role,
        companyRoleId: user.companyRoleId,
        // Stamps the token with the generation it was issued in. Bumping the
        // column invalidates every token already out there, which is what makes
        // a password change or a forced sign-out take effect before the seven
        // days are up.
        tokenVersion: user.tokenVersion,
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        companyId: user.companyId,
        role: user.role,
        companyRoleId: user.companyRoleId,
        companyRole: user.companyRole
          ? { id: user.companyRole.id, name: user.companyRole.name, permissions: user.companyRole.permissions }
          : null,
      },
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

// Demo login (no registration needed)
router.post('/demo-login', authLimiter, async (_req, res, next) => {
  try {
    const { company, demoUser } = await seedDemoData(seedPrisma);

    // Reset in-memory demo store snapshot
      clearDemoStore(company.id);

    const token = jwt.sign(
      {
        userId: demoUser.id,
        companyId: company.id,
        role: demoUser.role,
        companyRoleId: demoUser.companyRoleId,
        isDemo: true,
      },
      JWT_SECRET,
      { expiresIn: '1d' }
    );

    res.json({
      token,
      user: {
        id: demoUser.id,
        name: demoUser.name,
        email: demoUser.email,
        companyId: company.id,
        companyName: company.name || DEMO_COMPANY_NAME,
        role: demoUser.role,
        companyRoleId: demoUser.companyRoleId,
        companyRole: null,
        isDemo: true,
      },
    });
  } catch (error) {
    console.error('Demo login error:', error);
    try {
      // Fallback: in-memory demo without DB
      clearDemoStore(DEMO_COMPANY_ID);
      const fallbackToken = jwt.sign(
        {
          userId: DEMO_USER_ID,
          companyId: DEMO_COMPANY_ID,
          role: 'ADMIN',
          isDemo: true,
        },
        JWT_SECRET,
        { expiresIn: '1d' }
      );

      return res.json({
        token: fallbackToken,
        user: {
          id: DEMO_USER_ID,
          name: 'Demo Admin',
          email: 'demo@demo.corp',
          companyId: DEMO_COMPANY_ID,
          companyName: DEMO_COMPANY_NAME,
          role: 'ADMIN',
          companyRoleId: null,
          companyRole: null,
          isDemo: true,
        },
      });
    } catch (fallbackError) {
      console.error('Demo login fallback error:', fallbackError);
      next(fallbackError);
    }
  }
});

// Register
router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);

    const isTurnstileValid = await verifyTurnstile(data.turnstileToken);
    if (!isTurnstileValid) {
      return res.status(400).json({ message: 'Turnstile verification failed' });
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (existingUser) {
      return res.status(400).json({ message: 'User with this email already exists' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(data.password, 10);

    // Helper function to generate slug from company name
    const generateSlug = (name: string): string => {
      if (!name || name.trim().length === 0) {
        return 'company';
      }
      return name
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, '') // Remove special characters
        .replace(/[\s_-]+/g, '-') // Replace spaces, underscores, and multiple hyphens with single hyphen
        .replace(/^-+|-+$/g, '') // Remove leading/trailing hyphens
        || 'company'; // Fallback to 'company' if slug is empty
    };

    // Create company and user in a transaction (real Prisma client for $transaction)
    // Generate unique slug inside transaction to prevent race conditions
    const result = await seedPrisma.$transaction(async (tx) => {
      // Generate unique slug
      const baseSlug = generateSlug(data.companyName);
      let slug = baseSlug;
      let counter = 1;
      
      // Check if slug exists and increment counter until we find a unique one
      // This is done inside the transaction to ensure atomicity
      while (true) {
        const existing = await tx.company.findUnique({ where: { slug } });
        if (!existing) {
          break; // Slug is available
        }
        slug = `${baseSlug}-${counter}`;
        counter++;
        
        // Safety check to prevent infinite loop
        if (counter > 1000) {
          // Fallback to using timestamp if we can't find a unique slug
          slug = `${baseSlug}-${Date.now()}`;
          break;
        }
      }

      // Create company
      const company = await tx.company.create({
        data: {
          name: data.companyName,
          slug: slug,
          industry: data.industry,
          address: data.address,
        },
      });

      // Create user (as admin of the company)
      const user = await tx.user.create({
        data: {
          name: data.name,
          email: data.email,
          password: hashedPassword,
          companyId: company.id,
          role: 'ADMIN',
        },
        include: {
          company: true,
        },
      });

      return { user, company };
    });

    // Generate JWT token
    // Give the new company a holiday calendar straight away. Without one, its
    // first month of attendance counts every public holiday as an absence.
    // Outside the transaction and non-fatal: a failure here is a missing
    // calendar the user can re-seed from settings, not a failed signup.
    try {
      const year = new Date().getUTCFullYear();
      for (const y of [year, year + 1]) {
        await seedCompanyHolidays(result.user.companyId, 'AZ', y);
      }
    } catch (seedError) {
      console.error('[Register] Failed to seed holiday calendar', seedError);
    }

    const token = jwt.sign(
      {
        userId: result.user.id,
        companyId: result.user.companyId,
        role: result.user.role,
        tokenVersion: 0,
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      token,
      user: {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email,
        companyId: result.user.companyId,
        role: result.user.role,
        companyRoleId: result.user.companyRoleId,
        companyRole: null,
      },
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

// Get current user
router.get('/me', authenticateToken, loadPermissions, async (req: AuthRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: {
        id: true,
        name: true,
        email: true,
        companyId: true,
        role: true,
        companyRoleId: true,
        companyRole: {
          select: {
            id: true,
            name: true,
            permissions: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // The caller's effective permissions, already resolved by loadPermissions
    // from the custom role, the company override and the built-in default. The
    // frontend previously had no way to know what the current user may do, so it
    // showed every button to everyone and let the API refuse the ones it should
    // not have offered.
    res.json({ ...user, permissions: req.permissions });
  } catch (error) {
    next(error);
  }
});

// Update profile
router.patch('/me', authenticateToken, loadPermissions, async (req: AuthRequest, res, next) => {
  try {
    const updateSchema = z.object({
      name: z.string().min(2).optional(),
      email: z.string().email().optional(),
    });

    const data = updateSchema.parse(req.body);

    // Check if email is being changed and if it's already taken
    if (data.email) {
      const existingUser = await prisma.user.findUnique({
        where: { email: data.email },
      });

      if (existingUser && existingUser.id !== req.userId) {
        return res.status(400).json({ message: 'Email already in use' });
      }
    }

    const updatedUser = await prisma.user.update({
      where: { id: req.userId },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        companyId: true,
        role: true,
        companyRoleId: true,
        companyRole: {
          select: {
            id: true,
            name: true,
            permissions: true,
          },
        },
      },
    });

    res.json(updatedUser);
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

// Change password
router.post('/change-password', authenticateToken, loadPermissions, async (req: AuthRequest, res, next) => {
  try {
    const passwordSchema = z.object({
      currentPassword: z.string().min(6),
      newPassword: z.string().min(6),
      confirmPassword: z.string(),
    }).refine((data) => data.newPassword === data.confirmPassword, {
      message: "New passwords don't match",
      path: ["confirmPassword"],
    });

    const { currentPassword, newPassword } = passwordSchema.parse(req.body);

    // Get user with password
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Verify current password
    const isValid = await bcrypt.compare(currentPassword, user.password);
    if (!isValid) {
      return res.status(401).json({ message: 'Current password is incorrect' });
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Bumping tokenVersion signs out every other device holding a token issued
    // under the old password — the point of changing it. The caller would be
    // signed out too, so they are handed a replacement token for this session.
    const updated = await prisma.user.update({
      where: { id: req.userId },
      data: { password: hashedPassword, tokenVersion: { increment: 1 } },
      select: { id: true, companyId: true, role: true, companyRoleId: true, tokenVersion: true },
    });

    const token = jwt.sign(
      {
        userId: updated.id,
        companyId: updated.companyId,
        role: updated.role,
        companyRoleId: updated.companyRoleId,
        tokenVersion: updated.tokenVersion,
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({ message: 'Password changed successfully', token });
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

// Create user (admin, advanced plan)
router.post('/users', authenticateToken, loadPermissions, async (req: AuthRequest, res, next) => {
  try {
    if (!ensureAdmin(req)) {
      return res.status(403).json({ message: 'Only admins can create users' });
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
      email: z.string().email(),
      password: z.string().min(6),
      role: z.enum(['ADMIN', 'HR_MANAGER', 'MANAGER', 'USER']).default('USER'),
      companyRoleId: z.string().nullable().optional(),
    });

    const data = schema.parse(req.body);

    const existingUser = await prisma.user.findUnique({
      where: { email: data.email },
      select: { id: true },
    });

    if (existingUser) {
      return res.status(400).json({ message: 'User with this email already exists' });
    }

    let companyRoleId = data.companyRoleId ?? null;
    if (companyRoleId) {
      const role = await prisma.companyRole.findUnique({
        where: { id: companyRoleId },
        select: { id: true, companyId: true },
      });
      if (!role || role.companyId !== req.companyId) {
        return res.status(400).json({ message: 'Invalid role for this company' });
      }
    }

    const hashedPassword = await bcrypt.hash(data.password, 10);

    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        password: hashedPassword,
        companyId: req.companyId!,
        role: data.role,
        companyRoleId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        companyRoleId: true,
        companyRole: { select: { id: true, name: true, permissions: true } },
      },
    });

    res.status(201).json(user);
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

// List users (admin only, advanced plan)
router.get('/users', authenticateToken, loadPermissions, async (req: AuthRequest, res, next) => {
  try {
    if (!ensureAdmin(req)) {
      return res.status(403).json({ message: 'Only admins can manage users' });
    }
    const planCheck = await requireAdvancedPlan(req.companyId!);
    if (planCheck) {
      return res.status(planCheck.status).json({ message: planCheck.message });
    }

    const users = await prisma.user.findMany({
      where: { companyId: req.companyId! },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        companyRoleId: true,
        companyRole: { select: { id: true, name: true, permissions: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    res.json(users);
  } catch (error) {
    next(error);
  }
});

// Update user role (admin only, advanced plan)
router.patch('/users/:id/role', authenticateToken, loadPermissions, async (req: AuthRequest, res, next) => {
  try {
    if (!ensureAdmin(req)) {
      return res.status(403).json({ message: 'Only admins can update roles' });
    }
    if (req.isDemo) {
      return res.status(403).json({ message: 'Demo accounts are read-only' });
    }
    const planCheck = await requireAdvancedPlan(req.companyId!);
    if (planCheck) {
      return res.status(planCheck.status).json({ message: planCheck.message });
    }

    const schema = z.object({
      role: z.enum(['ADMIN', 'HR_MANAGER', 'MANAGER', 'USER']).optional(),
      companyRoleId: z.string().nullable().optional(),
    });

    const data = schema.parse(req.body);

    const user = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { id: true, companyId: true },
    });

    if (!user || user.companyId !== req.companyId) {
      return res.status(404).json({ message: 'User not found' });
    }

    let companyRoleId = data.companyRoleId ?? null;
    if (companyRoleId) {
      const role = await prisma.companyRole.findUnique({
        where: { id: companyRoleId },
        select: { id: true, companyId: true },
      });
      if (!role || role.companyId !== req.companyId) {
        return res.status(400).json({ message: 'Invalid role for this company' });
      }
    }

    const updated = await prisma.user.update({
      where: { id: req.params.id },
      data: {
        role: data.role,
        companyRoleId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        companyRoleId: true,
        companyRole: { select: { id: true, name: true, permissions: true } },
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

// Logout (client-side token removal, but we can track here if needed)
router.post('/logout', authenticateToken, loadPermissions, (req: AuthRequest, res) => {
  if (req.isDemo && req.companyId) {
    clearDemoStore(req.companyId);
  }
  res.json({ message: 'Logged out successfully' });
});


// ---------------------------------------------------------------------------
// Password reset
// ---------------------------------------------------------------------------

/** How long a reset link stays usable. */
const RESET_TTL_MINUTES = 60;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Start a reset.
 *
 * Always answers 200 with the same body, whether or not the address belongs to
 * an account. Anything else turns this endpoint into a way to test which email
 * addresses are registered.
 */
router.post('/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const generic = {
      message: 'If that address has an account, a reset link is on its way.',
    };

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      select: { id: true, name: true, email: true },
    });

    if (!user) return res.json(generic);

    // Only the digest is stored, so a leaked backup does not hand over working
    // reset links. The raw token exists only in the email.
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + RESET_TTL_MINUTES * 60_000);

    // Outstanding links for this user are burned: requesting a new one should
    // invalidate the old, or a forwarded email stays live for an hour.
    await prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    await prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash: hashToken(token), expiresAt },
    });

    const link = `${APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
    await sendMail(passwordResetMail(user.email, user.name, link, RESET_TTL_MINUTES));

    res.json(generic);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'A valid email address is required' });
    }
    next(error);
  }
});

/**
 * Complete a reset.
 *
 * Consumes the token, sets the new password and bumps tokenVersion, which signs
 * out every session the old password left behind — the point of resetting it
 * after a compromise.
 */
router.post('/reset-password', authLimiter, async (req, res, next) => {
  try {
    const { token, newPassword } = z
      .object({ token: z.string().min(10), newPassword: z.string().min(6) })
      .parse(req.body);

    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { select: { id: true, email: true } } },
    });

    // One message for every failure mode: expired, already used, or never
    // existed are indistinguishable to the caller.
    const invalid = { message: 'That reset link is invalid or has expired.' };
    if (!record || record.usedAt || record.expiresAt.getTime() < Date.now()) {
      return res.status(400).json(invalid);
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: record.userId },
        data: { password: hashedPassword, tokenVersion: { increment: 1 } },
      }),
      prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
    ]);

    res.json({ message: 'Your password has been changed. Please sign in.' });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res
        .status(400)
        .json({ message: 'Validation error', errors: error.flatten().fieldErrors });
    }
    next(error);
  }
});

export { router as authRoutes };

