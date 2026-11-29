import { NotificationType, Prisma, PrismaClient } from '@prisma/client';

// Use direct Prisma client to ensure notifications are always available
const prisma = new PrismaClient();

export type NotificationPayload = {
  companyId: string;
  userId?: string | null;
  type: NotificationType;
  title: string;
  description?: string | null;
  data?: Record<string, unknown>;
};

export async function createNotification(payload: NotificationPayload) {
  try {
    return await prisma.notification.create({
      data: {
        companyId: payload.companyId,
        userId: payload.userId ?? null,
        type: payload.type,
        title: payload.title,
        description: payload.description ?? null,
        data: (payload.data as Prisma.InputJsonValue) ?? {},
      },
    });
  } catch (error) {
    console.error('[Notifications] Failed to create notification', error);
    return null;
  }
}

export async function markNotificationRead(id: string, companyId: string) {
  return prisma.notification.updateMany({
    where: { id, companyId },
    data: { read: true },
  });
}

export async function markAllNotificationsRead(companyId: string) {
  return prisma.notification.updateMany({
    where: { companyId, read: false },
    data: { read: true },
  });
}
