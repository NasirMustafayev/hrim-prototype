import express from 'express';
import { z } from 'zod';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { denyDemoWrites } from '../middleware/permissions.middleware.js';
import { demoPrisma as prisma } from '../lib/prisma-demo.js';
import { sendMail, upgradeRequestMail } from '../lib/mail.service.js';
import { OPERATOR_EMAIL } from '../lib/secrets.js';

const router = express.Router();

/**
 * Ask to move off the free plan.
 *
 * There is no payment provider wired up, so this records the request and tells
 * the operator rather than pretending to take a card. The Upgrade page used to
 * open a dialog whose two buttons both simply closed it, which meant a customer
 * who wanted to pay had no way to say so.
 */
router.post('/', denyDemoWrites, async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      contactEmail: z.string().email(),
      contactPhone: z.string().max(40).optional(),
      message: z.string().max(2000).optional(),
    });
    const data = schema.parse(req.body);

    const company = await prisma.company.findUnique({
      where: { id: req.companyId },
      select: { id: true, name: true, planType: true },
    });
    if (!company) return res.status(404).json({ message: 'Company not found' });

    // One open request at a time: clicking the button twice should not create a
    // second ticket for the operator to work through.
    const existing = await prisma.upgradeRequest.findFirst({
      where: { companyId: company.id, status: 'OPEN' },
      select: { id: true, createdAt: true },
    });
    if (existing) {
      return res.status(200).json({
        ...existing,
        alreadyOpen: true,
        message: 'We already have your request and will be in touch shortly.',
      });
    }

    const created = await prisma.upgradeRequest.create({
      data: {
        companyId: company.id,
        requestedById: req.userId ?? null,
        requestedByName: req.userName ?? null,
        contactEmail: data.contactEmail,
        contactPhone: data.contactPhone ?? null,
        message: data.message ?? null,
      },
    });

    if (OPERATOR_EMAIL) {
      void sendMail(
        upgradeRequestMail(
          OPERATOR_EMAIL,
          company.name,
          data.contactEmail,
          data.contactPhone ?? null,
          data.message ?? null
        )
      );
    }

    res.status(201).json({
      ...created,
      message: 'Thanks — we have your request and will be in touch shortly.',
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

/** Whether this company already has a request outstanding. */
router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const request = await prisma.upgradeRequest.findFirst({
      where: { companyId: req.companyId },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ request });
  } catch (error) {
    next(error);
  }
});

export { router as upgradeRoutes };
