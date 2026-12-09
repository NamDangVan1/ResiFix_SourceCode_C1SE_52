import { Role } from '@prisma/client';
import { prisma } from '../config/database';

export interface ParsedOfficialShiftBounds {
  startH: number;
  startM: number;
  endH: number;
  endM: number;
  startLabel: string;
  endLabel: string;
  isOvernight: boolean;
}

export interface OfficialShiftInterval {
  shiftDate: string;
  shiftName: string;
  startLabel: string;
  endLabel: string;
  isOvernight: boolean;
  shiftStart: Date;
  shiftEnd: Date;
}

export interface TechnicianBasicInfo {
  id: string;
  isActive: boolean;
  isOnDuty: boolean;
  shiftName?: string | null;
}

export interface TechnicianDispatchEligibilityResult {
  isEligibleForAssignment: boolean;
  isShiftActive: boolean;
  isCheckedIn: boolean;
  isCheckedOut: boolean;
  isOnLeave: boolean;
  activeShiftName: string | null;
  activeShiftDate: string | null;
  activeAttendance: any | null;
}

export function formatVietnamDate(date: Date): string {
  return date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
}

export function shiftVietnamDateString(dateStr: string, offsetDays: number): string {
  const d = new Date(`${dateStr}T12:00:00+07:00`);
  d.setDate(d.getDate() + offsetDays);
  return formatVietnamDate(d);
}

export function parseOfficialShiftBounds(shiftName?: string | null): ParsedOfficialShiftBounds | null {
  if (!shiftName || typeof shiftName !== 'string') return null;
  const match = shiftName.match(/(\d{1,2}):(\d{2})\s*[-–—]\s*(\d{1,2}):(\d{2})/);
  if (!match) return null;

  const startH = parseInt(match[1], 10);
  const startM = parseInt(match[2], 10);
  const endH = parseInt(match[3], 10);
  const endM = parseInt(match[4], 10);

  if (
    isNaN(startH) ||
    isNaN(startM) ||
    isNaN(endH) ||
    isNaN(endM) ||
    startH < 0 ||
    startH > 23 ||
    startM < 0 ||
    startM > 59 ||
    endH < 0 ||
    endH > 23 ||
    endM < 0 ||
    endM > 59
  ) {
    return null;
  }

  if (startH === endH && startM === endM) {
    return null;
  }

  const startLabel = `${String(startH).padStart(2, '0')}:${String(startM).padStart(2, '0')}`;
  const endLabel = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
  const isOvernight = endH * 60 + endM <= startH * 60 + startM;

  return { startH, startM, endH, endM, startLabel, endLabel, isOvernight };
}

export function buildOfficialShiftInterval(
  shiftDate: string,
  shiftName?: string | null
): OfficialShiftInterval | null {
  if (!shiftDate || !/^\d{4}-\d{2}-\d{2}$/.test(shiftDate)) return null;
  const bounds = parseOfficialShiftBounds(shiftName);
  if (!bounds) return null;

  const shiftStart = new Date(`${shiftDate}T${bounds.startLabel}:00+07:00`);
  const endDateStr = bounds.isOvernight ? shiftVietnamDateString(shiftDate, 1) : shiftDate;
  const shiftEnd = new Date(`${endDateStr}T${bounds.endLabel}:00+07:00`);

  if (isNaN(shiftStart.getTime()) || isNaN(shiftEnd.getTime())) {
    return null;
  }

  return {
    shiftDate,
    shiftName: String(shiftName).trim(),
    startLabel: bounds.startLabel,
    endLabel: bounds.endLabel,
    isOvernight: bounds.isOvernight,
    shiftStart,
    shiftEnd,
  };
}

/**
 * Kiểm tra thời điểm refDate có nằm trong giờ ca chính thức [shiftStart, shiftEnd) hay không.
 * Quyền nhận sự cố bắt đầu đúng giờ vào ca chính thức và kết thúc đúng giờ hết ca.
 */
export function isWithinOfficialShiftInterval(
  shiftDate: string,
  shiftName?: string | null,
  refDate: Date = new Date()
): boolean {
  const interval = buildOfficialShiftInterval(shiftDate, shiftName);
  if (!interval) return false;
  const nowMs = refDate.getTime();
  return nowMs >= interval.shiftStart.getTime() && nowMs < interval.shiftEnd.getTime();
}

/**
 * Kiểm tra nhanh theo giờ trong ngày Asia/Ho_Chi_Minh với nửa khoảng [start, end)
 * (dùng cho tương thích ngược khi không có shiftDate gắn với phiên chấm công).
 */
export function isCurrentlyInShiftTime(shiftName?: string | null, refDate: Date = new Date()): boolean {
  const bounds = parseOfficialShiftBounds(shiftName);
  if (!bounds) return false;

  const startMinutes = bounds.startH * 60 + bounds.startM;
  const endMinutes = bounds.endH * 60 + bounds.endM;

  const vnTimeStr = refDate.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
  const [currH, currM] = vnTimeStr.split(':').map(Number);
  const currentMinutes = currH * 60 + currM;

  if (!bounds.isOvernight) {
    return currentMinutes >= startMinutes && currentMinutes < endMinutes;
  }
  return currentMinutes >= startMinutes || currentMinutes < endMinutes;
}

function isLeaveCoveringDate(leave: { date: string; endDate?: string | null }, targetDate: string): boolean {
  if (!leave?.date || !targetDate) return false;
  const effectiveEnd = leave.endDate || leave.date;
  return leave.date <= targetDate && targetDate <= effectiveEnd;
}

function resolveSwappedShiftForLegacySession(
  techId: string,
  baseShiftName: string | null | undefined,
  shiftDate: string,
  approvedSwaps: Array<{
    techId: string;
    targetTechId?: string | null;
    date: string;
    shiftName?: string | null;
    tech?: { shiftName?: string | null } | null;
  }>
): string | null {
  const swap = approvedSwaps.find(
    (s) => s.date === shiftDate && (s.techId === techId || s.targetTechId === techId)
  );
  if (swap) {
    if (swap.techId === techId) {
      return swap.shiftName || baseShiftName || null;
    }
    return swap.tech?.shiftName || swap.shiftName || baseShiftName || null;
  }
  return baseShiftName || null;
}

/**
 * Đánh giá điều kiện nhận sự cố cho nhiều KTV theo cùng quy tắc thống nhất:
 * - Tài khoản đang hoạt động (isActive = true)
 * - Đã bật trực (isOnDuty = true)
 * - Có phiên chấm công đang mở (checkOut = null, không giới hạn date = hôm nay)
 * - Thời điểm hiện tại nằm trong giờ ca chính thức [shiftStart, shiftEnd) của phiên đó
 *   (dùng AttendanceLog.date & shiftScheduled; bản ghi cũ thiếu shiftScheduled thì tra lịch có hiệu lực gồm ca đổi APPROVED)
 * - Không có lịch nghỉ phép APPROVED áp dụng cho ngày ca (AttendanceLog.date)
 */
export async function evaluateTechniciansDispatchEligibility(
  technicians: TechnicianBasicInfo[],
  refDate: Date = new Date(),
  db: any = prisma
): Promise<Map<string, TechnicianDispatchEligibilityResult>> {
  const resultMap = new Map<string, TechnicianDispatchEligibilityResult>();
  if (technicians.length === 0) return resultMap;

  const techIds = technicians.map((t) => t.id);
  const todayVn = formatVietnamDate(refDate);

  // 1. Lấy tất cả phiên đang mở (checkOut = null) không phụ thuộc ngày, và các phiên trong ngày hôm nay để biết isCheckedOut
  const [openLogs, todayLogs] = await Promise.all([
    db.attendanceLog.findMany({
      where: { technicianId: { in: techIds }, checkOut: null },
      orderBy: { checkIn: 'desc' },
    }),
    db.attendanceLog.findMany({
      where: { technicianId: { in: techIds }, date: todayVn },
      select: { id: true, technicianId: true, checkOut: true },
    }),
  ]);

  const activeLogByTech = new Map<string, any>();
  for (const log of openLogs || []) {
    if (!activeLogByTech.has(log.technicianId)) {
      activeLogByTech.set(log.technicianId, log);
    }
  }

  const closedTodayTechIds = new Set<string>();
  for (const log of todayLogs || []) {
    if (log.checkOut) {
      closedTodayTechIds.add(log.technicianId);
    }
  }

  // 2. Xác định các ngày cần kiểm tra nghỉ phép (todayVn + ngày ca của mọi phiên đang mở)
  // và các phiên cũ thiếu shiftScheduled hợp lệ để tra ca đổi APPROVED
  const relevantDates = new Set<string>([todayVn]);
  const legacySwapDates = new Set<string>();
  const legacySwapTechIds = new Set<string>();

  for (const tech of technicians) {
    const activeAtt = activeLogByTech.get(tech.id);
    if (activeAtt) {
      const shiftDate =
        typeof activeAtt.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(activeAtt.date)
          ? activeAtt.date
          : formatVietnamDate(new Date(activeAtt.checkIn));
      relevantDates.add(shiftDate);

      if (!parseOfficialShiftBounds(activeAtt.shiftScheduled)) {
        legacySwapDates.add(shiftDate);
        legacySwapTechIds.add(tech.id);
      }
    }
  }

  const dateArray = Array.from(relevantDates).sort();
  const minDate = dateArray[0];
  const maxDate = dateArray[dateArray.length - 1];

  const [approvedLeaves, approvedSwaps] = await Promise.all([
    db.shiftScheduleRequest.findMany({
      where: {
        techId: { in: techIds },
        type: 'LEAVE',
        status: 'APPROVED',
        date: { lte: maxDate },
        OR: [{ endDate: null, date: { gte: minDate } }, { endDate: { gte: minDate } }],
      },
      select: { techId: true, date: true, endDate: true },
    }),
    legacySwapTechIds.size > 0
      ? db.shiftScheduleRequest.findMany({
          where: {
            type: 'SHIFT_SWAP',
            status: 'APPROVED',
            date: { in: Array.from(legacySwapDates) },
            OR: [
              { techId: { in: Array.from(legacySwapTechIds) } },
              { targetTechId: { in: Array.from(legacySwapTechIds) } },
            ],
          },
          include: {
            tech: { select: { shiftName: true } },
          },
          orderBy: [{ reviewedAt: 'desc' }, { createdAt: 'desc' }],
        })
      : Promise.resolve([]),
  ]);

  const leavesByTech = new Map<string, Array<{ date: string; endDate?: string | null }>>();
  for (const leave of approvedLeaves || []) {
    const list = leavesByTech.get(leave.techId) || [];
    list.push(leave);
    leavesByTech.set(leave.techId, list);
  }

  for (const tech of technicians) {
    const activeAtt = activeLogByTech.get(tech.id) || null;
    const isCheckedIn = Boolean(activeAtt);
    const isCheckedOut = !isCheckedIn && closedTodayTechIds.has(tech.id);
    const techLeaves = leavesByTech.get(tech.id) || [];

    if (!activeAtt) {
      const onLeaveToday = techLeaves.some((l) => isLeaveCoveringDate(l, todayVn));
      const inBaseShift = isCurrentlyInShiftTime(tech.shiftName, refDate);
      resultMap.set(tech.id, {
        isEligibleForAssignment: false,
        isShiftActive: inBaseShift,
        isCheckedIn: false,
        isCheckedOut,
        isOnLeave: onLeaveToday,
        activeShiftName: tech.shiftName || null,
        activeShiftDate: null,
        activeAttendance: null,
      });
      continue;
    }

    const shiftDate =
      typeof activeAtt.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(activeAtt.date)
        ? activeAtt.date
        : formatVietnamDate(new Date(activeAtt.checkIn));

    const effectiveShiftName = parseOfficialShiftBounds(activeAtt.shiftScheduled)
      ? String(activeAtt.shiftScheduled).trim()
      : resolveSwappedShiftForLegacySession(tech.id, tech.shiftName, shiftDate, approvedSwaps || []);

    const isShiftActive = isWithinOfficialShiftInterval(shiftDate, effectiveShiftName, refDate);
    const onLeaveForShiftDate = techLeaves.some((l) => isLeaveCoveringDate(l, shiftDate));
    const isEligible = Boolean(
      tech.isActive && tech.isOnDuty && isCheckedIn && isShiftActive && !onLeaveForShiftDate
    );

    resultMap.set(tech.id, {
      isEligibleForAssignment: isEligible,
      isShiftActive,
      isCheckedIn: true,
      isCheckedOut: false,
      isOnLeave: onLeaveForShiftDate,
      activeShiftName: effectiveShiftName,
      activeShiftDate: shiftDate,
      activeAttendance: activeAtt,
    });
  }

  return resultMap;
}

/**
 * Kiểm tra điều kiện nhận sự cố cho 1 KTV cụ thể (dùng được cả ngoài và trong Prisma $transaction).
 */
export async function evaluateSingleTechnicianDispatchEligibility(
  techId: string,
  refDate: Date = new Date(),
  db: any = prisma
): Promise<{
  tech: { id: string; fullName: string; specialtyLabel: string | null; isOnDuty: boolean; shiftName: string | null } | null;
  eligibility: TechnicianDispatchEligibilityResult | null;
}> {
  const tech = await db.user.findFirst({
    where: { id: techId, role: Role.TECHNICIAN, isActive: true },
    select: {
      id: true,
      fullName: true,
      specialtyLabel: true,
      isActive: true,
      isOnDuty: true,
      shiftName: true,
    },
  });

  if (!tech) {
    return { tech: null, eligibility: null };
  }

  const map = await evaluateTechniciansDispatchEligibility([tech], refDate, db);
  const eligibility = map.get(tech.id) || null;
  return { tech, eligibility };
}
