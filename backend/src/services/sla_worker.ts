/**
 * BACKGROUND SERVICE: SLA TRACKING & ESCALATION WORKER
 * - Tính toán thời hạn SLA dựa trên thời gian máy chủ (Server time).
 * - Cập nhật trạng thái ON_TRACK, AT_RISK (>= 80%), BREACHED (quá hạn).
 * - Tự động kích hoạt các cấp độ leo thang (Escalation Tiers 1, 2, 3).
 * - Hỗ trợ tạm dừng (Pause SLA) khi chờ vật tư hoặc hẹn giờ với cư dân.
 * - Gửi một thông báo cho mỗi người nhận, mốc SLA và cấp leo thang.
 * - 100% PERSISTENCE TRÊN NEON POSTGRESQL (Prisma SlaTracking & SystemSetting).
 */

import { TicketStatus, PriorityLevel, Role, NotificationType, Prisma } from '@prisma/client';
import { prisma } from '../db';
import { withActiveIncidentTicket } from './incident_ticket_state';
import { SlaTicketStatus, SlaTierConfig, SlaConfig } from '../data/resifix_store';

const DEFAULT_SLA_CONFIG: SlaConfig = {
  highPriority: { responseMinutes: 15, assignmentMinutes: 30, resolutionHours: 4 },
  mediumPriority: { responseMinutes: 30, assignmentMinutes: 60, resolutionHours: 12 },
  lowPriority: { responseMinutes: 60, assignmentMinutes: 120, resolutionHours: 24 },
  warningThresholdPercent: 80,
  autoEscalationHours: 2,
  alertDebounceMinutes: 15,
};

type SlaTicketInput = {
  id: string;
  ticketCode: string;
  createdAt: Date;
  status: TicketStatus | string;
  finalPriority?: PriorityLevel | null;
  aiSuggestedPriority?: PriorityLevel | null;
  assignedAt?: Date | null;
  acknowledgedAt?: Date | null;
  completedAt?: Date | null;
  resolvedConfirmedAt?: Date | null;
};

// Same end point as buildIncidentTimeline. Looking at a closed ticket must not age it.
function resolutionTime(ticket?: Partial<SlaTicketInput>): number {
  return ticket?.resolvedConfirmedAt?.getTime() ?? ticket?.completedAt?.getTime() ?? Date.now();
}

export class SlaWorkerService {
  private intervalId: NodeJS.Timeout | null = null;
  private isRunning: boolean = false;
  private cachedConfig: SlaConfig = DEFAULT_SLA_CONFIG;
  private lastConfigLoadTime: number = 0;

  // Lấy cấu hình SLA từ SystemSetting (có cache 30 giây giảm tải query)
  public async getSlaConfig(): Promise<SlaConfig> {
    const now = Date.now();
    if (now - this.lastConfigLoadTime < 30000) {
      return this.cachedConfig;
    }
    try {
      const setting = await prisma.systemSetting.findUnique({ where: { key: 'sla_config' } });
      if (setting?.value && typeof setting.value === 'object') {
        this.cachedConfig = setting.value as any;
        this.lastConfigLoadTime = now;
      }
    } catch {
      // Dùng cấu hình hiện tại nếu có lỗi tạm thời
    }
    return this.cachedConfig;
  }

  // Tính toán thời hạn theo mức ưu tiên
  public calculateDeadlinesWithConfig(
    createdAt: Date,
    priority: PriorityLevel | string,
    cfg: SlaConfig
  ): {
    responseDeadline: string;
    assignmentDeadline: string;
    resolutionDeadline: string;
  } {
    let tier: SlaTierConfig = cfg.mediumPriority;
    if (priority === PriorityLevel.HIGH || priority === 'HIGH') tier = cfg.highPriority;
    else if (priority === PriorityLevel.LOW || priority === 'LOW') tier = cfg.lowPriority;

    const createdTime = createdAt.getTime();
    const responseDeadline = new Date(createdTime + tier.responseMinutes * 60 * 1000).toISOString();
    const assignmentDeadline = new Date(createdTime + tier.assignmentMinutes * 60 * 1000).toISOString();
    const resolutionDeadline = new Date(createdTime + tier.resolutionHours * 60 * 60 * 1000).toISOString();

    return { responseDeadline, assignmentDeadline, resolutionDeadline };
  }

  // Format Prisma SlaTracking sang SlaTicketStatus interface
  public formatSlaTracking(t: any, ticket?: Partial<SlaTicketInput>): SlaTicketStatus {
    const now = Date.now();
    const respMs = new Date(t.responseDeadline).getTime();
    const assignMs = new Date(t.assignmentDeadline).getTime();
    const resMs = new Date(t.resolutionDeadline).getTime();

    return {
      ticketId: t.ticketId,
      ticketCode: t.ticketCode,
      priority: t.priority as any,
      status: t.status,
      responseDeadline: new Date(t.responseDeadline).toISOString(),
      assignmentDeadline: new Date(t.assignmentDeadline).toISOString(),
      resolutionDeadline: new Date(t.resolutionDeadline).toISOString(),
      slaStatus: t.slaStatus as any,
      isResponseBreached: (ticket?.assignedAt?.getTime() ?? now) > respMs,
      isAssignmentBreached: (ticket?.acknowledgedAt?.getTime() ?? now) > assignMs,
      isResolutionBreached: resolutionTime(ticket) > resMs,
      isPaused: Boolean(t.isPaused),
      pausedAt: t.pausedAt ? new Date(t.pausedAt).toISOString() : null,
      pauseReason: t.pauseReason || null,
      escalationTier: t.escalationTier || 0,
      lastAlertSentAt: t.lastAlertSentAt ? new Date(t.lastAlertSentAt).toISOString() : null,
    };
  }

  // Đánh giá và lưu trạng thái SLA của một ticket vào PostgreSQL
  public async evaluateTicketSla(ticket: SlaTicketInput): Promise<SlaTicketStatus | null> {
    const cfg = await this.getSlaConfig();
    return withActiveIncidentTicket(ticket.id, (tx) => this.updateTracking(tx, ticket, cfg));
  }

  private async updateTracking(
    tx: Prisma.TransactionClient,
    ticket: SlaTicketInput,
    cfg: SlaConfig,
  ): Promise<SlaTicketStatus> {
    const now = Date.now();
    const priority = ticket.finalPriority || ticket.aiSuggestedPriority || PriorityLevel.MEDIUM;

    let dbTracking = await tx.slaTracking.findUnique({
      where: { ticketId: ticket.id },
    });

    if (!dbTracking) {
      const deadlines = this.calculateDeadlinesWithConfig(ticket.createdAt, priority, cfg);
      await tx.slaTracking.createMany({
        skipDuplicates: true,
        data: {
          ticketId: ticket.id,
          ticketCode: ticket.ticketCode,
          priority: String(priority),
          status: String(ticket.status),
          responseDeadline: new Date(deadlines.responseDeadline),
          assignmentDeadline: new Date(deadlines.assignmentDeadline),
          resolutionDeadline: new Date(deadlines.resolutionDeadline),
          slaStatus: 'ON_TRACK',
          isPaused: false,
          escalationTier: 0,
        },
      });
      dbTracking = await tx.slaTracking.findUniqueOrThrow({ where: { ticketId: ticket.id } });
    }

    // Nếu ticket đã hoàn thành hoặc đóng
    if (ticket.status === TicketStatus.COMPLETED || ticket.status === TicketStatus.CLOSED) {
      const isResBreached = resolutionTime(ticket) > new Date(dbTracking.resolutionDeadline).getTime();
      const finalStatus = isResBreached ? 'BREACHED' : 'ON_TRACK';
      if (dbTracking.slaStatus !== finalStatus || dbTracking.status !== ticket.status) {
        dbTracking = await tx.slaTracking.update({
          where: { ticketId: ticket.id },
          data: { slaStatus: finalStatus, status: String(ticket.status) },
        });
      }
      return this.formatSlaTracking(dbTracking, ticket);
    }

    if (dbTracking.isPaused) {
      if (dbTracking.status !== ticket.status) {
        dbTracking = await tx.slaTracking.update({
          where: { ticketId: ticket.id },
          data: { status: String(ticket.status) },
        });
      }
      return this.formatSlaTracking(dbTracking, ticket);
    }

    // Kiểm tra các mốc deadline
    const responseDeadlineMs = new Date(dbTracking.responseDeadline).getTime();
    const assignmentDeadlineMs = new Date(dbTracking.assignmentDeadline).getTime();
    const resolutionDeadlineMs = new Date(dbTracking.resolutionDeadline).getTime();

    const isRespBreached = ticket.status === TicketStatus.PENDING && now > responseDeadlineMs;
    const isAssignBreached = (ticket.status === TicketStatus.PENDING || ticket.status === TicketStatus.ASSIGNED) && now > assignmentDeadlineMs;
    const isResBreached = now > resolutionDeadlineMs;

    let targetDeadlineMs = resolutionDeadlineMs;
    if (ticket.status === TicketStatus.PENDING) {
      targetDeadlineMs = responseDeadlineMs;
    } else if (ticket.status === TicketStatus.ASSIGNED) {
      targetDeadlineMs = assignmentDeadlineMs;
    }

    const totalWindowMs = targetDeadlineMs - new Date(ticket.createdAt).getTime();
    const elapsedMs = now - new Date(ticket.createdAt).getTime();
    const ratio = totalWindowMs > 0 ? elapsedMs / totalWindowMs : 1.0;

    const hasAnyBreach = isRespBreached || isAssignBreached || isResBreached || ratio >= 1.0;

    let newSlaStatus: 'ON_TRACK' | 'AT_RISK' | 'BREACHED' = 'ON_TRACK';
    let newTier = 0;

    if (hasAnyBreach) {
      newSlaStatus = 'BREACHED';
      const hoursOverdue = (now - targetDeadlineMs) / (1000 * 60 * 60);
      if (hoursOverdue > cfg.autoEscalationHours) {
        newTier = 3; // Leo thang lên Ban Giám Đốc
      } else {
        newTier = 2; // Báo động BMB điều phối
      }
    } else if (ratio >= cfg.warningThresholdPercent / 100) {
      newSlaStatus = 'AT_RISK';
      newTier = 1; // Nhắc nhở KTV/BMB
    } else {
      newSlaStatus = 'ON_TRACK';
      newTier = 0;
    }

    if (dbTracking.slaStatus !== newSlaStatus || dbTracking.escalationTier !== newTier || dbTracking.status !== ticket.status) {
      dbTracking = await tx.slaTracking.update({
        where: { ticketId: ticket.id },
        data: {
          slaStatus: newSlaStatus,
          escalationTier: newTier,
          status: String(ticket.status),
        },
      });
    }

    return this.formatSlaTracking(dbTracking, ticket);
  }

  // Quét định kỳ kiểm tra các ticket đang xử lý (Hỗ trợ phân tán nhiều instance Node.js)
  public async runCheckCycle(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;

    try {
      const activeTickets = await prisma.incidentTicket.findMany({
        where: {
          deletedAt: null,
          status: { in: [TicketStatus.PENDING, TicketStatus.ASSIGNED, TicketStatus.IN_PROGRESS] },
        },
        select: {
          id: true,
          ticketCode: true,
          createdAt: true,
          status: true,
          finalPriority: true,
          aiSuggestedPriority: true,
          assignedTechId: true,
          assignedTech: { select: { fullName: true } },
        },
      });

      for (const t of activeTickets) {
        const sla = await this.evaluateTicketSla(t);
        if (!sla || sla.isPaused) continue;

        const isAtRiskAlert = sla.slaStatus === 'AT_RISK' && sla.escalationTier >= 1;
        const isBreachedAlert = sla.slaStatus === 'BREACHED' && sla.escalationTier >= 2;
        if (!isAtRiskAlert && !isBreachedAlert) continue;

        let deadline = sla.resolutionDeadline;
        if (t.status === TicketStatus.PENDING) deadline = sla.responseDeadline;
        if (t.status === TicketStatus.ASSIGNED) deadline = sla.assignmentDeadline;
        const tier = sla.escalationTier;
        const deadlineMs = Date.parse(deadline);
        const eventKey = isAtRiskAlert
          ? `sla:${t.id}:${t.status}:${deadlineMs}:AT_RISK:${tier}`
          : `sla:${t.id}:${t.status}:${deadlineMs}:${tier}`;
        const notification = { ticketId: t.id, type: NotificationType.STATUS_UPDATED, eventKey };

        const sent = await withActiveIncidentTicket(t.id, async (tx) => {
          const managers = await tx.user.findMany({
            where: { role: Role.BMB, isActive: true, notifications: { none: { eventKey } } },
            select: { id: true },
          });
          const seenUserIds = new Set<string>();
          const data: Array<{
            ticketId: string;
            type: NotificationType;
            eventKey: string;
            userId: string;
            title: string;
            message: string;
          }> = [];

          for (const { id } of managers) {
            if (seenUserIds.has(id)) continue;
            seenUserIds.add(id);
            data.push({
              ...notification,
              userId: id,
              title: isAtRiskAlert
                ? `⚠️ Cảnh báo sắp quá hạn SLA: Sự cố ${t.ticketCode}`
                : `🚨 Báo động SLA Tier ${tier}: Sự cố ${t.ticketCode} quá hạn`,
              message: isAtRiskAlert
                ? `Sự cố ${t.ticketCode} đã đạt ngưỡng cảnh báo SLA (AT_RISK - sắp quá hạn cam kết dịch vụ). Vui lòng theo dõi và đôn đốc xử lý kịp thời.`
                : `Sự cố ${t.ticketCode} đã vượt quá hạn cam kết dịch vụ SLA. Cấp độ leo thang: Cấp ${tier}.`,
            });
          }

          if (t.assignedTechId && !seenUserIds.has(t.assignedTechId)) {
            const assignedTech = await tx.user.findFirst({
              where: {
                id: t.assignedTechId,
                isActive: true,
                notifications: { none: { eventKey } },
              },
              select: { id: true },
            });
            if (assignedTech) {
              seenUserIds.add(assignedTech.id);
              data.push({
                ...notification,
                userId: assignedTech.id,
                title: isAtRiskAlert
                  ? `⚠️ Nhắc nhở sắp quá hạn SLA sự cố ${t.ticketCode}`
                  : `🚨 Cảnh báo quá hạn SLA sự cố ${t.ticketCode}`,
                message: isAtRiskAlert
                  ? `Sự cố ${t.ticketCode} được giao cho bạn sắp quá hạn cam kết SLA (AT_RISK). Vui lòng ưu tiên hoàn thành trước thời hạn.`
                  : `Công việc được giao cho bạn đã quá hạn cam kết SLA. Đang kích hoạt leo thang cấp ${tier}.`,
              });
            }
          }
          if (data.length === 0) return 0;

          const { count } = await tx.notification.createMany({ data, skipDuplicates: true });
          if (count > 0) {
            await tx.slaTracking.update({
              where: { ticketId: t.id },
              data: { lastAlertSentAt: new Date() },
            });
          }
          return count;
        });
        if (sent) {
          if (isAtRiskAlert) {
            console.warn(`[SLA_AT_RISK_ALERT] Sự cố ${t.ticketCode} sắp quá hạn SLA (AT_RISK - Tier ${tier}). Đã gửi ${sent} thông báo cảnh báo. Phụ trách: ${t.assignedTech?.fullName || 'Chưa phân công'}`);
          } else {
            console.warn(`[SLA_BREACH_ALERT] Sự cố ${t.ticketCode} đã QUÁ HẠN SLA! Cấp độ leo thang: Tier ${tier}. Phụ trách: ${t.assignedTech?.fullName || 'Chưa phân công'}`);
          }
        }
      }
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        console.warn('[SLA_CYCLE_ERROR]', { code: error.code, meta: error.meta });
      } else {
        console.warn('[SLA_CYCLE_ERROR]', error instanceof Error ? error.message.slice(0, 80) : error);
      }
    } finally {
      this.isRunning = false;
    }
  }

  // Khởi động Worker nền an toàn
  public start(intervalMs: number = 60000): void {
    if (this.intervalId) return;
    this.intervalId = setInterval(() => {
      this.runCheckCycle().catch(() => {});
    }, intervalMs);
    console.log(`⏱️ SLA Escalation Worker đã khởi động (chu kỳ ${Math.round(intervalMs / 1000)}s)`);
  }

  public stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }
}

export const slaWorker = new SlaWorkerService();
