import { Router, Response } from 'express';
import { NotificationType, Prisma } from '@prisma/client';
import { authenticateJWT, AuthRequest } from '../middlewares/auth.middleware';
import { prisma } from '../db';

const router = Router();
const legacySlaTitlePrefixes = [
  '🚨 Báo động SLA Tier ',
  '🚨 Cảnh báo quá hạn SLA sự cố ',
  '⚠️ Cảnh báo sắp quá hạn SLA: Sự cố ',
  '⚠️ Nhắc nhở sắp quá hạn SLA sự cố ',
];
const visibleInInbox: Prisma.NotificationWhereInput = {
  NOT: {
    type: NotificationType.STATUS_UPDATED,
    ticket: { is: { deletedAt: { not: null } } },
    OR: [
      { eventKey: { not: null, startsWith: 'sla:' } },
      {
        eventKey: null,
        OR: legacySlaTitlePrefixes.map((prefix) => ({ title: { startsWith: prefix } })),
      },
    ],
  },
};

const getParamAsString = (param: string | string[] | undefined): string => {
  if (Array.isArray(param)) return param[0] || '';
  return String(param || '');
};

// ============================================================================
// 1. GET /api/notifications - Lấy danh sách thông báo & số lượng chưa đọc (FR08, Risk R3, US-36, US-37)
// Phục vụ màn hình "04. Hộp thư Thông báo" trên Mobile và "03. Thông báo hệ thống" trên BMB Web
// ============================================================================
router.get('/', authenticateJWT, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.userId;
    const unreadOnly = req.query.unreadOnly === 'true';
    const rawLimit = req.query.limit ? parseInt(String(req.query.limit), 10) : 50;
    const limit = isNaN(rawLimit) || rawLimit <= 0 ? 50 : Math.min(rawLimit, 200);
    const rawOffset = req.query.offset ? parseInt(String(req.query.offset), 10) : 0;
    const offset = isNaN(rawOffset) || rawOffset < 0 ? 0 : rawOffset;

    const inbox = { ...visibleInInbox, userId };
    const unreadInbox = { ...inbox, isRead: false };
    const [notifications, unreadCount, total] = await prisma.$transaction([
      prisma.notification.findMany({
        where: unreadOnly ? unreadInbox : inbox,
        take: limit,
        skip: offset,
        include: {
          ticket: {
            select: {
              id: true,
              ticketCode: true,
              title: true,
              status: true,
              locationNote: true,
              deletedAt: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.notification.count({ where: unreadInbox }),
      prisma.notification.count({ where: inbox }),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });

    res.status(200).json({
      success: true,
      unreadCount, // Dùng để hiển thị chấm đỏ trên biểu tượng Chuông 🔔 ở Trang chủ
      total,
      limit,
      offset,
      notifications,
    });
  } catch (error) {
    console.error('Lỗi khi tải hộp thư thông báo:', error);
    res.status(500).json({ success: false, message: 'Lỗi khi tải hộp thư thông báo.' });
  }
});

// ============================================================================
// 2. PATCH /api/notifications/read-all - Đánh dấu tất cả là Đã đọc (US-36)
// ============================================================================
router.patch('/read-all', authenticateJWT, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const result = await prisma.notification.updateMany({
      where: { ...visibleInInbox, userId: req.user!.userId, isRead: false },
      data: { isRead: true },
    });

    res.status(200).json({
      success: true,
      message: `Đã đánh dấu đọc toàn bộ ${result.count} thông báo!`,
      updatedCount: result.count,
    });
  } catch (error) {
    console.error('Lỗi khi cập nhật trạng thái thông báo:', error);
    res.status(500).json({ success: false, message: 'Lỗi khi cập nhật trạng thái thông báo.' });
  }
});

// ============================================================================
// 3. PATCH /api/notifications/:id/read - Đánh dấu 1 thông báo là Đã đọc khi người dùng bấm vào (US-36)
// ============================================================================
router.patch('/:id/read', authenticateJWT, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const notificationId = getParamAsString(req.params.id);

    const existing = await prisma.notification.findUnique({
      where: { id: notificationId },
    });

    if (!existing || existing.userId !== req.user!.userId) {
      res.status(404).json({ success: false, message: 'Không tìm thấy thông báo!' });
      return;
    }

    const updated = await prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true },
    });

    res.status(200).json({
      success: true,
      message: 'Đã đánh dấu thông báo là đã đọc.',
      notification: updated,
    });
  } catch (error) {
    console.error('Lỗi khi đánh dấu đã đọc:', error);
    res.status(500).json({ success: false, message: 'Lỗi khi đánh dấu đã đọc.' });
  }
});

export default router;
