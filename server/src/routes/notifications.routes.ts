import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateToken, AuthRequest } from '../middleware/auth.middleware.js';
import { markAllNotificationsRead, markNotificationRead } from '../lib/notification.service.js';

const prisma = new PrismaClient();
const router = express.Router();

// List notifications for the authenticated user's company
router.get('/', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    const onlyUnread = req.query.unread === 'true';

    const notifications = await prisma.notification.findMany({
      where: {
        companyId: req.companyId,
        ...(onlyUnread ? { read: false } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    res.json(
      notifications.map((notification) => ({
        ...notification,
        data: typeof notification.data === 'string'
          ? (() => {
              try {
                return JSON.parse(notification.data);
              } catch {
                return {};
              }
            })()
          : notification.data,
      }))
    );
  } catch (error) {
    next(error);
  }
});

// Mark a single notification as read
router.post('/:id/read', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    await markNotificationRead(req.params.id, req.companyId!);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// Mark all as read
router.post('/read-all', authenticateToken, async (req: AuthRequest, res, next) => {
  try {
    await markAllNotificationsRead(req.companyId!);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

export { router as notificationsRoutes };
