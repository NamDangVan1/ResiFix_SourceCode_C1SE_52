import { Router, Response } from 'express';
import { Prisma, Role, NotificationType } from '@prisma/client';
import { authenticateJWT, authorizeRoles, AuthRequest } from '../middlewares/auth.middleware';
import { prisma } from '../db';
import { withActiveIncidentTicket } from '../services/incident_ticket_state';
import { DEFAULT_BUILDING_LOCATION } from '../config/building.config';
import {
  AttendanceRecord,
  AttendancePunctualityStatus,
  OvertimeRequest,
  ReconcileRequest,
  calculateDistanceMeters,
  evaluateCheckInPunctuality,
  calculateWorkHoursBreakdown,
  AttendanceGpsSnapshot,
  AttendanceAuditLog,
  AttendanceVerificationStatus,
  createAttendanceNonce,
  consumeAttendanceNonce,
  calculateOvertimePay,
  calculateShiftSalaryVietnam,
  getDayType,
} from '../data/resifix_store';

const IMAGE_DATA_URI = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i;
const SAFE_URL = /^https:\/\/[^\s$.?#].[^\s]*$/i;

const validateAttendancePhoto = (photoUrl?: string | null): { valid: boolean; message?: string; detectedMime?: string; sizeBytes?: number } => {
  if (!photoUrl || typeof photoUrl !== 'string' || !photoUrl.trim()) {
    return { valid: false, message: 'Thiếu dữ liệu ảnh chụp hiện trường.' };
  }
  const clean = photoUrl.trim();
  if (clean.startsWith('data:image/')) {
    if (!IMAGE_DATA_URI.test(clean)) {
      return { valid: false, message: 'Định dạng ảnh không hợp lệ. Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP.' };
    }
    if (clean.length > 7_000_000) {
      return { valid: false, message: 'Dung lượng ảnh vượt quá giới hạn tối đa cho phép (5MB).' };
    }
    const match = clean.match(/^data:(image\/(?:jpeg|png|webp));base64,/i);
    const mime = match ? match[1] : 'image/jpeg';
    const estimatedBytes = Math.round((clean.length - (clean.indexOf(',') + 1)) * 3 / 4);
    return { valid: true, detectedMime: mime, sizeBytes: estimatedBytes };
  }
  if (SAFE_URL.test(clean)) {
    return { valid: true, detectedMime: 'image/jpeg', sizeBytes: 0 };
  }
  return { valid: false, message: 'Đường dẫn ảnh không an toàn. Yêu cầu giao thức HTTPS hoặc data URI hợp lệ.' };
};

const getParamAsString = (param: string | string[] | undefined): string => {
  if (Array.isArray(param)) return param[0] || '';
  return String(param || '');
};

const timeToMinutes = (t: string): number => {
  if (!t || typeof t !== 'string') return -1;
  const parts = t.trim().split(':').map(Number);
  if (parts.length !== 2 || isNaN(parts[0]) || isNaN(parts[1])) return -1;
  const [h, m] = parts;
  if (h < 0 || h > 23 || m < 0 || m > 59) return -1;
  return h * 60 + m;
};

// ============================================================================
// CÁC HÀM TIỆN ÍCH LƯU TRỮ VÀ GIẢI MÃ DỮ LIỆU ATTENDANCE VÀ OVERTIME QUA PRISMA
// ============================================================================

export function unpackAttendanceLog(log: any): AttendanceRecord {
  let meta: any = {};
  if (log.anomalyNotes && typeof log.anomalyNotes === 'string') {
    const trimmed = log.anomalyNotes.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        meta = JSON.parse(trimmed);
      } catch {
        meta = { rawAnomaly: log.anomalyNotes };
      }
    } else {
      meta = { rawAnomaly: log.anomalyNotes };
    }
  }

  const workH = log.workHours !== null && log.workHours !== undefined ? Number(log.workHours) : null;
  const regularH = meta.regularHours !== undefined ? meta.regularHours : workH;
  const nightH = meta.nightHours !== undefined ? meta.nightHours : 0;
  const billableH = meta.billableHours !== undefined ? meta.billableHours : workH;
  const disputedH = meta.disputedHours !== undefined ? meta.disputedHours : (meta.verificationStatus === 'REJECTED' ? (workH || 0) : 0);

  return {
    id: log.id,
    techId: log.technicianId,
    techName: log.technicianName,
    techPhone: meta.techPhone || null,
    buildingBlock: meta.buildingBlock || 'Tòa S1',
    date: log.date,
    sessionIndex: log.sessionIndex,
    shiftScheduled: log.shiftScheduled,
    shiftStartTime: meta.shiftStartTime || (log.shiftScheduled ? log.shiftScheduled.split('-')[0]?.trim() : '07:00'),
    shiftEndTime: meta.shiftEndTime || (log.shiftScheduled ? log.shiftScheduled.split('-')[1]?.trim() : '15:00'),
    checkIn: log.checkIn instanceof Date ? log.checkIn.toISOString() : String(log.checkIn),
    checkInPhotoUrl: meta.checkInPhotoUrl || null,
    checkInGps: meta.checkInGps || null,
    checkInNotes: meta.checkInNotes || null,
    checkOut: log.checkOut ? (log.checkOut instanceof Date ? log.checkOut.toISOString() : String(log.checkOut)) : null,
    checkOutPhotoUrl: meta.checkOutPhotoUrl || null,
    checkOutGps: meta.checkOutGps || null,
    checkOutNotes: meta.checkOutNotes || null,
    workMinutes: log.workMinutes,
    workHours: workH,
    billableHours: billableH,
    regularHours: regularH,
    nightHours: nightH,
    disputedHours: disputedH,
    punctualityStatus: meta.punctualityStatus || 'ON_TIME',
    lateMinutes: meta.lateMinutes || 0,
    earlyMinutes: meta.earlyMinutes || 0,
    verificationStatus: meta.verificationStatus || 'VERIFIED',
    anomalyNotes: meta.rawAnomaly || meta.anomalyText || (typeof meta.anomalyNotes === 'string' ? meta.anomalyNotes : null),
    explanationText: meta.explanationText || null,
    photoMetadata: meta.photoMetadata || null,
    reviewNote: meta.reviewNote || null,
    reviewedBy: meta.reviewedBy || null,
    reviewedAt: meta.reviewedAt || null,
    auditLogs: meta.auditLogs || [],
  };
}

function packAttendanceMetadata(record: any, baseAnomalyText?: string | null): string {
  const payload = {
    techPhone: record.techPhone || null,
    buildingBlock: record.buildingBlock || 'Tòa S1',
    shiftStartTime: record.shiftStartTime,
    shiftEndTime: record.shiftEndTime,
    checkInPhotoUrl: record.checkInPhotoUrl || null,
    checkInGps: record.checkInGps || null,
    checkInNotes: record.checkInNotes || null,
    checkOutPhotoUrl: record.checkOutPhotoUrl || null,
    checkOutGps: record.checkOutGps || null,
    checkOutNotes: record.checkOutNotes || null,
    photoMetadata: record.photoMetadata || null,
    regularHours: record.regularHours,
    nightHours: record.nightHours,
    billableHours: record.billableHours,
    disputedHours: record.disputedHours,
    punctualityStatus: record.punctualityStatus,
    lateMinutes: record.lateMinutes,
    earlyMinutes: record.earlyMinutes,
    verificationStatus: record.verificationStatus,
    rawAnomaly: baseAnomalyText || record.anomalyNotes || null,
    explanationText: record.explanationText || null,
    reviewNote: record.reviewNote || null,
    reviewedBy: record.reviewedBy || null,
    reviewedAt: record.reviewedAt || null,
    auditLogs: record.auditLogs || [],
  };
  return JSON.stringify(payload);
}

function formatOvertime(o: any): OvertimeRequest {
  const reqH = o.requestedHours !== undefined && o.requestedHours !== null
    ? Number(o.requestedHours)
    : (o.hours !== undefined ? Number(o.hours) : 0);
  const appH = o.approvedHours !== undefined && o.approvedHours !== null ? Number(o.approvedHours) : reqH;

  return {
    id: o.id,
    techId: o.technicianId || o.techId,
    techName: o.technician?.fullName || o.technicianName || o.techName || 'KTV',
    date: o.date,
    fromTime: o.fromTime,
    toTime: o.toTime,
    durationMinutes: o.durationMinutes,
    hours: reqH,
    reason: o.reason,
    ticketId: o.ticketId || null,
    status: o.status,
    approvedHours: appH,
    reviewNote: o.reviewNote || null,
    reviewedBy: o.reviewedByName || (o.reviewedBy ? o.reviewedBy.fullName : null),
    reviewedAt: o.reviewedAt ? new Date(o.reviewedAt).toISOString() : null,
    createdAt: o.createdAt ? new Date(o.createdAt).toISOString() : new Date().toISOString(),
  };
}

async function getPayrollConfig() {
  try {
    const setting = await prisma.systemSetting.findUnique({ where: { key: 'payroll_config' } });
    if (setting?.value && typeof setting.value === 'object') {
      return setting.value as any;
    }
  } catch (err) {
    console.warn('[PAYROLL_CONFIG_READ_WARN]', err);
  }
  return {
    baseSalaryDefault: 8000000,
    hourlyRateDefault: 50000,
    standardMonthlyHours: 160,
    otMultiplierNormal: 1.5,
    otMultiplierWeekend: 2.0,
    otMultiplierHoliday: 3.0,
    standardAllowance: 730000,
    buildingLocation: {
      buildingName: DEFAULT_BUILDING_LOCATION.buildingName,
      buildingAddress: DEFAULT_BUILDING_LOCATION.buildingAddress,
      latitude: DEFAULT_BUILDING_LOCATION.latitude,
      longitude: DEFAULT_BUILDING_LOCATION.longitude,
      allowedRadiusMeters: DEFAULT_BUILDING_LOCATION.allowedRadiusMeters,
      isConfirmed: true,
    },
  };
}

async function isTechOnApprovedLeaveDb(techId: string, date: string): Promise<boolean> {
  try {
    const leave = await prisma.shiftScheduleRequest.findFirst({
      where: {
        techId,
        type: 'LEAVE',
        status: 'APPROVED',
        date: { lte: date },
        OR: [
          { endDate: null, date },
          { endDate: { gte: date } },
        ],
      },
    });
    return Boolean(leave);
  } catch {
    return false;
  }
}

async function getReconcileRequests(): Promise<ReconcileRequest[]> {
  try {
    const setting = await prisma.systemSetting.findUnique({ where: { key: 'payroll_reconcile_requests' } });
    if (setting?.value && Array.isArray(setting.value)) {
      return setting.value as any;
    }
  } catch {}
  return [];
}

async function saveReconcileRequests(reqs: ReconcileRequest[]): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: 'payroll_reconcile_requests' },
    create: { key: 'payroll_reconcile_requests', value: reqs as any },
    update: { value: reqs as any },
  });
}

export interface PayrollBonusHistoryItem {
  bonusAmount: number;
  note: string;
  updatedById: string;
  updatedByName: string;
  updatedAt: string;
}

export interface PayrollBonusRecord {
  techId: string;
  month: string;
  bonusAmount: number;
  note: string;
  updatedById: string;
  updatedByName: string;
  updatedAt: string;
  history: PayrollBonusHistoryItem[];
}

export const PAYROLL_BONUSES_SETTING_KEY = 'payroll_bonuses';
export const PAYROLL_ADJUSTMENTS_SETTING_KEY = 'payroll_adjustments';
export const FIXED_MONTHLY_BASE_SALARY = 5000000; // 5.000.000 VNĐ / tháng
export const FIXED_STANDARD_MONTHLY_HOURS = 180; // 180 giờ tiêu chuẩn / tháng
export const FIXED_HOURLY_RATE = FIXED_MONTHLY_BASE_SALARY / FIXED_STANDARD_MONTHLY_HOURS; // ~27.777,78 VNĐ/giờ
export const FIXED_OT_MULTIPLIER = 1.5; // Hệ số tăng ca 150% quy định cho đồ án ResiFix
export const FIXED_OT_HOURLY_RATE = FIXED_HOURLY_RATE * FIXED_OT_MULTIPLIER; // ~41.666,67 VNĐ/giờ
export const ON_SITE_RESPONSE_THRESHOLD_MINUTES = 15; // Ngưỡng đến hiện trường 15 phút

export interface PayrollAdjustmentItem {
  id: string;
  month: string;
  techId: string;
  techName: string;
  adjustmentType: 'REGULAR_HOURS' | 'OVERTIME_HOURS' | 'BONUS' | 'CORRECTION';
  adjustmentTypeLabel: string;
  deltaValue: number;
  deltaAmount: number;
  reason: string;
  adjustedById: string;
  adjustedByName: string;
  adjustedAt: string;
}

export function getMonthLockDeadline(monthStr: string): Date {
  const [yearStr, monthNumStr] = monthStr.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthNumStr, 10);
  let nextYear = year;
  let nextMonth = month + 1;
  if (nextMonth > 12) {
    nextMonth = 1;
    nextYear += 1;
  }
  const nextMonthIso = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01T00:00:00+07:00`;
  return new Date(nextMonthIso);
}

export function isMonthEligibleForLock(monthStr: string, now: Date = new Date()): boolean {
  const deadline = getMonthLockDeadline(monthStr);
  return now.getTime() >= deadline.getTime();
}

export interface SerializedMonthlyPayrollLock {
  id: string;
  month: string;
  totalPayout: string;
  lockedById: string | null;
  lockedByName: string;
  lockedAt: string;
  auditNote: string | null;
}

export function serializePayrollLockRecord(lock: any | null | undefined): SerializedMonthlyPayrollLock | null {
  if (!lock) return null;
  return {
    id: lock.id,
    month: lock.month,
    totalPayout:
      typeof lock.totalPayout === 'bigint'
        ? lock.totalPayout.toString()
        : String(lock.totalPayout ?? 0),
    lockedById: lock.lockedById ?? null,
    lockedByName: lock.lockedByName,
    lockedAt: lock.lockedAt instanceof Date ? lock.lockedAt.toISOString() : String(lock.lockedAt),
    auditNote: lock.auditNote ?? null,
  };
}

export async function computeMonthlyPayrollSummaryData(targetMonth: string) {
  const technicians = await prisma.user.findMany({
    where: { role: Role.TECHNICIAN, isActive: true },
    select: { id: true, fullName: true, phone: true, specialtyLabel: true, shiftName: true, buildingBlock: true },
  });

  const dbAllMonthLogs = await prisma.attendanceLog.findMany({
    where: { date: { startsWith: targetMonth } },
    orderBy: { checkIn: 'desc' },
  });
  const allMonthLogs = dbAllMonthLogs.map(unpackAttendanceLog);

  const dbAllMonthOts = await prisma.overtimeRequest.findMany({
    where: { status: 'APPROVED', date: { startsWith: targetMonth } },
  });
  const allMonthOts = dbAllMonthOts.map(formatOvertime);

  const bonusesMap = await getPayrollBonusesMap();
  const adjustmentsMap = await getPayrollAdjustmentsMap();

  const payrollList = await Promise.all(
    technicians.map(async (tech) => {
      const monthLogs = allMonthLogs.filter((a) => a.techId === tech.id);
      const approvedOts = allMonthOts.filter((o) => o.techId === tech.id);

      const bonusRecord = bonusesMap[`${targetMonth}__${tech.id}`] || null;
      const techAdjustments = adjustmentsMap[`${targetMonth}__${tech.id}`] || [];

      const perfAndPay = await computeTechnicianMonthlyPerformance(
        tech.id,
        targetMonth,
        monthLogs,
        bonusRecord,
        approvedOts,
        techAdjustments
      );

      return {
        techId: tech.id,
        fullName: tech.fullName,
        phone: tech.phone,
        specialtyLabel: tech.specialtyLabel || 'Đa năng',
        shiftName: tech.shiftName || '07:00 - 15:00',
        buildingBlock: tech.buildingBlock || 'Tòa S1',
        baseSalary: perfAndPay.baseSalaryFixed,
        standardMonthlyHours: perfAndPay.standardMonthlyHoursFixed,
        hourlyRate: perfAndPay.hourlyRateFixed,
        otHourlyRate: perfAndPay.otHourlyRateFixed,
        otMultiplier: perfAndPay.otMultiplierFixed,
        validWorkHours: perfAndPay.validWorkHours,
        regularHours: perfAndPay.validRegularHours,
        regularPay: perfAndPay.regularSalary,
        hourlySalary: perfAndPay.regularSalary,
        otHours: perfAndPay.validOtHours,
        otPay: perfAndPay.otSalary,
        validOtHours: perfAndPay.validOtHours,
        bmbBonus: perfAndPay.bmbBonus,
        bmbBonusNote: perfAndPay.bmbBonusNote,
        bmbBonusUpdatedBy: perfAndPay.bmbBonusUpdatedBy,
        bmbBonusUpdatedAt: perfAndPay.bmbBonusUpdatedAt,
        bmbBonusHistory: perfAndPay.bmbBonusHistory,
        adjustments: techAdjustments,
        netAdjustmentAmount: perfAndPay.netAdjustmentAmount,
        nightHours: 0,
        nightPay: 0,
        allowance: 0,
        disputedHours: perfAndPay.disputedHours,
        disputedPayEstimated: perfAndPay.disputedPayEstimated,
        deductions: 0,
        totalSalary: perfAndPay.totalSalary,
        totalShiftsCount: monthLogs.length,
        verifiedShiftsCount: perfAndPay.performance.workHoursGroup.verifiedShiftsCount,
        disputedShiftsCount: perfAndPay.performance.workHoursGroup.disputedShiftsCount,
        unclosedShiftsCount: perfAndPay.unclosedShiftsCount,
        performance: perfAndPay.performance,
        attendanceLogs: monthLogs.map((l) => ({
          id: l.id,
          date: l.date,
          shiftScheduled: l.shiftScheduled,
          checkIn: l.checkIn,
          checkOut: l.checkOut,
          workHours: l.workHours,
          billableHours: l.billableHours,
          punctualityStatus: l.punctualityStatus,
          lateMinutes: l.lateMinutes,
          earlyMinutes: l.earlyMinutes,
          verificationStatus: l.verificationStatus,
        })),
        formulaDetail: perfAndPay.formulaDetail,
      };
    })
  );

  const totalRegularPayout = payrollList.reduce((sum, p) => sum + p.regularPay, 0);
  const totalOtPayout = payrollList.reduce((sum, p) => sum + p.otPay, 0);
  const totalBonusPayout = payrollList.reduce((sum, p) => sum + p.bmbBonus, 0);
  const totalAdjustmentPayout = payrollList.reduce((sum, p) => sum + p.netAdjustmentAmount, 0);
  const totalPayoutBigInt = payrollList.reduce((sum, p) => sum + BigInt(Math.round(p.totalSalary)), BigInt(0));
  const totalPayout = payrollList.reduce((sum, p) => sum + p.totalSalary, 0);

  return {
    payrollList,
    totalRegularPayout,
    totalOtPayout,
    totalBonusPayout,
    totalAdjustmentPayout,
    totalPayout,
    totalPayoutBigInt,
  };
}

export async function checkAndEnsureMonthLockStatus(
  targetMonth: string,
  precomputedTotalPayoutBigInt?: bigint
): Promise<{ isLocked: boolean; lockRecord: SerializedMonthlyPayrollLock | null; lockDeadlineIso: string }> {
  const deadline = getMonthLockDeadline(targetMonth);
  const lockDeadlineIso = deadline.toISOString();
  let lock = await prisma.monthlyPayrollLock.findUnique({ where: { month: targetMonth } });
  if (lock) {
    return { isLocked: true, lockRecord: serializePayrollLockRecord(lock), lockDeadlineIso };
  }

  // Tự động khóa sổ nếu kỳ lương đã kết thúc (now >= 00:00:00 ngày đầu tháng kế tiếp theo Asia/Ho_Chi_Minh)
  const now = new Date();
  if (now.getTime() >= deadline.getTime()) {
    try {
      const computedTotalPayoutBigInt =
        precomputedTotalPayoutBigInt !== undefined
          ? precomputedTotalPayoutBigInt
          : (await computeMonthlyPayrollSummaryData(targetMonth)).totalPayoutBigInt;

      lock = await prisma.monthlyPayrollLock.upsert({
        where: { month: targetMonth },
        create: {
          month: targetMonth,
          totalPayout: computedTotalPayoutBigInt,
          lockedById: null,
          lockedByName: 'Hệ thống tự động (Scheduler)',
          lockedAt: deadline,
          auditNote: `Hệ thống tự động khóa sổ kỳ lương tháng ${targetMonth} theo quy chế (hết hạn lúc 00:00:00 ngày ${deadline.toLocaleDateString('vi-VN')}).`,
        },
        update: {},
      });
      console.log(`[PAYROLL_AUTO_LOCK] Đã tự động khóa sổ kỳ lương tháng ${targetMonth}`);
      return { isLocked: true, lockRecord: serializePayrollLockRecord(lock), lockDeadlineIso };
    } catch (err: any) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const racedLock = await prisma.monthlyPayrollLock.findUnique({ where: { month: targetMonth } });
        if (racedLock) {
          return { isLocked: true, lockRecord: serializePayrollLockRecord(racedLock), lockDeadlineIso };
        }
      }
      console.warn(`[PAYROLL_AUTO_LOCK_WARN]`, err);
    }
  }

  return { isLocked: false, lockRecord: null, lockDeadlineIso };
}

export async function getPayrollAdjustmentsMap(): Promise<Record<string, PayrollAdjustmentItem[]>> {
  try {
    const setting = await prisma.systemSetting.findUnique({ where: { key: PAYROLL_ADJUSTMENTS_SETTING_KEY } });
    if (setting?.value && typeof setting.value === 'object' && !Array.isArray(setting.value)) {
      return setting.value as unknown as Record<string, PayrollAdjustmentItem[]>;
    }
  } catch (err) {
    console.warn('[PAYROLL_ADJUSTMENTS_READ_WARN]', err);
  }
  return {};
}

export async function savePayrollAdjustment(item: PayrollAdjustmentItem): Promise<void> {
  const map = await getPayrollAdjustmentsMap();
  const key = `${item.month}__${item.techId}`;
  if (!Array.isArray(map[key])) map[key] = [];
  map[key].unshift(item);
  await prisma.systemSetting.upsert({
    where: { key: PAYROLL_ADJUSTMENTS_SETTING_KEY },
    create: { key: PAYROLL_ADJUSTMENTS_SETTING_KEY, value: map as any },
    update: { value: map as any },
  });
}

export async function getPayrollBonusesMap(): Promise<Record<string, PayrollBonusRecord>> {
  try {
    const setting = await prisma.systemSetting.findUnique({ where: { key: PAYROLL_BONUSES_SETTING_KEY } });
    if (setting?.value && typeof setting.value === 'object' && !Array.isArray(setting.value)) {
      return setting.value as unknown as Record<string, PayrollBonusRecord>;
    }
  } catch (err) {
    console.warn('[PAYROLL_BONUSES_READ_WARN]', err);
  }
  return {};
}

async function savePayrollBonusRecord(record: PayrollBonusRecord): Promise<void> {
  const map = await getPayrollBonusesMap();
  const key = `${record.month}__${record.techId}`;
  map[key] = record;
  await prisma.systemSetting.upsert({
    where: { key: PAYROLL_BONUSES_SETTING_KEY },
    create: { key: PAYROLL_BONUSES_SETTING_KEY, value: map as any },
    update: { value: map as any },
  });
}

function getVietnamMinutesOfDay(isoOrDate: string | Date): number {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (isNaN(d.getTime())) return -1;
  const timeStr = d.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
  return timeToMinutes(timeStr);
}

function parseShiftTimestamps(logDate: string, shiftStartStr: string, shiftEndStr: string) {
  const [sH = 7, sM = 0] = shiftStartStr.split(':').map(Number);
  const [eH = 15, eM = 0] = shiftEndStr.split(':').map(Number);
  const startIso = `${logDate}T${String(sH).padStart(2, '0')}:${String(sM).padStart(2, '0')}:00+07:00`;
  const scheduledStart = new Date(startIso);

  // Nếu giờ kết thúc <= giờ bắt đầu (hoặc ca qua đêm), ca kết thúc vào ngày hôm sau
  let scheduledEnd: Date;
  if (eH * 60 + eM <= sH * 60 + sM) {
    const nextDayObj = new Date(`${logDate}T12:00:00+07:00`);
    nextDayObj.setDate(nextDayObj.getDate() + 1);
    const nextDayStr = nextDayObj.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    scheduledEnd = new Date(`${nextDayStr}T${String(eH).padStart(2, '0')}:${String(eM).padStart(2, '0')}:00+07:00`);
  } else {
    scheduledEnd = new Date(`${logDate}T${String(eH).padStart(2, '0')}:${String(eM).padStart(2, '0')}:00+07:00`);
  }

  return { scheduledStart, scheduledEnd };
}

export const CHECK_IN_EARLY_WINDOW_MINUTES = 15;
const CHECK_IN_EARLY_WINDOW_MS = CHECK_IN_EARLY_WINDOW_MINUTES * 60 * 1000;

export interface ParsedShiftBounds {
  startH: number;
  startM: number;
  endH: number;
  endM: number;
  startLabel: string;
  endLabel: string;
  isOvernight: boolean;
}

export interface ResolvedShiftWindow {
  shiftDate: string;
  shiftName: string;
  startLabel: string;
  endLabel: string;
  isOvernight: boolean;
  isSwapped: boolean;
  shiftStart: Date;
  windowStart: Date;
  shiftEnd: Date;
  earliestCheckInDate: string;
  earliestCheckInTime: string;
}

export type CheckInWindowEvaluation =
  | { allowed: true; shift: ResolvedShiftWindow }
  | {
      allowed: false;
      code: 'SHIFT_NOT_CONFIGURED' | 'CHECK_IN_TOO_EARLY' | 'SHIFT_ALREADY_ENDED';
      message: string;
      shift?: ResolvedShiftWindow;
    };

function formatVietnamDate(date: Date): string {
  return date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
}

function formatVietnamHHmm(date: Date): string {
  return date.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
}

function shiftDateString(dateStr: string, offsetDays: number): string {
  const d = new Date(`${dateStr}T12:00:00+07:00`);
  d.setDate(d.getDate() + offsetDays);
  return formatVietnamDate(d);
}

export function parseValidShiftBounds(shiftName?: string | null): ParsedShiftBounds | null {
  if (!shiftName || typeof shiftName !== 'string') return null;
  const match = shiftName.match(/(\d{1,2}):(\d{2})\s*[-–—]\s*(\d{1,2}):(\d{2})/);
  if (!match) return null;

  const startH = parseInt(match[1], 10);
  const startM = parseInt(match[2], 10);
  const endH = parseInt(match[3], 10);
  const endM = parseInt(match[4], 10);

  if (
    isNaN(startH) || isNaN(startM) || isNaN(endH) || isNaN(endM) ||
    startH < 0 || startH > 23 || startM < 0 || startM > 59 ||
    endH < 0 || endH > 23 || endM < 0 || endM > 59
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

function buildShiftWindow(shiftDate: string, shiftName: string | null | undefined, isSwapped: boolean): ResolvedShiftWindow | null {
  const bounds = parseValidShiftBounds(shiftName);
  if (!bounds) return null;

  const { scheduledStart: shiftStart, scheduledEnd: shiftEnd } = parseShiftTimestamps(
    shiftDate,
    bounds.startLabel,
    bounds.endLabel
  );
  if (isNaN(shiftStart.getTime()) || isNaN(shiftEnd.getTime())) {
    return null;
  }

  const windowStart = new Date(shiftStart.getTime() - CHECK_IN_EARLY_WINDOW_MS);
  return {
    shiftDate,
    shiftName: String(shiftName).trim(),
    startLabel: bounds.startLabel,
    endLabel: bounds.endLabel,
    isOvernight: bounds.isOvernight,
    isSwapped,
    shiftStart,
    windowStart,
    shiftEnd,
    earliestCheckInDate: formatVietnamDate(windowStart),
    earliestCheckInTime: formatVietnamHHmm(windowStart),
  };
}

function formatEarliestCheckInLabel(shift: ResolvedShiftWindow): string {
  return shift.earliestCheckInDate !== shift.shiftDate
    ? `${shift.earliestCheckInTime} ngày ${shift.earliestCheckInDate}`
    : shift.earliestCheckInTime;
}

async function resolveTechCheckInWindow(
  techId: string,
  baseShiftName: string | null | undefined,
  now: Date
): Promise<CheckInWindowEvaluation> {
  const todayDate = formatVietnamDate(now);
  const yesterdayDate = shiftDateString(todayDate, -1);
  const tomorrowDate = shiftDateString(todayDate, 1);
  const candidateDates = [yesterdayDate, todayDate, tomorrowDate];

  const approvedSwaps = await prisma.shiftScheduleRequest.findMany({
    where: {
      type: 'SHIFT_SWAP',
      status: 'APPROVED',
      date: { in: candidateDates },
      OR: [{ techId }, { targetTechId: techId }],
    },
    include: {
      tech: { select: { shiftName: true } },
    },
    orderBy: [{ reviewedAt: 'desc' }, { createdAt: 'desc' }],
  });

  const resolveForDate = (dateStr: string): ResolvedShiftWindow | null => {
    const swap = approvedSwaps.find((s) => s.date === dateStr);
    if (swap) {
      const swappedShiftName =
        swap.techId === techId
          ? (swap.shiftName || baseShiftName || null)
          : (swap.tech?.shiftName || swap.shiftName || baseShiftName || null);
      return buildShiftWindow(dateStr, swappedShiftName, true);
    }
    return buildShiftWindow(dateStr, baseShiftName, false);
  };

  const yesterdayWindow = resolveForDate(yesterdayDate);
  const todayWindow = resolveForDate(todayDate);
  const tomorrowWindow = resolveForDate(tomorrowDate);
  const allWindows = [yesterdayWindow, todayWindow, tomorrowWindow].filter(
    (w): w is ResolvedShiftWindow => w !== null
  );

  if (allWindows.length === 0) {
    return {
      allowed: false,
      code: 'SHIFT_NOT_CONFIGURED',
      message: 'Chưa xác định được ca trực hợp lệ cho tài khoản của bạn. Vui lòng liên hệ BMB để phân công lịch ca trước khi bắt đầu ca.',
    };
  }

  const nowMs = now.getTime();
  const activeMatches = allWindows.filter(
    (w) => nowMs >= w.windowStart.getTime() && nowMs < w.shiftEnd.getTime()
  );

  if (activeMatches.length > 0) {
    activeMatches.sort(
      (a, b) => Math.abs(nowMs - a.shiftStart.getTime()) - Math.abs(nowMs - b.shiftStart.getTime())
    );
    return { allowed: true, shift: activeMatches[0] };
  }

  if (todayWindow) {
    if (nowMs >= todayWindow.shiftEnd.getTime()) {
      // Nếu có ca sớm ngày mai (vd 00:00 - 08:00) mở cửa sổ check-in trong tối hôm nay và gần hơn giờ kết thúc ca hôm nay
      if (
        tomorrowWindow &&
        nowMs < tomorrowWindow.windowStart.getTime() &&
        tomorrowWindow.earliestCheckInDate === todayDate &&
        tomorrowWindow.windowStart.getTime() - nowMs < nowMs - todayWindow.shiftEnd.getTime()
      ) {
        const earliestLabel = formatEarliestCheckInLabel(tomorrowWindow);
        return {
          allowed: false,
          code: 'CHECK_IN_TOO_EARLY',
          shift: tomorrowWindow,
          message: `Chưa đến giờ mở check-in cho ca ${tomorrowWindow.shiftName} ngày ${tomorrowWindow.shiftDate}. Bạn có thể bắt đầu ca sớm nhất từ ${earliestLabel} (trước giờ vào ca ${CHECK_IN_EARLY_WINDOW_MINUTES} phút).`,
        };
      }

      return {
        allowed: false,
        code: 'SHIFT_ALREADY_ENDED',
        shift: todayWindow,
        message: `Ca trực ${todayWindow.shiftName} ngày ${todayWindow.shiftDate} đã kết thúc lúc ${todayWindow.endLabel}. Không thể bắt đầu ca sau giờ kết thúc ca.`,
      };
    }

    if (nowMs < todayWindow.windowStart.getTime()) {
      const todayEarliestLabel = formatEarliestCheckInLabel(todayWindow);
      if (
        yesterdayWindow &&
        yesterdayWindow.isOvernight &&
        nowMs >= yesterdayWindow.shiftEnd.getTime() &&
        nowMs - yesterdayWindow.shiftEnd.getTime() < todayWindow.windowStart.getTime() - nowMs
      ) {
        return {
          allowed: false,
          code: 'SHIFT_ALREADY_ENDED',
          shift: yesterdayWindow,
          message: `Ca trực ${yesterdayWindow.shiftName} ngày ${yesterdayWindow.shiftDate} đã kết thúc lúc ${yesterdayWindow.endLabel}. Ca kế tiếp ngày ${todayWindow.shiftDate} mở check-in sớm nhất từ ${todayEarliestLabel}.`,
        };
      }

      return {
        allowed: false,
        code: 'CHECK_IN_TOO_EARLY',
        shift: todayWindow,
        message: `Chưa đến giờ mở check-in cho ca ${todayWindow.shiftName} ngày ${todayWindow.shiftDate}. Bạn có thể bắt đầu ca sớm nhất từ ${todayEarliestLabel} (trước giờ vào ca ${CHECK_IN_EARLY_WINDOW_MINUTES} phút).`,
      };
    }
  }

  if (tomorrowWindow && nowMs < tomorrowWindow.windowStart.getTime()) {
    const earliestLabel = formatEarliestCheckInLabel(tomorrowWindow);
    return {
      allowed: false,
      code: 'CHECK_IN_TOO_EARLY',
      shift: tomorrowWindow,
      message: `Chưa đến giờ mở check-in cho ca ${tomorrowWindow.shiftName} ngày ${tomorrowWindow.shiftDate}. Bạn có thể bắt đầu ca sớm nhất từ ${earliestLabel} (trước giờ vào ca ${CHECK_IN_EARLY_WINDOW_MINUTES} phút).`,
    };
  }

  if (yesterdayWindow && nowMs >= yesterdayWindow.shiftEnd.getTime()) {
    return {
      allowed: false,
      code: 'SHIFT_ALREADY_ENDED',
      shift: yesterdayWindow,
      message: `Ca trực ${yesterdayWindow.shiftName} ngày ${yesterdayWindow.shiftDate} đã kết thúc lúc ${yesterdayWindow.endLabel}. Không thể bắt đầu ca sau giờ kết thúc ca.`,
    };
  }

  return {
    allowed: false,
    code: 'SHIFT_NOT_CONFIGURED',
    message: 'Chưa xác định được ca trực hợp lệ cho tài khoản của bạn. Vui lòng liên hệ BMB để phân công lịch ca trước khi bắt đầu ca.',
  };
}

function enrichAttendanceShiftTiming(log: AttendanceRecord) {
  const shiftStartStr = log.shiftStartTime || (log.shiftScheduled ? log.shiftScheduled.split('-')[0]?.trim() : '07:00') || '07:00';
  const shiftEndStr = log.shiftEndTime || (log.shiftScheduled ? log.shiftScheduled.split('-')[1]?.trim() : '15:00') || '15:00';
  const logDate = log.date || (log.checkIn ? new Date(log.checkIn).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }) : '2026-11-26');
  
  const { scheduledStart, scheduledEnd } = parseShiftTimestamps(logDate, shiftStartStr, shiftEndStr);

  let earlyArrivalMinutes = 0;
  let lateArrivalMinutes = log.lateMinutes || 0;
  if (log.checkIn) {
    const actualCheckIn = new Date(log.checkIn);
    if (!isNaN(actualCheckIn.getTime()) && !isNaN(scheduledStart.getTime())) {
      const diffIn = Math.round((actualCheckIn.getTime() - scheduledStart.getTime()) / 60000);
      if (diffIn < -5) {
        earlyArrivalMinutes = Math.abs(diffIn);
        lateArrivalMinutes = 0;
      } else if (diffIn > 15) {
        lateArrivalMinutes = diffIn;
        earlyArrivalMinutes = 0;
      } else {
        earlyArrivalMinutes = 0;
        lateArrivalMinutes = 0;
      }
    }
  }

  let earlyLeaveMinutes = log.earlyMinutes || 0;
  let lateCheckoutMinutes = 0;
  if (log.checkOut) {
    const actualCheckOut = new Date(log.checkOut);
    if (!isNaN(actualCheckOut.getTime()) && !isNaN(scheduledEnd.getTime())) {
      const diffOut = Math.round((actualCheckOut.getTime() - scheduledEnd.getTime()) / 60000);
      if (diffOut < -15) {
        earlyLeaveMinutes = Math.abs(diffOut);
        lateCheckoutMinutes = 0;
      } else if (diffOut > 15) {
        lateCheckoutMinutes = diffOut;
        earlyLeaveMinutes = 0;
      } else {
        earlyLeaveMinutes = 0;
        lateCheckoutMinutes = 0;
      }
    }
  }

  const arrivalLabel =
    lateArrivalMinutes > 0
      ? `Đi trễ ${lateArrivalMinutes} phút`
      : earlyArrivalMinutes > 0
      ? `Đi sớm ${earlyArrivalMinutes} phút`
      : 'Đúng giờ';

  const departureLabel = !log.checkOut
    ? 'Đang trong ca'
    : earlyLeaveMinutes > 0
    ? `Về sớm ${earlyLeaveMinutes} phút`
    : lateCheckoutMinutes > 0
    ? `Về muộn ${lateCheckoutMinutes} phút`
    : 'Đúng giờ';

  // Đánh giá GPS độc lập cho cả Vào ca (Check-in) và Kết thúc ca (Check-out)
  const checkInDist = Number(log.checkInGps?.distanceMeters ?? (log.checkInGps as any)?.distanceToBuildingMeters ?? 0);
  const checkInWithin = log.checkInGps ? (log.checkInGps.isWithinAllowedRadius !== false && checkInDist <= 300) : false;
  const checkInAcc = log.checkInGps ? Number(log.checkInGps.accuracy ?? (log.checkInGps as any)?.accuracyMeters ?? 10) : 999;
  const checkInGpsValid = Boolean(log.checkInGps && checkInWithin && checkInAcc <= 100);

  const checkOutDist = Number(log.checkOutGps?.distanceMeters ?? (log.checkOutGps as any)?.distanceToBuildingMeters ?? 0);
  const checkOutWithin = log.checkOutGps ? (log.checkOutGps.isWithinAllowedRadius !== false && checkOutDist <= 300) : false;
  const checkOutAcc = log.checkOutGps ? Number(log.checkOutGps.accuracy ?? (log.checkOutGps as any)?.accuracyMeters ?? 10) : 999;
  const checkOutGpsValid = log.checkOut ? Boolean(log.checkOutGps && checkOutWithin && checkOutAcc <= 100) : true;

  const gpsValid = checkInGpsValid && checkOutGpsValid;
  const gpsIssueLabels: string[] = [];
  if (!log.checkInGps) {
    gpsIssueLabels.push('Thiếu dữ liệu GPS vào ca');
  } else {
    if (!checkInWithin) gpsIssueLabels.push(`Vào ca ngoài bán kính (~${checkInDist}m)`);
    if (checkInAcc > 100) gpsIssueLabels.push(`GPS vào ca sai số cao (±${checkInAcc}m)`);
  }
  if (log.checkOut) {
    if (!log.checkOutGps) {
      gpsIssueLabels.push('Thiếu dữ liệu GPS kết thúc ca');
    } else {
      if (!checkOutWithin) gpsIssueLabels.push(`Kết thúc ca ngoài bán kính (~${checkOutDist}m)`);
      if (checkOutAcc > 100) gpsIssueLabels.push(`GPS kết thúc ca sai số cao (±${checkOutAcc}m)`);
    }
  }
  const gpsStatusLabel = gpsIssueLabels.length > 0 ? gpsIssueLabels.join('; ') : 'GPS hợp lệ';

  const shiftStatus = !log.checkOut ? 'ON_DUTY' : 'COMPLETED';

  // Giờ công hợp lệ: CHỈ công nhận khi ca đã kết thúc VÀ được VERIFIED hoặc APPROVED
  const isApproved = log.verificationStatus === 'APPROVED';
  const isVerified = log.verificationStatus === 'VERIFIED';
  const validWorkHours = !log.checkOut
    ? 0
    : isApproved
    ? Math.round(Number(log.billableHours ?? log.workHours ?? 0) * 100) / 100
    : isVerified
    ? Math.round(Number(log.workHours ?? 0) * 100) / 100
    : 0;

  const pendingReviewHours =
    log.checkOut && (log.verificationStatus === 'PENDING_REVIEW' || log.verificationStatus === 'NEEDS_EXPLANATION')
      ? Math.round(Number(log.workHours ?? 0) * 100) / 100
      : 0;

  let punctualityStatus: AttendancePunctualityStatus = 'ON_TIME';
  if (lateArrivalMinutes > 0 && earlyLeaveMinutes > 0) {
    punctualityStatus = 'LATE_AND_EARLY';
  } else if (lateArrivalMinutes > 0) {
    punctualityStatus = 'LATE';
  } else if (earlyLeaveMinutes > 0) {
    punctualityStatus = 'EARLY_LEAVE';
  }

  return {
    earlyArrivalMinutes,
    lateArrivalMinutes,
    earlyLeaveMinutes,
    lateCheckoutMinutes,
    arrivalLabel,
    departureLabel,
    checkInGpsValid,
    checkOutGpsValid,
    checkInDist,
    checkOutDist,
    gpsValid,
    gpsStatusLabel,
    shiftStatus,
    validWorkHours,
    pendingReviewHours,
    punctualityStatus,
  };
}

type TimeIntervalMs = [number, number];

function subtractClaimedIntervals(
  candidate: TimeIntervalMs,
  claimed: TimeIntervalMs[]
): TimeIntervalMs[] {
  let segments: TimeIntervalMs[] = candidate[1] > candidate[0] ? [candidate] : [];
  for (const [cStart, cEnd] of claimed) {
    const next: TimeIntervalMs[] = [];
    for (const [sStart, sEnd] of segments) {
      if (cEnd <= sStart || cStart >= sEnd) {
        next.push([sStart, sEnd]);
      } else {
        if (cStart > sStart) next.push([sStart, cStart]);
        if (cEnd < sEnd) next.push([cEnd, sEnd]);
      }
    }
    segments = next;
    if (segments.length === 0) break;
  }
  return segments;
}

export function calculateShiftRegularAndOt(log: AttendanceRecord, approvedOts: any[] = []): { regularHours: number; otHours: number } {
  if (!log.checkIn || !log.checkOut || (log.verificationStatus !== 'VERIFIED' && log.verificationStatus !== 'APPROVED')) {
    return { regularHours: 0, otHours: 0 };
  }

  const parsedBounds = parseValidShiftBounds(log.shiftScheduled);
  const shiftStartStr = parsedBounds?.startLabel || log.shiftStartTime || '07:00';
  const shiftEndStr = parsedBounds?.endLabel || log.shiftEndTime || '15:00';
  const { scheduledStart, scheduledEnd } = parseShiftTimestamps(log.date, shiftStartStr, shiftEndStr);

  const actualStart = new Date(log.checkIn);
  const actualEnd = new Date(log.checkOut);
  const actualStartMs = actualStart.getTime();
  const actualEndMs = actualEnd.getTime();
  const scheduledStartMs = scheduledStart.getTime();
  const scheduledEndMs = scheduledEnd.getTime();

  if (
    isNaN(actualStartMs) ||
    isNaN(actualEndMs) ||
    actualEndMs <= actualStartMs ||
    isNaN(scheduledStartMs) ||
    isNaN(scheduledEndMs)
  ) {
    return { regularHours: 0, otHours: 0 };
  }

  // 1. Giờ công thường: CHỈ tính phần thời gian làm việc thực tế nằm trong khung ca phân công (gồm ca đổi đã duyệt và ca qua đêm).
  // Không lấy trực tiếp log.billableHours nếu vượt khung ca (VD: bản ghi cũ lưu tổng giờ hiện diện 10h cho ca 8h),
  // nhưng vẫn tôn trọng khi BMB duyệt giảm billableHours nhỏ hơn phần giao nhau với ca.
  const regStartMs = Math.max(actualStartMs, scheduledStartMs);
  const regEndMs = Math.min(actualEndMs, scheduledEndMs);
  const scheduledRegularMinutes = regEndMs > regStartMs ? Math.round((regEndMs - regStartMs) / 60000) : 0;
  let regularHours = Math.round((scheduledRegularMinutes / 60) * 100) / 100;

  if (
    log.verificationStatus === 'APPROVED' &&
    log.billableHours !== undefined &&
    log.billableHours !== null
  ) {
    const manualBillable = Math.max(0, Math.round(Number(log.billableHours) * 100) / 100);
    if (!isNaN(manualBillable)) {
      regularHours = Math.min(regularHours, manualBillable);
    }
  }

  // 2. Giờ tăng ca: CHỈ tính phần thời gian làm việc thực tế nằm NGOÀI khung ca phân công
  // và giao nhau với yêu cầu OT đã APPROVED; mỗi khoảng thời gian chỉ được tính vào một loại lương tối đa một lần.
  const outsideShiftSegments: TimeIntervalMs[] = [];
  if (actualStartMs < scheduledStartMs) {
    const segEnd = Math.min(actualEndMs, scheduledStartMs);
    if (segEnd > actualStartMs) outsideShiftSegments.push([actualStartMs, segEnd]);
  }
  if (actualEndMs > scheduledEndMs) {
    const segStart = Math.max(actualStartMs, scheduledEndMs);
    if (actualEndMs > segStart) outsideShiftSegments.push([segStart, actualEndMs]);
  }

  let shiftOtHours = 0;
  const claimedOtIntervals: TimeIntervalMs[] = [];

  for (const ot of approvedOts) {
    if (!ot || (ot.status !== undefined && ot.status !== 'APPROVED')) continue;
    if (!ot.date) continue;
    const fromTimeStr = ot.fromTime || '17:30';
    const toTimeStr = ot.toTime || '19:30';
    const { scheduledStart: otStart, scheduledEnd: otEnd } = parseShiftTimestamps(ot.date, fromTimeStr, toTimeStr);
    const otStartMs = otStart.getTime();
    const otEndMs = otEnd.getTime();
    if (isNaN(otStartMs) || isNaN(otEndMs) || otEndMs <= otStartMs) continue;

    const eligibleSegments: TimeIntervalMs[] = [];
    for (const [outStart, outEnd] of outsideShiftSegments) {
      const ovStart = Math.max(outStart, otStartMs);
      const ovEnd = Math.min(outEnd, otEndMs);
      if (ovEnd > ovStart) {
        const unclaimed = subtractClaimedIntervals([ovStart, ovEnd], claimedOtIntervals);
        eligibleSegments.push(...unclaimed);
      }
    }

    if (eligibleSegments.length === 0) continue;

    const maxAllowedHours = Math.max(0, Number(ot.approvedHours ?? ot.requestedHours ?? 0));
    if (!isFinite(maxAllowedHours) || maxAllowedHours <= 0) continue;

    let remainingAllowedMs = Math.round(maxAllowedHours * 60) * 60000;
    let otContributionMs = 0;
    for (const [segStart, segEnd] of eligibleSegments) {
      if (remainingAllowedMs <= 0) break;
      const takeMs = Math.min(segEnd - segStart, remainingAllowedMs);
      if (takeMs > 0) {
        claimedOtIntervals.push([segStart, segStart + takeMs]);
        otContributionMs += takeMs;
        remainingAllowedMs -= takeMs;
      }
    }

    const computedOtH = Math.round((Math.round(otContributionMs / 60000) / 60) * 100) / 100;
    shiftOtHours += Math.min(computedOtH, maxAllowedHours);
  }

  return {
    regularHours: Math.round(regularHours * 100) / 100,
    otHours: Math.round(shiftOtHours * 100) / 100,
  };
}

export async function computeTechnicianMonthlyPerformance(
  techId: string,
  targetMonth: string,
  monthLogs: AttendanceRecord[],
  bonusRecord?: PayrollBonusRecord | null,
  approvedOts: any[] = [],
  adjustments: PayrollAdjustmentItem[] = []
) {
  const verifiedLogs = monthLogs.filter(
    (a) => a.verificationStatus === 'VERIFIED' || a.verificationStatus === 'APPROVED'
  );
  const disputedLogs = monthLogs.filter(
    (a) => a.verificationStatus === 'PENDING_REVIEW' || a.verificationStatus === 'NEEDS_EXPLANATION'
  );
  const unclosedLogs = monthLogs.filter((a) => !a.checkOut);

  // Tính chi tiết giờ thường và giờ tăng ca hợp lệ từng ca
  let validRegularHours = 0;
  let validOtHours = 0;

  for (const log of verifiedLogs) {
    const shiftSplit = calculateShiftRegularAndOt(log, approvedOts);
    validRegularHours += shiftSplit.regularHours;
    validOtHours += shiftSplit.otHours;
  }
  validRegularHours = Math.round(validRegularHours * 100) / 100;
  validOtHours = Math.round(validOtHours * 100) / 100;
  const validWorkHours = Math.round((validRegularHours + validOtHours) * 100) / 100;

  const workDaysCount = new Set(verifiedLogs.map((a) => a.date)).size;
  const lateCheckInCount = monthLogs.filter(
    (a) => a.punctualityStatus === 'LATE' || a.punctualityStatus === 'LATE_AND_EARLY' || (a.lateMinutes || 0) > 0
  ).length;
  const earlyLeaveCount = monthLogs.filter(
    (a) => a.punctualityStatus === 'EARLY_LEAVE' || a.punctualityStatus === 'LATE_AND_EARLY' || (a.earlyMinutes || 0) > 0
  ).length;

  // Ngày nghỉ theo lịch được duyệt trong tháng
  let scheduledLeaveDaysCount = 0;
  try {
    const approvedLeaves = await prisma.shiftScheduleRequest.findMany({
      where: {
        techId,
        type: 'LEAVE',
        status: 'APPROVED',
        date: { startsWith: targetMonth },
      },
    });
    scheduledLeaveDaysCount = approvedLeaves.length;
  } catch {}

  // Nhóm 2, 3, 4: Sự cố, Thời gian phản hồi hiện trường & Đánh giá cư dân trong tháng
  const monthStart = new Date(`${targetMonth}-01T00:00:00.000+07:00`);
  const [yearNum, monthNum] = targetMonth.split('-').map(Number);
  const nextMonthStart =
    !isNaN(yearNum) && !isNaN(monthNum)
      ? new Date(yearNum, monthNum, 1, 0, 0, 0)
      : new Date(Date.now() + 30 * 86400000);

  let techTickets: any[] = [];
  try {
    techTickets = await prisma.incidentTicket.findMany({
      where: {
        assignedTechId: techId,
        OR: [
          { assignedAt: { gte: monthStart, lt: nextMonthStart } },
          { assignedAt: null, createdAt: { gte: monthStart, lt: nextMonthStart } },
        ],
      },
      select: {
        id: true,
        ticketCode: true,
        title: true,
        status: true,
        finalPriority: true,
        aiSuggestedPriority: true,
        assignedAt: true,
        acknowledgedAt: true,
        completedAt: true,
        ratingStars: true,
        ratingComment: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  } catch (err) {
    console.warn('[TECH_MONTHLY_TICKETS_WARN]', err);
  }

  const totalAssignedTickets = techTickets.length;
  let highPriorityCount = 0;
  let mediumPriorityCount = 0;
  let lowPriorityCount = 0;
  let completedTicketsCount = 0;

  let onTimeArrivalCount = 0;
  let lateArrivalCount = 0;
  let totalLateArrivalMinutes = 0;
  let pendingArrivalCount = 0;

  const lateTicketsDetail: Array<{
    ticketId: string;
    ticketCode: string;
    title: string;
    priority: string;
    assignedAt: string;
    acknowledgedAt: string;
    responseMinutes: number;
    lateMinutes: number;
  }> = [];

  const monthTicketsDetail: Array<{
    ticketId: string;
    ticketCode: string;
    title: string;
    status: string;
    priority: string;
    assignedAt: string | null;
    acknowledgedAt: string | null;
    responseMinutes: number | null;
    lateMinutes: number | null;
    arrivalStatus: 'ON_TIME' | 'LATE' | 'MISSING_DATA';
    ratingStars: number | null;
  }> = [];

  const ratingsList: Array<{
    ticketCode: string;
    title: string;
    ratingStars: number;
    ratingComment: string | null;
    ratedAt: string | null;
  }> = [];

  for (const t of techTickets) {
    const prio = String(t.finalPriority || t.aiSuggestedPriority || 'MEDIUM').toUpperCase();
    if (prio === 'HIGH') highPriorityCount += 1;
    else if (prio === 'LOW') lowPriorityCount += 1;
    else mediumPriorityCount += 1;

    if (t.status === 'COMPLETED' || t.status === 'CLOSED') {
      completedTicketsCount += 1;
    }

    // Thời gian phản hồi = Thời gian check-in hiện trường (acknowledgedAt || startedAt) - Thời gian được phân công (assignedAt)
    const assignedDate = t.assignedAt ? new Date(t.assignedAt) : null;
    const arrivedDate = t.acknowledgedAt
      ? new Date(t.acknowledgedAt)
      : t.startedAt
      ? new Date(t.startedAt)
      : null;

    let responseMinutes: number | null = null;
    let lateMinutes: number | null = null;
    let arrivalStatus: 'ON_TIME' | 'LATE' | 'MISSING_DATA' = 'MISSING_DATA';

    if (
      assignedDate &&
      arrivedDate &&
      !isNaN(assignedDate.getTime()) &&
      !isNaN(arrivedDate.getTime()) &&
      arrivedDate.getTime() >= assignedDate.getTime()
    ) {
      responseMinutes = Math.floor((arrivedDate.getTime() - assignedDate.getTime()) / 60000);
      if (responseMinutes <= ON_SITE_RESPONSE_THRESHOLD_MINUTES) {
        arrivalStatus = 'ON_TIME';
        lateMinutes = 0;
        onTimeArrivalCount += 1;
      } else {
        arrivalStatus = 'LATE';
        lateMinutes = Math.max(0, responseMinutes - ON_SITE_RESPONSE_THRESHOLD_MINUTES);
        lateArrivalCount += 1;
        totalLateArrivalMinutes += lateMinutes;
        lateTicketsDetail.push({
          ticketId: t.id,
          ticketCode: t.ticketCode,
          title: t.title,
          priority: prio,
          assignedAt: assignedDate.toISOString(),
          acknowledgedAt: arrivedDate.toISOString(),
          responseMinutes,
          lateMinutes,
        });
      }
    } else {
      pendingArrivalCount += 1;
    }

    monthTicketsDetail.push({
      ticketId: t.id,
      ticketCode: t.ticketCode,
      title: t.title,
      status: t.status,
      priority: prio,
      assignedAt: assignedDate ? assignedDate.toISOString() : null,
      acknowledgedAt: arrivedDate ? arrivedDate.toISOString() : null,
      responseMinutes,
      lateMinutes,
      arrivalStatus,
      ratingStars: t.ratingStars ?? null,
    });

    if (typeof t.ratingStars === 'number' && t.ratingStars > 0) {
      ratingsList.push({
        ticketCode: t.ticketCode,
        title: t.title,
        ratingStars: t.ratingStars,
        ratingComment: t.ratingComment || null,
        ratedAt: t.completedAt ? new Date(t.completedAt).toISOString() : null,
      });
    }
  }

  const totalRatingsCount = ratingsList.length;
  const averageRating =
    totalRatingsCount > 0
      ? Math.round((ratingsList.reduce((sum, r) => sum + r.ratingStars, 0) / totalRatingsCount) * 10) / 10
      : null;

  // CÔNG THỨC TÍNH TIỀN LƯƠNG CHÍNH THỨC CỦA RESIFIX:
  // 1. Lương giờ thường = validRegularHours × (5.000.000 / 180) [không làm tròn đơn giá trước khi nhân]
  // 2. Lương tăng ca = validOtHours × (5.000.000 × 1.5 / 180) [hệ số 150%]
  // 3. Tiền thưởng BMB = bonusAmount do BMB xét duyệt
  // 4. Chênh lệch điều chỉnh = tổng deltaAmount của các khoản điều chỉnh hợp lệ
  // 5. Tổng lương = regularSalary + otSalary + bmbBonus + netAdjustmentAmount
  const regularSalary = Math.round(validRegularHours * (FIXED_MONTHLY_BASE_SALARY / FIXED_STANDARD_MONTHLY_HOURS));
  const otSalary = Math.round(validOtHours * ((FIXED_MONTHLY_BASE_SALARY * FIXED_OT_MULTIPLIER) / FIXED_STANDARD_MONTHLY_HOURS));
  const bmbBonus = bonusRecord && typeof bonusRecord.bonusAmount === 'number' ? Math.max(0, Math.round(bonusRecord.bonusAmount)) : 0;
  const netAdjustmentAmount = adjustments.reduce((sum, adj) => sum + Number(adj.deltaAmount || 0), 0);
  const totalSalary = regularSalary + otSalary + bmbBonus + netAdjustmentAmount;

  const disputedHours = Math.round(
    disputedLogs.reduce((sum, a) => sum + Number(a.disputedHours || a.workHours || 0), 0) * 100
  ) / 100;
  const disputedPayEstimated = Math.round(disputedHours * FIXED_HOURLY_RATE);

  return {
    baseSalaryFixed: FIXED_MONTHLY_BASE_SALARY,
    standardMonthlyHoursFixed: FIXED_STANDARD_MONTHLY_HOURS,
    hourlyRateFixed: Math.round(FIXED_HOURLY_RATE * 100) / 100,
    otHourlyRateFixed: Math.round(FIXED_OT_HOURLY_RATE * 100) / 100,
    otMultiplierFixed: FIXED_OT_MULTIPLIER,
    validRegularHours,
    regularSalary,
    validOtHours,
    otSalary,
    validWorkHours,
    hourlySalary: regularSalary,
    bmbBonus,
    bmbBonusNote: bonusRecord?.note || '',
    bmbBonusUpdatedBy: bonusRecord?.updatedByName || null,
    bmbBonusUpdatedAt: bonusRecord?.updatedAt || null,
    bmbBonusHistory: bonusRecord?.history || [],
    adjustments,
    netAdjustmentAmount,
    totalSalary,
    disputedHours,
    disputedPayEstimated,
    unclosedShiftsCount: unclosedLogs.length,
    formulaDetail: `Lương thường: ${regularSalary.toLocaleString('vi-VN')}đ (${validRegularHours}h) + Tăng ca (150%): ${otSalary.toLocaleString('vi-VN')}đ (${validOtHours}h) + Thưởng BMB: ${bmbBonus.toLocaleString('vi-VN')}đ${netAdjustmentAmount !== 0 ? ` + Điều chỉnh: ${netAdjustmentAmount.toLocaleString('vi-VN')}đ` : ''} = ${totalSalary.toLocaleString('vi-VN')}đ`,
    performance: {
      workHoursGroup: {
        validWorkHours,
        validRegularHours,
        validOtHours,
        workDaysCount,
        scheduledLeaveDaysCount,
        lateCheckInCount,
        earlyLeaveCount,
        unclosedShiftsCount: unclosedLogs.length,
        totalLogsCount: monthLogs.length,
        verifiedShiftsCount: verifiedLogs.length,
        disputedShiftsCount: disputedLogs.length,
        disputedHours,
      },
      incidentsGroup: {
        totalAssignedTickets,
        highPriorityCount,
        mediumPriorityCount,
        lowPriorityCount,
        completedTicketsCount,
      },
      responseTimeGroup: {
        thresholdMinutes: ON_SITE_RESPONSE_THRESHOLD_MINUTES,
        onTimeArrivalCount,
        lateArrivalCount,
        totalLateArrivalMinutes,
        pendingArrivalCount,
        lateTicketsDetail,
      },
      ratingsGroup: {
        totalRatingsCount,
        averageRating,
        ratingsList,
      },
      monthTicketsDetail,
    },
  };
}

const router = Router();

// ============================================================================
// 0. BẢO MẬT: NONCE PHIÊN CHẤM CÔNG & TRUY CẬP ẢNH AN TOÀN (CHỐNG REPLAY & IDOR)
// ============================================================================

// GET /api/payroll/attendance-nonce - Khởi tạo phiên chấm công có nonce ngắn hạn (3 phút), chống replay attack
router.get(
  '/attendance-nonce',
  authenticateJWT,
  authorizeRoles(Role.TECHNICIAN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const techId = req.user!.userId;
      const nonce = createAttendanceNonce(techId, 180);
      res.status(200).json({
        success: true,
        nonce,
        expiresInSeconds: 180,
        serverTime: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Lỗi khi tạo nonce chấm công:', error);
      res.status(500).json({ success: false, message: 'Không thể tạo phiên chấm công.' });
    }
  }
);

// GET /api/payroll/attendance/:id/photo - Truy cập ảnh chấm công có kiểm tra quyền sở hữu (chống IDOR)
router.get(
  '/attendance/:id/photo',
  authenticateJWT,
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const attendanceId = getParamAsString(req.params.id);
      const dbRecord = await prisma.attendanceLog.findUnique({
        where: { id: attendanceId },
      });

      if (!dbRecord) {
        res.status(404).json({ success: false, message: 'Không tìm thấy ca chấm công này.' });
        return;
      }

      const record = unpackAttendanceLog(dbRecord);

      // Quyền truy cập: BMB hoặc chính KTV sở hữu bản ghi
      const isOwner = req.user?.role === Role.TECHNICIAN && record.techId === req.user?.userId;
      const isBmb = req.user?.role === Role.BMB;

      if (!isBmb && !isOwner) {
        res.status(403).json({
          success: false,
          message: 'Bạn không có quyền truy cập dữ liệu ảnh chấm công này.',
        });
        return;
      }

      res.status(200).json({
        success: true,
        attendanceId: record.id,
        techName: record.techName,
        date: record.date,
        checkInPhotoUrl: record.checkInPhotoUrl,
        checkOutPhotoUrl: record.checkOutPhotoUrl,
        photoMetadata: record.photoMetadata,
      });
    } catch (error) {
      console.error('Lỗi khi truy cập ảnh chấm công:', error);
      res.status(500).json({ success: false, message: 'Lỗi máy chủ.' });
    }
  }
);

// GET /api/payroll/admin/building-location - BMB xem cấu hình tọa độ tòa nhà
router.get(
  '/admin/building-location',
  authenticateJWT,
  authorizeRoles(Role.BMB),
  async (_req: AuthRequest, res: Response): Promise<void> => {
    try {
      const cfg = await getPayrollConfig();
      res.status(200).json({
        success: true,
        buildingLocation: cfg.buildingLocation,
      });
    } catch (error) {
      console.error('Lỗi khi tải cấu hình vị trí tòa nhà:', error);
      res.status(500).json({ success: false, message: 'Không thể tải cấu hình vị trí.' });
    }
  }
);

// PUT /api/payroll/admin/building-location - BMB cấu hình & xác nhận tọa độ chuẩn tòa nhà
router.put(
  '/admin/building-location',
  authenticateJWT,
  authorizeRoles(Role.BMB),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { buildingName, buildingAddress, latitude, longitude, allowedRadiusMeters, note } = req.body || {};

      if (typeof buildingName !== 'string' || buildingName.trim().length < 3) {
        res.status(400).json({ success: false, message: 'Tên tòa nhà phải từ 3 ký tự trở lên.' });
        return;
      }
      if (typeof buildingAddress !== 'string' || buildingAddress.trim().length < 5) {
        res.status(400).json({ success: false, message: 'Địa chỉ tòa nhà phải từ 5 ký tự trở lên.' });
        return;
      }
      if (typeof latitude !== 'number' || isNaN(latitude) || latitude < -90 || latitude > 90) {
        res.status(400).json({ success: false, message: 'Vĩ độ GPS (latitude) không hợp lệ (-90 đến 90).' });
        return;
      }
      if (typeof longitude !== 'number' || isNaN(longitude) || longitude < -180 || longitude > 180) {
        res.status(400).json({ success: false, message: 'Kinh độ GPS (longitude) không hợp lệ (-180 đến 180).' });
        return;
      }
      if (typeof allowedRadiusMeters !== 'number' || isNaN(allowedRadiusMeters) || allowedRadiusMeters < 50 || allowedRadiusMeters > 5000) {
        res.status(400).json({ success: false, message: 'Bán kính chấm công hợp lệ phải từ 50m đến 5000m.' });
        return;
      }

      const cfg = await getPayrollConfig();
      const prevLocation = cfg.buildingLocation || {};
      const { configAuditLogs: _ignored, ...prevConfigPure } = prevLocation;

      const bmbId = req.user!.userId;
      const bmbName = req.user!.fullName || 'BMB Admin';
      const nowIso = new Date().toISOString();

      if (!prevLocation.configAuditLogs) {
        prevLocation.configAuditLogs = [];
      }

      prevLocation.configAuditLogs.push({
        changedAt: nowIso,
        changedById: bmbId,
        changedByName: bmbName,
        previousConfig: prevConfigPure,
        newConfig: {
          buildingName: buildingName.trim(),
          buildingAddress: buildingAddress.trim(),
          latitude,
          longitude,
          allowedRadiusMeters,
          isConfirmed: true,
        },
        note: typeof note === 'string' ? note.trim() : 'BMB xác nhận cấu hình tọa độ tòa nhà',
      });

      prevLocation.buildingName = buildingName.trim();
      prevLocation.buildingAddress = buildingAddress.trim();
      prevLocation.latitude = latitude;
      prevLocation.longitude = longitude;
      prevLocation.allowedRadiusMeters = allowedRadiusMeters;
      prevLocation.isConfirmed = true;
      prevLocation.confirmedAt = nowIso;
      prevLocation.confirmedById = bmbId;
      prevLocation.confirmedByName = bmbName;

      cfg.buildingLocation = prevLocation;

      await prisma.systemSetting.upsert({
        where: { key: 'payroll_config' },
        create: { key: 'payroll_config', value: cfg as any },
        update: { value: cfg as any },
      });

      console.log(`[AUDIT] BMB (${bmbName}) đã xác nhận cấu hình vị trí tòa nhà:`, cfg.buildingLocation);

      res.status(200).json({
        success: true,
        message: 'Đã cập nhật và xác nhận tọa độ chính thức của tòa nhà thành công.',
        buildingLocation: cfg.buildingLocation,
      });
    } catch (error) {
      console.error('Lỗi khi cấu hình vị trí tòa nhà:', error);
      res.status(500).json({ success: false, message: 'Không thể lưu cấu hình vị trí tòa nhà.' });
    }
  }
);

// ============================================================================
// 1. KỸ THUẬT VIÊN: CHECK-IN / CHECK-OUT (GIỜ CHUẨN SERVER + GPS + ẢNH WATERMARK)
// ============================================================================

// POST /api/payroll/check-in
router.post(
  '/check-in',
  authenticateJWT,
  authorizeRoles(Role.TECHNICIAN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const techId = req.user!.userId;
      const tech = await prisma.user.findUnique({
        where: { id: techId },
        select: { id: true, fullName: true, shiftName: true, buildingBlock: true },
      });

      if (!tech) {
        res.status(404).json({ success: false, message: 'Không tìm thấy kỹ thuật viên.' });
        return;
      }

      // 1. LẤY THỜI GIAN CHÍNH THỨC TỪ SERVER (Asia/Ho_Chi_Minh)
      const now = new Date();
      const serverIsoTime = now.toISOString();
      const todayDate = formatVietnamDate(now);

      // 2. Chống bắt đầu ca trùng (ca làm việc đang mở chưa kết thúc) - kiểm tra trước khi dùng nonce
      const activeSession = await prisma.attendanceLog.findFirst({
        where: { technicianId: techId, checkOut: null },
      });
      if (activeSession) {
        const unpackedActive = unpackAttendanceLog(activeSession);
        res.status(400).json({
          success: false,
          message: `Bạn đang có ca làm việc chưa hoàn tất kết thúc ca (bắt đầu lúc ${new Date(activeSession.checkIn).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })} ngày ${activeSession.date}). Vui lòng kết thúc ca trước khi bắt đầu ca mới!`,
          attendance: unpackedActive,
        });
        return;
      }

      // 3. Xác định ca trực thực tế (gồm ca đổi đã được BMB duyệt) & kiểm tra khung giờ check-in trước khi dùng nonce
      const windowCheck = await resolveTechCheckInWindow(techId, tech.shiftName, now);
      const leaveCheckDate = windowCheck.allowed ? windowCheck.shift.shiftDate : todayDate;

      // 4. Kiểm tra lịch nghỉ phép đã được phê duyệt cho ngày ca trực
      const onLeave = await isTechOnApprovedLeaveDb(techId, leaveCheckDate);
      if (onLeave) {
        res.status(400).json({
          success: false,
          code: 'APPROVED_LEAVE',
          message: `Ngày ${leaveCheckDate} bạn đang có lịch nghỉ phép đã được phê duyệt. Không thể thực hiện bắt đầu ca!`,
        });
        return;
      }

      if (!windowCheck.allowed) {
        res.status(400).json({
          success: false,
          code: windowCheck.code,
          message: windowCheck.message,
          ...(windowCheck.shift
            ? {
                shiftDate: windowCheck.shift.shiftDate,
                shiftScheduled: windowCheck.shift.shiftName,
                earliestCheckInTime: windowCheck.shift.earliestCheckInTime,
                earliestCheckInDate: windowCheck.shift.earliestCheckInDate,
                shiftEndTime: windowCheck.shift.endLabel,
              }
            : {}),
        });
        return;
      }

      const matchedShift = windowCheck.shift;

      // Đọc dữ liệu GPS & Ảnh từ Client gửi lên
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const { photoUrl, latitude, longitude, accuracy, notes, nonce } = body;

      // Kiểm tra Nonce chống Replay Attack & Duplicate Request (chỉ tiêu thụ sau khi mọi điều kiện ca hợp lệ)
      if (typeof nonce === 'string' && nonce.trim()) {
        const nonceCheck = consumeAttendanceNonce(nonce.trim(), techId);
        if (!nonceCheck.valid) {
          res.status(400).json({
            success: false,
            message: nonceCheck.reason || 'Mã phiên chấm công (nonce) không hợp lệ hoặc đã hết hạn.',
          });
          return;
        }
      }

      const cfg = await getPayrollConfig();
      const buildingLoc = cfg.buildingLocation || {
        buildingName: DEFAULT_BUILDING_LOCATION.buildingName,
        buildingAddress: DEFAULT_BUILDING_LOCATION.buildingAddress,
        latitude: DEFAULT_BUILDING_LOCATION.latitude,
        longitude: DEFAULT_BUILDING_LOCATION.longitude,
        allowedRadiusMeters: DEFAULT_BUILDING_LOCATION.allowedRadiusMeters,
        isConfirmed: true,
      };

      // 4. Kiểm tra vị trí GPS so với tọa độ tòa nhà
      let checkInGps: AttendanceGpsSnapshot | null = null;
      let isWithinRadius = false;
      const hasGps = typeof latitude === 'number' && typeof longitude === 'number' && !isNaN(latitude) && !isNaN(longitude);
      const rawCheckInAccuracy =
        typeof accuracy === 'number' && !isNaN(accuracy) && isFinite(accuracy) ? accuracy : null;

      if (hasGps) {
        const distMeters = calculateDistanceMeters(latitude, longitude, buildingLoc.latitude, buildingLoc.longitude);
        isWithinRadius = distMeters <= buildingLoc.allowedRadiusMeters;
        checkInGps = {
          latitude,
          longitude,
          accuracyMeters: rawCheckInAccuracy,
          accuracy: rawCheckInAccuracy,
          distanceToBuildingMeters: distMeters,
          distanceMeters: distMeters,
          isWithinRadius,
          isWithinAllowedRadius: isWithinRadius,
          addressEstimate: isWithinRadius
            ? `${buildingLoc.buildingName} (Ước tính cách ~${distMeters}m)`
            : `Tọa độ ngoài phạm vi (Cách ${buildingLoc.buildingName} ~${distMeters}m)`,
        };
      }

      // 5. Kiểm tra tính đúng giờ so với ca trực thực tế (hỗ trợ cả ca đổi và ca qua ngày; grace period 15 phút)
      const lateDiffMinutes = Math.floor((now.getTime() - matchedShift.shiftStart.getTime()) / 60000);
      const punctuality: { punctualityStatus: AttendancePunctualityStatus; lateMinutes: number } =
        lateDiffMinutes > 15
          ? { punctualityStatus: 'LATE', lateMinutes: lateDiffMinutes }
          : { punctualityStatus: 'ON_TIME', lateMinutes: 0 };

      // 6. Kiểm tra ảnh chụp trực tiếp
      const hasPhoto = typeof photoUrl === 'string' && photoUrl.trim().length > 0;

      // 7. Xác định trạng thái xác minh:
      let verificationStatus: AttendanceVerificationStatus = 'VERIFIED';
      const anomalyReasons: string[] = [];

      if (!buildingLoc.isConfirmed) {
        verificationStatus = 'PENDING_REVIEW';
        anomalyReasons.push('Tọa độ tòa nhà chưa được BMB xác nhận chính thức. Ca trực đưa vào danh sách chờ BMB đối soát.');
      }

      if (!hasGps) {
        verificationStatus = 'PENDING_REVIEW';
        anomalyReasons.push('Không xác định được vị trí GPS khi check-in');
      } else {
        if (!isWithinRadius) {
          verificationStatus = 'PENDING_REVIEW';
          anomalyReasons.push(`Vị trí GPS ngoài phạm vi tòa nhà (${checkInGps?.distanceToBuildingMeters}m > ${buildingLoc.allowedRadiusMeters}m)`);
        }
        // So sánh trực tiếp giá trị thực accuracy > 100m trước khi làm tròn hiển thị
        if (rawCheckInAccuracy !== null && rawCheckInAccuracy > 100) {
          verificationStatus = 'PENDING_REVIEW';
          const displayAcc = Number.isInteger(rawCheckInAccuracy)
            ? String(rawCheckInAccuracy)
            : String(Math.round(rawCheckInAccuracy * 10) / 10);
          anomalyReasons.push(`Độ chính xác GPS vào ca (check-in) kém (±${displayAcc}m > 100m), cần BMB đối soát`);
        }
      }

      const photoValidation = validateAttendancePhoto(photoUrl);
      let photoMetadata: any = null;
      if (!photoValidation.valid) {
        verificationStatus = 'PENDING_REVIEW';
        anomalyReasons.push(photoValidation.message || 'Ảnh chụp check-in không hợp lệ');
      } else {
        photoMetadata = {
          originalPhotoUrl: photoUrl.trim(),
          watermarkText: `ResiFix Attendance [${tech.fullName}] • ${serverIsoTime} • ${buildingLoc.buildingName}`,
          verifiedLocationText: checkInGps ? `Tọa độ: ${checkInGps.latitude.toFixed(6)}, ${checkInGps.longitude.toFixed(6)} (~${checkInGps.distanceToBuildingMeters}m)` : 'Không có GPS',
          serverTimestamp: serverIsoTime,
          uploadedAt: serverIsoTime,
          mimeType: photoValidation.detectedMime,
          fileSizeBytes: photoValidation.sizeBytes,
          storageRetentionPolicy: 'Lưu giữ 90 ngày đối soát công lương theo quy định ResiFix. Không dùng nhận diện sinh trắc học.',
        };
      }

      if (punctuality.punctualityStatus === 'LATE') {
        anomalyReasons.push(`Vào ca muộn ${punctuality.lateMinutes} phút so với ca ${matchedShift.shiftName}`);
      }

      const initialAuditLog: AttendanceAuditLog = {
        action: verificationStatus === 'VERIFIED' ? 'AUTO_VERIFY' : 'SYSTEM_FLAG',
        performedById: techId,
        performedByName: tech.fullName,
        performedAt: serverIsoTime,
        note: verificationStatus === 'VERIFIED'
          ? 'Hệ thống tự động xác nhận: Vị trí trong phạm vi tòa nhà & có ảnh check-in hợp lệ.'
          : `Gắn cờ ngoại lệ: ${anomalyReasons.join('; ')}`,
      };

      const daySessionsCount = await prisma.attendanceLog.count({
        where: { technicianId: techId, date: matchedShift.shiftDate },
      });
      const sessionIndex = daySessionsCount + 1;

      const recordData: any = {
        id: `att-${Date.now()}-${sessionIndex}`,
        techId,
        techName: tech.fullName,
        techPhone: req.user!.phone,
        buildingBlock: tech.buildingBlock || 'Tòa S1',
        date: matchedShift.shiftDate,
        sessionIndex,
        shiftScheduled: matchedShift.shiftName,
        shiftStartTime: matchedShift.startLabel,
        shiftEndTime: matchedShift.endLabel,
        checkIn: serverIsoTime,
        checkInPhotoUrl: hasPhoto ? photoUrl.trim() : null,
        checkInGps,
        checkInNotes: typeof notes === 'string' ? notes.trim() : null,
        photoMetadata,
        checkOut: null,
        workMinutes: null,
        workHours: null,
        billableHours: null,
        regularHours: null,
        nightHours: null,
        disputedHours: null,
        punctualityStatus: punctuality.punctualityStatus,
        lateMinutes: punctuality.lateMinutes,
        verificationStatus,
        anomalyNotes: anomalyReasons.length > 0 ? anomalyReasons.join('; ') : null,
        auditLogs: [initialAuditLog],
      };

      const serializedMetadata = packAttendanceMetadata(recordData, recordData.anomalyNotes);

      const created = await prisma.attendanceLog.create({
        data: {
          id: recordData.id,
          technicianId: techId,
          technicianName: tech.fullName,
          date: matchedShift.shiftDate,
          sessionIndex,
          shiftScheduled: recordData.shiftScheduled,
          checkIn: now,
          anomalyNotes: serializedMetadata,
        },
      });

      // Cập nhật trạng thái sẵn sàng trực isOnDuty = true trên User
      await prisma.user.update({
        where: { id: techId },
        data: { isOnDuty: true },
        select: { id: true },
      });

      console.log(`[ATTENDANCE] KTV ${tech.fullName} đã check-in ca ${sessionIndex} lúc ${serverIsoTime} [${verificationStatus} - ${punctuality.punctualityStatus}]`);

      res.status(200).json({
        success: true,
        message: `Bắt đầu ca ${sessionIndex} thành công! (${punctuality.punctualityStatus === 'LATE' ? `Ghi nhận vào muộn ${punctuality.lateMinutes} phút` : 'Đúng giờ'})`,
        attendance: unpackAttendanceLog(created),
      });
    } catch (error) {
      console.error('Lỗi khi bắt đầu ca:', error);
      res.status(500).json({ success: false, message: 'Lỗi máy chủ khi bắt đầu ca.' });
    }
  }
);

// POST /api/payroll/check-out
router.post(
  '/check-out',
  authenticateJWT,
  authorizeRoles(Role.TECHNICIAN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const techId = req.user!.userId;
      const now = new Date();
      const serverIsoTime = now.toISOString();

      // Tìm ca trực đang mở gần nhất chưa check-out của KTV
      const dbActive = await prisma.attendanceLog.findFirst({
        where: { technicianId: techId, checkOut: null },
        orderBy: { checkIn: 'desc' },
      });

      if (!dbActive) {
        res.status(400).json({
          success: false,
          message: 'Không tìm thấy ca làm việc nào đang mở cần kết thúc ca.',
        });
        return;
      }

      const activeRecord = unpackAttendanceLog(dbActive);

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const { photoUrl, latitude, longitude, accuracy, notes, nonce } = body;

      // Kiểm tra Nonce chống Replay Attack & Duplicate Request
      if (typeof nonce === 'string' && nonce.trim()) {
        const nonceCheck = consumeAttendanceNonce(nonce.trim(), techId);
        if (!nonceCheck.valid) {
          res.status(400).json({
            success: false,
            message: nonceCheck.reason || 'Mã phiên chấm công (nonce) không hợp lệ hoặc đã hết hạn.',
          });
          return;
        }
      }

      const cfg = await getPayrollConfig();
      const buildingLoc = cfg.buildingLocation || {
        buildingName: DEFAULT_BUILDING_LOCATION.buildingName,
        buildingAddress: DEFAULT_BUILDING_LOCATION.buildingAddress,
        latitude: DEFAULT_BUILDING_LOCATION.latitude,
        longitude: DEFAULT_BUILDING_LOCATION.longitude,
        allowedRadiusMeters: DEFAULT_BUILDING_LOCATION.allowedRadiusMeters,
        isConfirmed: true,
      };

      let checkOutGps: AttendanceGpsSnapshot | null = null;
      let isWithinRadius = false;
      const hasGps = typeof latitude === 'number' && typeof longitude === 'number' && !isNaN(latitude) && !isNaN(longitude);
      const rawCheckOutAccuracy =
        typeof accuracy === 'number' && !isNaN(accuracy) && isFinite(accuracy) ? accuracy : null;

      if (hasGps) {
        const distMeters = calculateDistanceMeters(latitude, longitude, buildingLoc.latitude, buildingLoc.longitude);
        isWithinRadius = distMeters <= buildingLoc.allowedRadiusMeters;
        checkOutGps = {
          latitude,
          longitude,
          accuracyMeters: rawCheckOutAccuracy,
          accuracy: rawCheckOutAccuracy,
          distanceToBuildingMeters: distMeters,
          distanceMeters: distMeters,
          isWithinRadius,
          isWithinAllowedRadius: isWithinRadius,
          addressEstimate: isWithinRadius
            ? `${buildingLoc.buildingName} (Ước tính cách ~${distMeters}m)`
            : `Tọa độ ngoài phạm vi (Cách ${buildingLoc.buildingName} ~${distMeters}m)`,
        };
      }

      const hasPhoto = typeof photoUrl === 'string' && photoUrl.trim().length > 0;
      activeRecord.checkOut = serverIsoTime;
      activeRecord.checkOutPhotoUrl = hasPhoto ? photoUrl.trim() : null;
      activeRecord.checkOutGps = checkOutGps;
      activeRecord.checkOutNotes = typeof notes === 'string' ? notes.trim() : null;

      // Phân bổ thời gian làm việc chính xác: khoảng đến sớm (tối đa 15 phút trước giờ vào ca) chỉ mở quyền check-in, không cộng vào giờ công
      const actualCheckInDate = new Date(activeRecord.checkIn);
      let effectiveWorkStart = actualCheckInDate;
      let scheduledRegularHours: number | null = null;
      const checkoutShiftBounds = parseValidShiftBounds(activeRecord.shiftScheduled);
      if (checkoutShiftBounds && activeRecord.date) {
        const { scheduledStart, scheduledEnd } = parseShiftTimestamps(
          activeRecord.date,
          checkoutShiftBounds.startLabel,
          checkoutShiftBounds.endLabel
        );
        if (!isNaN(scheduledStart.getTime()) && actualCheckInDate.getTime() < scheduledStart.getTime()) {
          effectiveWorkStart = scheduledStart;
        }
        if (!isNaN(scheduledStart.getTime()) && !isNaN(scheduledEnd.getTime())) {
          const regStartMs = Math.max(actualCheckInDate.getTime(), scheduledStart.getTime());
          const regEndMs = Math.min(now.getTime(), scheduledEnd.getTime());
          const regMins = regEndMs > regStartMs ? Math.round((regEndMs - regStartMs) / 60000) : 0;
          scheduledRegularHours = Math.round((regMins / 60) * 100) / 100;
        }
      }
      const breakdown = calculateWorkHoursBreakdown(effectiveWorkStart, now);
      activeRecord.workMinutes = breakdown.totalMinutes;
      activeRecord.workHours = breakdown.totalHours;
      activeRecord.regularHours = scheduledRegularHours !== null ? scheduledRegularHours : breakdown.regularHours;
      activeRecord.nightHours = breakdown.nightHours;

      const checkoutAnomalies: string[] = [];
      if (!hasGps) {
        checkoutAnomalies.push('Không có GPS khi check-out');
      } else {
        if (!isWithinRadius) {
          checkoutAnomalies.push(`GPS check-out ngoài phạm vi (${checkOutGps?.distanceToBuildingMeters}m)`);
        }
        // So sánh trực tiếp giá trị thực accuracy > 100m trước khi làm tròn hiển thị
        if (rawCheckOutAccuracy !== null && rawCheckOutAccuracy > 100) {
          const displayAcc = Number.isInteger(rawCheckOutAccuracy)
            ? String(rawCheckOutAccuracy)
            : String(Math.round(rawCheckOutAccuracy * 10) / 10);
          checkoutAnomalies.push(`Độ chính xác GPS ra ca (check-out) kém (±${displayAcc}m > 100m), cần BMB đối soát`);
        }
      }

      if (!hasPhoto) {
        checkoutAnomalies.push('Thiếu ảnh chụp hiện trường check-out');
      }

      const regularBillableHours = scheduledRegularHours !== null ? scheduledRegularHours : activeRecord.workHours;
      if (checkoutAnomalies.length > 0) {
        activeRecord.verificationStatus = 'PENDING_REVIEW';
        const existingNotes = activeRecord.anomalyNotes ? `${activeRecord.anomalyNotes}; ` : '';
        activeRecord.anomalyNotes = `${existingNotes}${checkoutAnomalies.join('; ')}`;
        activeRecord.billableHours = regularBillableHours;
        activeRecord.disputedHours = activeRecord.workHours;
      } else {
        if (activeRecord.verificationStatus !== 'PENDING_REVIEW') {
          activeRecord.verificationStatus = 'VERIFIED';
          activeRecord.billableHours = regularBillableHours;
          activeRecord.disputedHours = 0;
        } else {
          activeRecord.billableHours = regularBillableHours;
          activeRecord.disputedHours = activeRecord.workHours;
        }
      }

      if (!activeRecord.auditLogs) activeRecord.auditLogs = [];
      activeRecord.auditLogs.push({
        action: checkoutAnomalies.length > 0 || activeRecord.verificationStatus === 'PENDING_REVIEW' ? 'SYSTEM_FLAG' : 'AUTO_VERIFY',
        performedById: techId,
        performedByName: activeRecord.techName,
        performedAt: serverIsoTime,
        note: `Check-out thành công. Tổng giờ: ${breakdown.totalHours}h (${breakdown.regularHours}h thường, ${breakdown.nightHours}h đêm).${checkoutAnomalies.length > 0 ? ` Ngoại lệ: ${checkoutAnomalies.join('; ')}` : ''}`,
      });

      const updatedSerializedMetadata = packAttendanceMetadata(activeRecord, activeRecord.anomalyNotes);

      const updated = await prisma.attendanceLog.update({
        where: { id: dbActive.id },
        data: {
          checkOut: now,
          workMinutes: breakdown.totalMinutes,
          workHours: breakdown.totalHours,
          anomalyNotes: updatedSerializedMetadata,
        },
      });

      console.log(`[ATTENDANCE] KTV ${activeRecord.techName} đã check-out lúc ${serverIsoTime}. Tổng thời gian: ${breakdown.totalHours}h (${activeRecord.verificationStatus})`);

      res.status(200).json({
        success: true,
        message: `Kết thúc ca thành công! Tổng thời gian làm việc: ${breakdown.totalHours} giờ (${breakdown.regularHours} giờ làm ban ngày, ${breakdown.nightHours} giờ làm ban đêm).`,
        attendance: unpackAttendanceLog(updated),
      });
    } catch (error) {
      console.error('Lỗi khi kết thúc ca:', error);
      res.status(500).json({ success: false, message: 'Lỗi máy chủ khi kết thúc ca.' });
    }
  }
);

// GET /api/payroll/my-attendance - KTV xem lịch sử chấm công của bản thân
router.get(
  '/my-attendance',
  authenticateJWT,
  authorizeRoles(Role.TECHNICIAN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const techId = req.user!.userId;
      const logs = await prisma.attendanceLog.findMany({
        where: { technicianId: techId },
        orderBy: { checkIn: 'desc' },
      });

      res.status(200).json({ success: true, logs: logs.map(unpackAttendanceLog) });
    } catch (error) {
      console.error('Lỗi khi tải lịch sử chấm công:', error);
      res.status(500).json({ success: false, message: 'Lỗi khi tải lịch sử chấm công.' });
    }
  }
);

// ============================================================================
// 2. YÊU CẦU TĂNG CA (OVERTIME) - CHỐNG GIAN LẬN & CHỒNG LẤN KHUNG GIỜ
// ============================================================================

// POST /api/payroll/overtime - KTV gửi yêu cầu tăng ca
router.post(
  '/overtime',
  authenticateJWT,
  authorizeRoles(Role.TECHNICIAN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const techId = req.user!.userId;
      const { fromTime, toTime, hours, reason, ticketId, date } = req.body || {};

      let validFrom = typeof fromTime === 'string' ? fromTime.trim() : '';
      let validTo = typeof toTime === 'string' ? toTime.trim() : '';
      let durationMinutes = 0;
      let finalHours = 0;

      if (validFrom && validTo) {
        const startM = timeToMinutes(validFrom);
        const endM = timeToMinutes(validTo);
        if (startM < 0 || endM < 0) {
          res.status(400).json({ success: false, message: 'Định dạng khung giờ không hợp lệ (HH:mm).' });
          return;
        }
        let diff = endM - startM;
        if (diff <= 0) diff += 24 * 60;
        durationMinutes = diff;
        finalHours = Math.round((diff / 60) * 100) / 100;
      } else {
        const numHours = Number(hours);
        if (isNaN(numHours) || numHours < 0.5 || numHours > 8) {
          res.status(400).json({ success: false, message: 'Số giờ tăng ca phải từ 0.5 đến 8 giờ theo quy định.' });
          return;
        }
        finalHours = numHours;
        durationMinutes = Math.round(numHours * 60);
        validFrom = '17:30';
        const endM = 17 * 60 + 30 + durationMinutes;
        validTo = `${String(Math.floor((endM / 60) % 24)).padStart(2, '0')}:${String(endM % 60).padStart(2, '0')}`;
      }

      if (finalHours < 0.5 || finalHours > 8) {
        res.status(400).json({ success: false, message: 'Mỗi phiên tăng ca phải từ 0.5 đến 8 giờ.' });
        return;
      }

      if (typeof reason !== 'string' || reason.trim().length < 5) {
        res.status(400).json({ success: false, message: 'Vui lòng nêu rõ lý do tăng ca (tối thiểu 5 ký tự).' });
        return;
      }

      const tech = await prisma.user.findUnique({
        where: { id: techId },
        select: { fullName: true },
      });

      const todayDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
        ? date
        : new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

      // Lấy danh sách OT trong ngày từ PostgreSQL
      const existingOts = await prisma.overtimeRequest.findMany({
        where: { technicianId: techId, date: todayDate, status: { not: 'REJECTED' } },
      });

      const startA = timeToMinutes(validFrom);
      let endA = timeToMinutes(validTo);
      if (endA <= startA) endA += 24 * 60;

      for (const existing of existingOts) {
        const startB = timeToMinutes(existing.fromTime || '17:30');
        let endB = timeToMinutes(existing.toTime || '19:30');
        if (endB <= startB) endB += 24 * 60;

        if (startA < endB && endA > startB) {
          res.status(409).json({
            success: false,
            message: `Khung giờ tăng ca (${validFrom} - ${validTo}) bị trùng hoặc chồng lấn với yêu cầu tăng ca khác (${existing.fromTime || '17:30'} - ${existing.toTime || '19:30'}) của bạn trong ngày ${todayDate}!`,
          });
          return;
        }
      }

      const dayExistingHours = existingOts.reduce((sum, o) => sum + Number(o.requestedHours), 0);
      if (dayExistingHours + finalHours > 8) {
        res.status(400).json({
          success: false,
          message: `Tổng số giờ tăng ca trong ngày (${dayExistingHours + finalHours}h) vượt quá định mức tối đa cho phép (8h/ngày).`,
        });
        return;
      }

      const linkedTicketId = ticketId ? String(ticketId).trim() : null;
      const data: Prisma.OvertimeRequestUncheckedCreateInput = {
        id: `ot-${Date.now()}`,
        technicianId: techId,
        technicianName: tech?.fullName || 'Kỹ thuật viên',
        date: todayDate,
        fromTime: validFrom,
        toTime: validTo,
          durationMinutes,
        requestedHours: finalHours,
        approvedHours: finalHours,
        reason: reason.trim(),
        ticketId: linkedTicketId,
        status: 'PENDING',
      };
      const created = linkedTicketId
        ? await withActiveIncidentTicket(linkedTicketId, (tx) => tx.overtimeRequest.create({ data }))
        : await prisma.overtimeRequest.create({ data });
      if (!created) {
        res.status(404).json({ success: false, message: 'Không tìm thấy sự cố.' });
        return;
      }

      console.log(`[OVERTIME] KTV ${created.technicianName} gửi yêu cầu OT: ${validFrom}-${validTo} (${finalHours}h) - Lý do: ${reason}`);

      res.status(201).json({
        success: true,
        message: 'Yêu cầu tăng ca đã được gửi tới Ban Quản Lý (BMB) để phê duyệt.',
        overtime: formatOvertime(created),
      });
    } catch (error) {
      console.error('Lỗi khi gửi yêu cầu tăng ca:', error);
      res.status(500).json({ success: false, message: 'Lỗi khi gửi yêu cầu tăng ca.' });
    }
  }
);

// GET /api/payroll/my-overtime - KTV xem danh sách yêu cầu tăng ca của mình
router.get(
  '/my-overtime',
  authenticateJWT,
  authorizeRoles(Role.TECHNICIAN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const techId = req.user!.userId;
      const ots = await prisma.overtimeRequest.findMany({
        where: { technicianId: techId },
        orderBy: { createdAt: 'desc' },
      });

      res.status(200).json({ success: true, overtimes: ots.map(formatOvertime) });
    } catch (error) {
      console.error('Lỗi khi tải danh sách tăng ca:', error);
      res.status(500).json({ success: false, message: 'Lỗi khi tải danh sách tăng ca.' });
    }
  }
);

// PATCH /api/payroll/my-overtime/:id/cancel - KTV hủy yêu cầu tăng ca khi chưa được duyệt (status === 'PENDING')
router.patch(
  '/my-overtime/:id/cancel',
  authenticateJWT,
  authorizeRoles(Role.TECHNICIAN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const techId = req.user!.userId;
      const otId = getParamAsString(req.params.id);

      const target = await prisma.overtimeRequest.findUnique({
        where: { id: otId },
      });
      if (!target) {
        res.status(404).json({ success: false, message: 'Không tìm thấy yêu cầu tăng ca.' });
        return;
      }
      if (target.technicianId !== techId) {
        res.status(403).json({ success: false, message: 'Bạn không có quyền thao tác trên yêu cầu tăng ca này.' });
        return;
      }
      if (target.status !== 'PENDING') {
        res.status(400).json({
          success: false,
          message: `Không thể hủy yêu cầu đã được xử lý (Trạng thái hiện tại: ${target.status}).`,
        });
        return;
      }

      const updated = await prisma.overtimeRequest.update({
        where: { id: otId },
        data: {
          status: 'CANCELLED',
          reviewNote: 'Kỹ thuật viên đã tự hủy yêu cầu tăng ca này.',
        },
      });

      console.log(`[OVERTIME] KTV (${req.user?.fullName}) đã HỦY yêu cầu tăng ca ${otId}`);

      res.status(200).json({
        success: true,
        message: 'Đã hủy yêu cầu tăng ca thành công.',
        overtime: formatOvertime(updated),
      });
    } catch (error) {
      console.error('Lỗi khi hủy yêu cầu tăng ca:', error);
      res.status(500).json({ success: false, message: 'Không thể hủy yêu cầu tăng ca.' });
    }
  }
);

// ============================================================================
// 3. TÍNH LƯƠNG & PHIẾU LƯƠNG CỦA KỸ THUẬT VIÊN (LƯƠNG CƠ BẢN 5.000.000 VNĐ / 180 GIỜ + THƯỞNG BMB)
// ============================================================================

// GET /api/payroll/my-salary - KTV xem phiếu lương & thống kê hiệu suất cá nhân minh bạch
router.get(
  '/my-salary',
  authenticateJWT,
  authorizeRoles(Role.TECHNICIAN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const techId = req.user!.userId;
      const targetMonth = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
        ? req.query.month
        : new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).slice(0, 7);

      // Các ca chấm công trong tháng từ PostgreSQL
      const dbLogs = await prisma.attendanceLog.findMany({
        where: { technicianId: techId, date: { startsWith: targetMonth } },
        orderBy: { checkIn: 'desc' },
      });
      const monthLogs = dbLogs.map(unpackAttendanceLog);

      // Tăng ca đã phê duyệt trong tháng
      const dbOts = await prisma.overtimeRequest.findMany({
        where: { technicianId: techId, status: 'APPROVED', date: { startsWith: targetMonth } },
      });
      const approvedOts = dbOts.map(formatOvertime);

      const bonusesMap = await getPayrollBonusesMap();
      const bonusRecord = bonusesMap[`${targetMonth}__${techId}`] || null;

      const adjustmentsMap = await getPayrollAdjustmentsMap();
      const techAdjustments = adjustmentsMap[`${targetMonth}__${techId}`] || [];

      const perfAndPay = await computeTechnicianMonthlyPerformance(
        techId,
        targetMonth,
        monthLogs,
        bonusRecord,
        approvedOts,
        techAdjustments
      );

      const { isLocked, lockRecord, lockDeadlineIso } = await checkAndEnsureMonthLockStatus(targetMonth);

      res.status(200).json({
        success: true,
        payroll: {
          month: targetMonth,
          baseSalary: perfAndPay.baseSalaryFixed,
          standardMonthlyHours: perfAndPay.standardMonthlyHoursFixed,
          hourlyRate: perfAndPay.hourlyRateFixed,
          otHourlyRate: perfAndPay.otHourlyRateFixed,
          otMultiplier: perfAndPay.otMultiplierFixed,
          validWorkHours: perfAndPay.validWorkHours,
          regularHours: perfAndPay.validRegularHours,
          regularPay: perfAndPay.regularSalary,
          hourlySalary: perfAndPay.regularSalary,
          validOtHours: perfAndPay.validOtHours,
          otPay: perfAndPay.otSalary,
          bmbBonus: perfAndPay.bmbBonus,
          bmbBonusNote: perfAndPay.bmbBonusNote,
          bmbBonusUpdatedBy: perfAndPay.bmbBonusUpdatedBy,
          bmbBonusUpdatedAt: perfAndPay.bmbBonusUpdatedAt,
          bmbBonusHistory: perfAndPay.bmbBonusHistory,
          adjustments: techAdjustments,
          netAdjustmentAmount: perfAndPay.netAdjustmentAmount,
          nightHours: 0,
          nightPay: 0,
          approvedOtHours: perfAndPay.validOtHours,
          standardAllowance: 0,
          disputedHours: perfAndPay.disputedHours,
          disputedPayEstimated: perfAndPay.disputedPayEstimated,
          deductions: 0,
          totalSalary: perfAndPay.totalSalary,
          isLocked,
          lockRecord,
          lockDeadlineIso,
          formulaDetail: perfAndPay.formulaDetail,
          overtimeDetails: approvedOts,
          attendanceLogsCount: monthLogs.length,
          verifiedShiftsCount: perfAndPay.performance.workHoursGroup.verifiedShiftsCount,
          disputedShiftsCount: perfAndPay.performance.workHoursGroup.disputedShiftsCount,
          performance: perfAndPay.performance,
        },
      });
    } catch (error) {
      console.error('Lỗi khi tải phiếu lương:', error);
      res.status(500).json({ success: false, message: 'Lỗi khi tải phiếu lương.' });
    }
  }
);

// POST /api/payroll/my-attendance/:id/explain - KTV gửi giải trình cho ca ngoại lệ
router.post(
  '/my-attendance/:id/explain',
  authenticateJWT,
  authorizeRoles(Role.TECHNICIAN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const attendanceId = getParamAsString(req.params.id);
      const { explanationText } = req.body || {};

      if (typeof explanationText !== 'string' || !explanationText.trim()) {
        res.status(400).json({ success: false, message: 'Vui lòng nhập nội dung giải trình.' });
        return;
      }

      const dbLog = await prisma.attendanceLog.findFirst({
        where: { id: attendanceId, technicianId: req.user!.userId },
      });

      if (!dbLog) {
        res.status(404).json({ success: false, message: 'Không tìm thấy ca chấm công của bạn.' });
        return;
      }

      const record = unpackAttendanceLog(dbLog);
      const nowIso = new Date().toISOString();
      record.explanationText = explanationText.trim();
      record.verificationStatus = 'PENDING_REVIEW';

      if (!record.auditLogs) record.auditLogs = [];
      record.auditLogs.push({
        action: 'TECH_EXPLAIN',
        performedById: req.user!.userId,
        performedByName: req.user!.fullName,
        performedAt: nowIso,
        note: `KTV giải trình: ${explanationText.trim()}`,
      });

      const updatedSerialized = packAttendanceMetadata(record, record.anomalyNotes);

      const updated = await prisma.attendanceLog.update({
        where: { id: dbLog.id },
        data: { anomalyNotes: updatedSerialized },
      });

      console.log(`[ATTENDANCE_EXPLAIN] KTV ${req.user!.fullName} đã gửi giải trình cho ca ${record.id}`);

      res.status(200).json({
        success: true,
        message: 'Đã gửi giải trình thành công. Vui lòng chờ Ban quản lý xét duyệt!',
        attendance: unpackAttendanceLog(updated),
      });
    } catch (error) {
      console.error('Lỗi gửi giải trình chấm công:', error);
      res.status(500).json({ success: false, message: 'Lỗi máy chủ khi gửi giải trình.' });
    }
  }
);

// POST /api/payroll/my-reconcile - KTV gửi yêu cầu đối soát / khiếu nại lương
router.post(
  '/my-reconcile',
  authenticateJWT,
  authorizeRoles(Role.TECHNICIAN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const techId = req.user!.userId;
      const { month, note } = req.body || {};
      if (typeof note !== 'string' || note.trim().length < 5) {
        res.status(400).json({ success: false, message: 'Vui lòng nhập nội dung đối soát (tối thiểu 5 ký tự).' });
        return;
      }

      const tech = await prisma.user.findUnique({ where: { id: techId }, select: { fullName: true } });
      const recs = await getReconcileRequests();

      const rec: ReconcileRequest = {
        id: `rec-${Date.now()}`,
        techId,
        techName: tech?.fullName || 'KTV',
        month: month || new Date().toISOString().slice(0, 7),
        note: note.trim(),
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      };

      recs.push(rec);
      await saveReconcileRequests(recs);

      console.log(`[AUDIT] KTV ${rec.techName} gửi yêu cầu đối soát lương tháng ${rec.month}: ${rec.note}`);

      res.status(201).json({
        success: true,
        message: 'Đã gửi yêu cầu đối soát tới Ban Quản Lý (BMB).',
        reconcile: rec,
      });
    } catch (error) {
      console.error('Lỗi khi gửi đối soát:', error);
      res.status(500).json({ success: false, message: 'Lỗi khi gửi đối soát.' });
    }
  }
);

// ============================================================================
// 4. BMB ADMIN: QUẢN LÝ CHẤM CÔNG, DUYỆT NGOẠI LỆ, BẢNG LƯƠNG & KHÓA SỔ
// ============================================================================

// GET /api/payroll/admin/attendance - BMB quản lý toàn bộ chấm công, lọc linh hoạt, GPS + Ảnh
router.get(
  '/admin/attendance',
  authenticateJWT,
  authorizeRoles(Role.BMB),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { date, month, techId, buildingBlock, status } = req.query as Record<string, string>;

      const where: any = {
        technician: { isActive: true },
      };
      if (date && typeof date === 'string' && date.trim()) {
        where.date = date.trim();
      } else if (month && typeof month === 'string' && month.trim()) {
        where.date = { startsWith: month.trim() };
      }
      if (techId && typeof techId === 'string' && techId !== 'ALL') {
        where.technicianId = techId.trim();
      }

      const [dbLogs, activeTechnicians] = await Promise.all([
        prisma.attendanceLog.findMany({
          where,
          orderBy: { checkIn: 'desc' },
        }),
        prisma.user.findMany({
          where: { role: Role.TECHNICIAN, isActive: true },
          select: { id: true, fullName: true, phone: true, shiftName: true, buildingBlock: true, isOnDuty: true },
        }),
      ]);

      let logs = dbLogs.map(unpackAttendanceLog);

      if (buildingBlock && typeof buildingBlock === 'string' && buildingBlock !== 'ALL') {
        logs = logs.filter((l) => (l.buildingBlock || 'Tòa S1').toUpperCase() === buildingBlock.trim().toUpperCase());
      }

      // Làm giàu thông tin đi sớm/trễ, về sớm/muộn, trạng thái GPS và giờ công hợp lệ
      let enrichedLogs = logs.map((log) => {
        const timing = enrichAttendanceShiftTiming(log);
        return {
          ...log,
          ...timing,
          checkInMapUrl: log.checkInGps
            ? `https://www.google.com/maps?q=${log.checkInGps.latitude},${log.checkInGps.longitude}`
            : null,
          checkOutMapUrl: log.checkOutGps
            ? `https://www.google.com/maps?q=${log.checkOutGps.latitude},${log.checkOutGps.longitude}`
            : null,
        };
      });

      // Tính toán 6 chỉ số KPI tổng quan phía trên (trước khi lọc status để tổng quan rõ ràng, hoặc trên tập dữ liệu hiện tại)
      const currentlyOnDutyCount = enrichedLogs.filter((l) => !l.checkOut).length;
      const completedShiftCount = enrichedLogs.filter((l) => Boolean(l.checkOut)).length;
      const lateCount = enrichedLogs.filter(
        (l) => l.punctualityStatus === 'LATE' || l.punctualityStatus === 'LATE_AND_EARLY' || (l.lateArrivalMinutes || 0) > 0
      ).length;
      const earlyLeaveCount = enrichedLogs.filter(
        (l) => l.punctualityStatus === 'EARLY_LEAVE' || l.punctualityStatus === 'LATE_AND_EARLY' || (l.earlyLeaveMinutes || 0) > 0
      ).length;
      const pendingReviewCount = enrichedLogs.filter(
        (l) => l.verificationStatus === 'PENDING_REVIEW' || l.verificationStatus === 'NEEDS_EXPLANATION'
      ).length;
      const verifiedCount = enrichedLogs.filter(
        (l) => l.verificationStatus === 'VERIFIED' || l.verificationStatus === 'APPROVED'
      ).length;

      // Xác định KTV chưa check-in hoặc nghỉ theo lịch trong ngày đang chọn (hoặc hôm nay)
      const targetDayForRoster =
        date && typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())
          ? date.trim()
          : new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

      const checkedInTechIdsOnTargetDay = new Set(
        enrichedLogs.filter((l) => l.date === targetDayForRoster).map((l) => l.techId)
      );

      let notCheckedInCount = 0;
      const technicianRosterStatus: Array<{
        techId: string;
        techName: string;
        techPhone: string | null;
        buildingBlock: string;
        date: string;
        shiftScheduled: string;
        rosterStatus: 'ON_DUTY' | 'COMPLETED' | 'NOT_STARTED' | 'ABSENT' | 'ON_LEAVE';
        rosterStatusLabel: string;
      }> = [];

      const nowVnMinutes = getVietnamMinutesOfDay(new Date());

      for (const tech of activeTechnicians) {
        if (techId && techId !== 'ALL' && tech.id !== techId.trim()) continue;
        if (
          buildingBlock &&
          buildingBlock !== 'ALL' &&
          (tech.buildingBlock || 'Tòa S1').toUpperCase() !== buildingBlock.trim().toUpperCase()
        ) {
          continue;
        }

        const techDayLog = enrichedLogs.find((l) => l.techId === tech.id && l.date === targetDayForRoster);
        const shiftStr = tech.shiftName || '07:00 - 15:00';
        if (techDayLog) {
          const rStatus = techDayLog.checkOut ? 'COMPLETED' : 'ON_DUTY';
          technicianRosterStatus.push({
            techId: tech.id,
            techName: tech.fullName,
            techPhone: tech.phone,
            buildingBlock: tech.buildingBlock || 'Tòa S1',
            date: targetDayForRoster,
            shiftScheduled: techDayLog.shiftScheduled || shiftStr,
            rosterStatus: rStatus,
            rosterStatusLabel: rStatus === 'ON_DUTY' ? 'Đang trực' : 'Đã kết thúc',
          });
        } else {
          const onLeave = await isTechOnApprovedLeaveDb(tech.id, targetDayForRoster);
          if (onLeave) {
            technicianRosterStatus.push({
              techId: tech.id,
              techName: tech.fullName,
              techPhone: tech.phone,
              buildingBlock: tech.buildingBlock || 'Tòa S1',
              date: targetDayForRoster,
              shiftScheduled: shiftStr,
              rosterStatus: 'ON_LEAVE',
              rosterStatusLabel: 'Nghỉ theo lịch',
            });
          } else {
            notCheckedInCount += 1;
            const shiftEndMin = timeToMinutes(shiftStr.split('-')[1]?.trim() || '15:00');
            const isPastShift = shiftEndMin > 0 && nowVnMinutes > shiftEndMin;
            technicianRosterStatus.push({
              techId: tech.id,
              techName: tech.fullName,
              techPhone: tech.phone,
              buildingBlock: tech.buildingBlock || 'Tòa S1',
              date: targetDayForRoster,
              shiftScheduled: shiftStr,
              rosterStatus: isPastShift ? 'ABSENT' : 'NOT_STARTED',
              rosterStatusLabel: isPastShift ? 'Vắng mặt theo lịch' : 'Chưa bắt đầu',
            });
          }
        }
      }

      // Áp dụng bộ lọc trạng thái cho danh sách hiển thị
      if (status && typeof status === 'string' && status !== 'ALL') {
        const s = status.trim().toUpperCase();
        if (s === 'VERIFIED') {
          enrichedLogs = enrichedLogs.filter((l) => l.verificationStatus === 'VERIFIED' || l.verificationStatus === 'APPROVED');
        } else if (s === 'PENDING_REVIEW') {
          enrichedLogs = enrichedLogs.filter((l) => l.verificationStatus === 'PENDING_REVIEW' || l.verificationStatus === 'NEEDS_EXPLANATION');
        } else if (s === 'ON_DUTY') {
          enrichedLogs = enrichedLogs.filter((l) => !l.checkOut);
        } else if (s === 'COMPLETED') {
          enrichedLogs = enrichedLogs.filter((l) => Boolean(l.checkOut));
        } else if (s === 'LATE') {
          enrichedLogs = enrichedLogs.filter(
            (l) => l.punctualityStatus === 'LATE' || l.punctualityStatus === 'LATE_AND_EARLY' || (l.lateArrivalMinutes || 0) > 0
          );
        } else if (s === 'EARLY_LEAVE') {
          enrichedLogs = enrichedLogs.filter(
            (l) => l.punctualityStatus === 'EARLY_LEAVE' || l.punctualityStatus === 'LATE_AND_EARLY' || (l.earlyLeaveMinutes || 0) > 0
          );
        } else if (s === 'REJECTED') {
          enrichedLogs = enrichedLogs.filter((l) => l.verificationStatus === 'REJECTED');
        } else if (s === 'EXCEPTION') {
          enrichedLogs = enrichedLogs.filter((l) => Boolean(l.anomalyNotes) || !l.gpsValid);
        }
      }

      const anomalies: string[] = [];
      if (currentlyOnDutyCount > 0) {
        anomalies.push(`Có ${currentlyOnDutyCount} kỹ thuật viên đang trực (chưa check-out).`);
      }
      if (pendingReviewCount > 0) {
        anomalies.push(`Có ${pendingReviewCount} ca chấm công có ngoại lệ đang chờ BMB xem xét.`);
      }

      const totalBillableHours = Math.round(enrichedLogs.reduce((sum, l) => sum + (l.validWorkHours || 0), 0) * 100) / 100;
      const totalDisputedHours = Math.round(enrichedLogs.reduce((sum, l) => sum + (l.disputedHours || 0), 0) * 100) / 100;

      const cfg = await getPayrollConfig();

      res.status(200).json({
        success: true,
        totalLogs: enrichedLogs.length,
        currentlyOnDutyCount,
        completedShiftCount,
        verifiedCount,
        pendingReviewCount,
        lateCount,
        earlyLeaveCount,
        notCheckedInCount,
        totalBillableHours,
        totalDisputedHours,
        anomalies,
        buildingLocation: cfg.buildingLocation,
        attendanceLogs: enrichedLogs,
        technicianRosterStatus,
      });
    } catch (error) {
      console.error('Lỗi khi lấy dữ liệu chấm công BMB:', error);
      res.status(500).json({ success: false, message: 'Lỗi khi lấy dữ liệu chấm công.' });
    }
  }
);

// PATCH /api/payroll/admin/attendance/:id/review - BMB duyệt ngoại lệ / điều chỉnh chấm công KTV
router.patch(
  '/admin/attendance/:id/review',
  authenticateJWT,
  authorizeRoles(Role.BMB),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const attendanceId = getParamAsString(req.params.id);
      const { action, reviewNote, adjustedHours } = req.body || {};

      if (!['APPROVE', 'REJECT', 'REQUEST_EXPLANATION'].includes(action)) {
        res.status(400).json({
          success: false,
          message: 'Hành động duyệt không hợp lệ. Vui lòng chọn: APPROVE, REJECT, hoặc REQUEST_EXPLANATION.',
        });
        return;
      }

      if (typeof reviewNote !== 'string' || !reviewNote.trim()) {
        res.status(400).json({
          success: false,
          message: 'Bắt buộc nhập lý do hoặc phản hồi của BMB để lưu vết audit log.',
        });
        return;
      }

      const dbRecord = await prisma.attendanceLog.findUnique({
        where: { id: attendanceId },
      });
      if (!dbRecord) {
        res.status(404).json({ success: false, message: 'Không tìm thấy ca chấm công này.' });
        return;
      }

      const record = unpackAttendanceLog(dbRecord);
      const shiftMonth = record.date.slice(0, 7);
      const isLocked = Boolean(await prisma.monthlyPayrollLock.findUnique({ where: { month: shiftMonth } }));

      if (isLocked) {
        res.status(403).json({
          success: false,
          message: `Kỳ lương tháng ${shiftMonth} đã được khóa chính thức. Không thể sửa đổi hoặc phê duyệt ca này.`,
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const bmbName = req.user?.fullName || 'BMB Admin';
      const bmbId = req.user?.userId || 'bmb-id';

      if (!record.auditLogs) record.auditLogs = [];

      let finalBillable = record.workHours || 0;
      if (action === 'APPROVE') {
        record.verificationStatus = 'APPROVED';
        let parsedAdjusted: number | null = null;
        if (adjustedHours !== undefined && adjustedHours !== null && String(adjustedHours).trim() !== '') {
          const num = typeof adjustedHours === 'number' ? adjustedHours : parseFloat(String(adjustedHours).replace(',', '.'));
          if (!isNaN(num) && num >= 0 && num <= 24) {
            parsedAdjusted = Math.round(num * 100) / 100;
          }
        }
        finalBillable = parsedAdjusted !== null ? parsedAdjusted : (record.workHours || 0);
        record.billableHours = finalBillable;
        record.disputedHours = 0;
        record.reviewNote = reviewNote.trim();
        record.reviewedBy = bmbName;
        record.reviewedAt = nowIso;
        record.auditLogs.push({
          action: 'BMB_APPROVE',
          performedById: bmbId,
          performedByName: bmbName,
          performedAt: nowIso,
          note: reviewNote.trim(),
          adjustedHours: finalBillable,
        });
      } else if (action === 'REJECT') {
        record.verificationStatus = 'REJECTED';
        record.billableHours = 0;
        record.disputedHours = record.workHours || 0;
        record.reviewNote = reviewNote.trim();
        record.reviewedBy = bmbName;
        record.reviewedAt = nowIso;
        record.auditLogs.push({
          action: 'BMB_REJECT',
          performedById: bmbId,
          performedByName: bmbName,
          performedAt: nowIso,
          note: reviewNote.trim(),
          adjustedHours: 0,
        });
      } else if (action === 'REQUEST_EXPLANATION') {
        record.verificationStatus = 'NEEDS_EXPLANATION';
        record.reviewNote = reviewNote.trim();
        record.reviewedBy = bmbName;
        record.reviewedAt = nowIso;
        record.auditLogs.push({
          action: 'REQUEST_EXPLANATION',
          performedById: bmbId,
          performedByName: bmbName,
          performedAt: nowIso,
          note: reviewNote.trim(),
        });
      }

      const updatedSerialized = packAttendanceMetadata(record, record.anomalyNotes);

      const updated = await prisma.attendanceLog.update({
        where: { id: dbRecord.id },
        data: {
          workHours: action === 'APPROVE' ? finalBillable : dbRecord.workHours,
          anomalyNotes: updatedSerialized,
        },
      });

      console.log(`[AUDIT_LOG] BMB (${bmbName}) đã ${action} ca chấm công ${record.id} của KTV ${record.techName}. Ghi chú: ${reviewNote.trim()}`);

      res.status(200).json({
        success: true,
        message:
          action === 'APPROVE'
            ? `Đã phê duyệt chấp thuận ca chấm công (${record.billableHours}h được tính lương).`
            : action === 'REJECT'
            ? 'Đã từ chối ca chấm công này.'
            : 'Đã gửi yêu cầu giải trình đến Kỹ thuật viên.',
        attendance: unpackAttendanceLog(updated),
      });
    } catch (error) {
      console.error('Lỗi khi BMB duyệt chấm công:', error);
      res.status(500).json({ success: false, message: 'Lỗi máy chủ khi duyệt chấm công.' });
    }
  }
);

// GET /api/payroll/admin/overtime - BMB xem danh sách tăng ca
router.get(
  '/admin/overtime',
  authenticateJWT,
  authorizeRoles(Role.BMB),
  async (_req: AuthRequest, res: Response): Promise<void> => {
    try {
      const ots = await prisma.overtimeRequest.findMany({
        where: { technician: { isActive: true } },
        include: { technician: { select: { fullName: true } } },
        orderBy: { createdAt: 'desc' },
      });
      res.status(200).json({
        success: true,
        overtimeRequests: ots.map(formatOvertime),
      });
    } catch (error) {
      console.error('Lỗi khi lấy danh sách tăng ca:', error);
      res.status(500).json({ success: false, message: 'Lỗi khi lấy danh sách tăng ca.' });
    }
  }
);

// PATCH /api/payroll/admin/overtime/:id - BMB duyệt / từ chối / điều chỉnh tăng ca
router.patch(
  '/admin/overtime/:id',
  authenticateJWT,
  authorizeRoles(Role.BMB),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const otId = getParamAsString(req.params.id);
      const { status, approvedHours, reviewNote } = req.body || {};

      if (!['APPROVED', 'REJECTED'].includes(status)) {
        res.status(400).json({ success: false, message: 'Trạng thái duyệt phải là APPROVED hoặc REJECTED.' });
        return;
      }

      const target = await prisma.overtimeRequest.findUnique({
        where: { id: otId },
      });
      if (!target) {
        res.status(404).json({ success: false, message: 'Không tìm thấy yêu cầu tăng ca.' });
        return;
      }

      const reqH = Number(target.requestedHours);
      let appH = reqH;

      if (status === 'APPROVED') {
        if (approvedHours !== undefined) {
          const numApp = Number(approvedHours);
          if (isNaN(numApp) || numApp <= 0 || numApp > reqH) {
            res.status(400).json({
              success: false,
              message: `Số giờ duyệt (${approvedHours}h) không hợp lệ! Phải > 0 và không được vượt quá số giờ KTV đã đăng ký (${reqH}h).`,
            });
            return;
          }
          appH = Math.round(numApp * 100) / 100;
        }
      } else if (status === 'REJECTED') {
        if (!reviewNote || typeof reviewNote !== 'string' || reviewNote.trim().length < 5) {
          res.status(400).json({
            success: false,
            message: 'Bắt buộc nhập lý do từ chối yêu cầu tăng ca (tối thiểu 5 ký tự) để phục vụ kiểm toán và đối soát.',
          });
          return;
        }
        appH = 0;
      }

      const reviewerName = req.user?.fullName || 'BMB Admin';

      const updated = await prisma.overtimeRequest.update({
        where: { id: otId },
        data: {
          status,
          approvedHours: appH,
          reviewNote: typeof reviewNote === 'string' ? reviewNote.trim() : null,
          reviewedById: req.user!.userId,
          reviewedByName: reviewerName,
          reviewedAt: new Date(),
        },
      });

      console.log(`[AUDIT_LOG] BMB (${reviewerName} - ID: ${req.user?.userId}) đã ${status} yêu cầu tăng ca ${updated.id} của KTV ${updated.technicianName}. Giờ duyệt: ${appH}h.`);

      res.status(200).json({
        success: true,
        message: status === 'APPROVED'
          ? `Đã phê duyệt yêu cầu tăng ca (${appH} giờ).`
          : 'Đã từ chối yêu cầu tăng ca.',
        overtime: formatOvertime(updated),
      });
    } catch (error) {
      console.error('Lỗi khi duyệt tăng ca:', error);
      res.status(500).json({ success: false, message: 'Không thể duyệt tăng ca.' });
    }
  }
);

// GET /api/payroll/admin/summary - BMB xem bảng lương tổng hợp & thống kê hiệu suất 4 nhóm theo tháng
router.get(
  '/admin/summary',
  authenticateJWT,
  authorizeRoles(Role.BMB),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const targetMonth = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
        ? req.query.month
        : new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).slice(0, 7);

      const cfg = await getPayrollConfig();
      const {
        payrollList,
        totalRegularPayout,
        totalOtPayout,
        totalBonusPayout,
        totalAdjustmentPayout,
        totalPayout,
        totalPayoutBigInt,
      } = await computeMonthlyPayrollSummaryData(targetMonth);
      const { isLocked, lockRecord, lockDeadlineIso } = await checkAndEnsureMonthLockStatus(
        targetMonth,
        totalPayoutBigInt
      );
      const allReconciles = await getReconcileRequests();
      const monthReconciles = allReconciles.filter((r) => r.month === targetMonth);

      res.status(200).json({
        success: true,
        month: targetMonth,
        isLocked,
        lockRecord,
        lockDeadlineIso,
        baseSalaryFixed: FIXED_MONTHLY_BASE_SALARY,
        standardMonthlyHoursFixed: FIXED_STANDARD_MONTHLY_HOURS,
        hourlyRateFixed: Math.round(FIXED_HOURLY_RATE * 100) / 100,
        otHourlyRateFixed: Math.round(FIXED_OT_HOURLY_RATE * 100) / 100,
        otMultiplierFixed: FIXED_OT_MULTIPLIER,
        config: {
          ...cfg,
          baseSalaryDefault: FIXED_MONTHLY_BASE_SALARY,
          standardMonthlyHours: FIXED_STANDARD_MONTHLY_HOURS,
          hourlyRateDefault: Math.round(FIXED_HOURLY_RATE),
        },
        totalRegularPayout,
        totalOtPayout,
        totalBonusPayout,
        totalAdjustmentPayout,
        totalPayout,
        payrolls: payrollList,
        reconcileRequests: monthReconciles,
      });
    } catch (error) {
      console.error('Lỗi khi tính bảng lương BMB:', error);
      res.status(500).json({ success: false, message: 'Lỗi khi tính bảng lương.' });
    }
  }
);

// PATCH /api/payroll/admin/bonus - BMB nhập và lưu tiền thưởng thủ công cho từng KTV theo tháng
router.patch(
  '/admin/bonus',
  authenticateJWT,
  authorizeRoles(Role.BMB),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { techId, month, bonusAmount, note } = req.body || {};

      if (!techId || typeof techId !== 'string' || !techId.trim()) {
        res.status(400).json({ success: false, message: 'Thiếu mã kỹ thuật viên (techId).' });
        return;
      }

      const targetMonth =
        typeof month === 'string' && /^\d{4}-\d{2}$/.test(month.trim())
          ? month.trim()
          : new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).slice(0, 7);

      const parsedBonus = Number(bonusAmount);
      if (bonusAmount === undefined || bonusAmount === null || bonusAmount === '' || isNaN(parsedBonus) || !isFinite(parsedBonus)) {
        res.status(400).json({
          success: false,
          message: 'Tiền thưởng không hợp lệ. Vui lòng nhập số tiền hợp lệ (>= 0 VNĐ).',
        });
        return;
      }
      if (parsedBonus < 0) {
        res.status(400).json({
          success: false,
          message: 'Tiền thưởng không được là số âm.',
        });
        return;
      }
      if (parsedBonus > 100_000_000) {
        res.status(400).json({
          success: false,
          message: 'Tiền thưởng vượt quá hạn mức cho phép trong tháng (tối đa 100.000.000 VNĐ).',
        });
        return;
      }

      const { isLocked } = await checkAndEnsureMonthLockStatus(targetMonth);
      if (isLocked) {
        res.status(403).json({
          success: false,
          message: `Bảng lương tháng ${targetMonth} đã được khóa sổ. Để thêm hoặc sửa tiền thưởng cho kỳ đã khóa, vui lòng sử dụng tính năng Điều chỉnh lương đã khóa (Adjustment).`,
        });
        return;
      }

      const tech = await prisma.user.findFirst({
        where: { id: techId.trim(), role: Role.TECHNICIAN },
        select: { id: true, fullName: true },
      });
      if (!tech) {
        res.status(404).json({ success: false, message: 'Không tìm thấy kỹ thuật viên.' });
        return;
      }

      const cleanBonus = Math.round(parsedBonus);
      const cleanNote = typeof note === 'string' && note.trim()
        ? note.trim()
        : cleanBonus > 0
        ? 'Thưởng hiệu suất làm việc trong tháng do BMB xét duyệt'
        : 'Đặt lại mức thưởng 0 VNĐ';

      const nowIso = new Date().toISOString();
      const bmbId = req.user?.userId || 'bmb-admin';
      const bmbName = req.user?.fullName || 'Ban Quản Lý (BMB)';

      const bonusesMap = await getPayrollBonusesMap();
      const existing = bonusesMap[`${targetMonth}__${tech.id}`];
      const history: PayrollBonusHistoryItem[] = Array.isArray(existing?.history) ? [...existing.history] : [];
      history.unshift({
        bonusAmount: cleanBonus,
        note: cleanNote,
        updatedById: bmbId,
        updatedByName: bmbName,
        updatedAt: nowIso,
      });

      const updatedRecord: PayrollBonusRecord = {
        techId: tech.id,
        month: targetMonth,
        bonusAmount: cleanBonus,
        note: cleanNote,
        updatedById: bmbId,
        updatedByName: bmbName,
        updatedAt: nowIso,
        history: history.slice(0, 25),
      };

      await savePayrollBonusRecord(updatedRecord);

      console.log(
        `[AUDIT_BONUS] BMB (${bmbName}) đã cập nhật tiền thưởng tháng ${targetMonth} cho KTV ${tech.fullName}: ${cleanBonus.toLocaleString('vi-VN')} VNĐ. Ghi chú: ${cleanNote}`
      );

      // Gửi thông báo cho Kỹ thuật viên
      try {
        await prisma.notification.create({
          data: {
            userId: tech.id,
            type: NotificationType.STATUS_UPDATED,
            title: 'Khen thưởng hiệu suất làm việc',
            message: `Ban Quản Lý đã xét duyệt tiền thưởng tháng ${targetMonth}: +${cleanBonus.toLocaleString('vi-VN')} VNĐ. Ghi chú: ${cleanNote}`,
          },
        });
      } catch {}

      res.status(200).json({
        success: true,
        message: `Đã lưu tiền thưởng ${cleanBonus.toLocaleString('vi-VN')} VNĐ cho KTV ${tech.fullName} (Tháng ${targetMonth}).`,
        bonusRecord: updatedRecord,
      });
    } catch (error) {
      console.error('Lỗi khi lưu tiền thưởng KTV:', error);
      res.status(500).json({ success: false, message: 'Lỗi máy chủ khi lưu tiền thưởng.' });
    }
  }
);

// POST /api/payroll/admin/adjust-locked - BMB điều chỉnh lương cho kỳ đã khóa kèm lý do bắt buộc & lưu vết audit log
router.post(
  '/admin/adjust-locked',
  authenticateJWT,
  authorizeRoles(Role.BMB),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { techId, month, adjustmentType, deltaValue, reason } = req.body || {};

      if (!techId || typeof techId !== 'string' || !techId.trim()) {
        res.status(400).json({ success: false, message: 'Thiếu mã kỹ thuật viên (techId).' });
        return;
      }

      const targetMonth =
        typeof month === 'string' && /^\d{4}-\d{2}$/.test(month.trim())
          ? month.trim()
          : new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).slice(0, 7);

      const { isLocked } = await checkAndEnsureMonthLockStatus(targetMonth);
      if (!isLocked) {
        res.status(400).json({
          success: false,
          message: `Kỳ lương tháng ${targetMonth} hiện vẫn đang mở. Bạn có thể sử dụng chức năng Xét thưởng hoặc Duyệt chấm công trực tiếp thay vì điều chỉnh hồi tố.`,
        });
        return;
      }

      const validTypes = ['REGULAR_HOURS', 'OVERTIME_HOURS', 'BONUS', 'CORRECTION'];
      if (!validTypes.includes(adjustmentType)) {
        res.status(400).json({
          success: false,
          message: 'Loại điều chỉnh không hợp lệ. Vui lòng chọn: REGULAR_HOURS, OVERTIME_HOURS, BONUS, hoặc CORRECTION.',
        });
        return;
      }

      const numVal = Number(deltaValue);
      if (deltaValue === undefined || deltaValue === null || isNaN(numVal) || !isFinite(numVal)) {
        res.status(400).json({ success: false, message: 'Giá trị điều chỉnh không hợp lệ.' });
        return;
      }

      if (typeof reason !== 'string' || reason.trim().length < 5) {
        res.status(400).json({
          success: false,
          message: 'Bắt buộc nhập lý do điều chỉnh lương (tối thiểu 5 ký tự) để lưu vết kiểm toán và đối soát.',
        });
        return;
      }

      const tech = await prisma.user.findFirst({
        where: { id: techId.trim(), role: Role.TECHNICIAN },
        select: { id: true, fullName: true },
      });
      if (!tech) {
        res.status(404).json({ success: false, message: 'Không tìm thấy kỹ thuật viên.' });
        return;
      }

      let deltaAmount = 0;
      let typeLabel = '';
      if (adjustmentType === 'REGULAR_HOURS') {
        typeLabel = 'Giờ công thường';
        deltaAmount = Math.round(numVal * (FIXED_MONTHLY_BASE_SALARY / FIXED_STANDARD_MONTHLY_HOURS));
      } else if (adjustmentType === 'OVERTIME_HOURS') {
        typeLabel = 'Giờ tăng ca (150%)';
        deltaAmount = Math.round(numVal * ((FIXED_MONTHLY_BASE_SALARY * FIXED_OT_MULTIPLIER) / FIXED_STANDARD_MONTHLY_HOURS));
      } else if (adjustmentType === 'BONUS') {
        typeLabel = 'Tiền thưởng bổ sung';
        deltaAmount = Math.round(numVal);
      } else {
        typeLabel = 'Điều chỉnh sai lệch';
        deltaAmount = Math.round(numVal);
      }

      const bmbId = req.user?.userId || 'bmb-admin';
      const bmbName = req.user?.fullName || 'Ban Quản Lý (BMB)';
      const nowIso = new Date().toISOString();

      const adjustmentItem: PayrollAdjustmentItem = {
        id: `adj-${Date.now()}`,
        month: targetMonth,
        techId: tech.id,
        techName: tech.fullName,
        adjustmentType,
        adjustmentTypeLabel: typeLabel,
        deltaValue: numVal,
        deltaAmount,
        reason: reason.trim(),
        adjustedById: bmbId,
        adjustedByName: bmbName,
        adjustedAt: nowIso,
      };

      await savePayrollAdjustment(adjustmentItem);

      console.log(
        `[AUDIT_ADJUSTMENT] BMB (${bmbName}) đã ĐIỀU CHỈNH LƯƠNG tháng ${targetMonth} cho KTV ${tech.fullName}: ${typeLabel} (${numVal}) -> Chênh lệch: ${deltaAmount.toLocaleString('vi-VN')} VNĐ. Lý do: ${reason.trim()}`
      );

      // Gửi thông báo cho Kỹ thuật viên
      try {
        await prisma.notification.create({
          data: {
            userId: tech.id,
            type: NotificationType.STATUS_UPDATED,
            title: `Điều chỉnh bảng lương tháng ${targetMonth}`,
            message: `Ban Quản Lý đã ghi nhận khoản điều chỉnh ${typeLabel}: ${deltaAmount >= 0 ? '+' : ''}${deltaAmount.toLocaleString('vi-VN')} VNĐ. Lý do: ${reason.trim()}`,
          },
        });
      } catch {}

      res.status(200).json({
        success: true,
        message: `Đã lưu điều chỉnh ${typeLabel} (${deltaAmount >= 0 ? '+' : ''}${deltaAmount.toLocaleString('vi-VN')} VNĐ) cho KTV ${tech.fullName}.`,
        adjustment: adjustmentItem,
      });
    } catch (error) {
      console.error('Lỗi khi điều chỉnh lương:', error);
      res.status(500).json({ success: false, message: 'Lỗi máy chủ khi điều chỉnh lương.' });
    }
  }
);

// POST /api/payroll/admin/lock-month - BMB khóa bảng lương tháng (Audit log)
router.post(
  '/admin/lock-month',
  authenticateJWT,
  authorizeRoles(Role.BMB),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { month } = req.body || {};
      const rawMonth = typeof month === 'string' ? month.trim() : '';
      if (rawMonth && !/^\d{4}-\d{2}$/.test(rawMonth)) {
        res.status(400).json({ success: false, message: 'Định dạng tháng không hợp lệ. Vui lòng sử dụng YYYY-MM.' });
        return;
      }
      const targetMonth = rawMonth || new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).slice(0, 7);

      const existing = await prisma.monthlyPayrollLock.findUnique({
        where: { month: targetMonth },
      });
      if (existing) {
        res.status(409).json({
          success: false,
          message: `Bảng lương tháng ${targetMonth} đã được khóa trước đó!`,
          lockRecord: serializePayrollLockRecord(existing),
        });
        return;
      }

      // Kiểm tra ranh giới thời gian: Kỳ lương chỉ được khóa sổ sau khi hết ngày cuối tháng (00:00:00 ngày 1 tháng sau)
      if (!isMonthEligibleForLock(targetMonth)) {
        const deadline = getMonthLockDeadline(targetMonth);
        res.status(400).json({
          success: false,
          message: `Kỳ lương tháng ${targetMonth} hiện đang diễn ra và chỉ có thể khóa sổ sau 00:00:00 ngày ${deadline.toLocaleDateString('vi-VN')} theo giờ Việt Nam.`,
        });
        return;
      }

      const { totalPayoutBigInt } = await computeMonthlyPayrollSummaryData(targetMonth);

      let lockRecord;
      try {
        lockRecord = await prisma.monthlyPayrollLock.create({
          data: {
            month: targetMonth,
            totalPayout: totalPayoutBigInt,
            lockedById: req.user!.userId,
            lockedByName: req.user?.fullName || 'BMB Admin',
            auditNote: `BMB (${req.user?.fullName}) đã KHÓA BẢNG LƯƠNG tháng ${targetMonth}`,
          },
        });
      } catch (createErr: any) {
        if (createErr instanceof Prisma.PrismaClientKnownRequestError && createErr.code === 'P2002') {
          const racedLock = await prisma.monthlyPayrollLock.findUnique({ where: { month: targetMonth } });
          res.status(409).json({
            success: false,
            message: `Bảng lương tháng ${targetMonth} đã được khóa trước đó!`,
            lockRecord: serializePayrollLockRecord(racedLock),
          });
          return;
        }
        throw createErr;
      }

      console.log(`[AUDIT_LOG] BMB (${req.user?.fullName}) đã KHÓA BẢNG LƯƠNG tháng ${targetMonth} lúc ${new Date().toISOString()}`);

      res.status(200).json({
        success: true,
        message: `Đã khóa bảng lương tháng ${targetMonth} thành công. Mọi điều chỉnh từ nay được ghi nhận qua mục Điều chỉnh lương đã khóa.`,
        lockRecord: serializePayrollLockRecord(lockRecord),
      });
    } catch (error) {
      console.error('Lỗi khi khóa bảng lương:', error);
      res.status(500).json({ success: false, message: 'Lỗi khi khóa bảng lương.' });
    }
  }
);

// PATCH /api/payroll/admin/config - BMB cấu hình mức lương & hệ số tăng ca
router.patch(
  '/admin/config',
  authenticateJWT,
  authorizeRoles(Role.BMB),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { baseSalaryDefault, standardMonthlyHours, otMultiplierNormal, otMultiplierWeekend, standardAllowance } = req.body || {};
      const cfg = await getPayrollConfig();

      if (typeof baseSalaryDefault === 'number' && baseSalaryDefault > 0) {
        cfg.baseSalaryDefault = baseSalaryDefault;
      }
      if (typeof standardMonthlyHours === 'number' && standardMonthlyHours > 0) {
        cfg.standardMonthlyHours = standardMonthlyHours;
      }
      if (typeof otMultiplierNormal === 'number' && otMultiplierNormal > 0) {
        cfg.otMultiplierNormal = otMultiplierNormal;
      }
      if (typeof otMultiplierWeekend === 'number' && otMultiplierWeekend > 0) {
        cfg.otMultiplierWeekend = otMultiplierWeekend;
      }
      if (typeof standardAllowance === 'number' && standardAllowance >= 0) {
        cfg.standardAllowance = standardAllowance;
      }

      await prisma.systemSetting.upsert({
        where: { key: 'payroll_config' },
        create: { key: 'payroll_config', value: cfg as any },
        update: { value: cfg as any },
      });

      console.log(`[AUDIT] BMB (${req.user?.fullName}) đã cập nhật cấu hình lương:`, cfg);

      res.status(200).json({
        success: true,
        message: 'Đã cập nhật cấu hình lương và quy tắc tăng ca thành công.',
        config: cfg,
      });
    } catch (error) {
      console.error('Lỗi cập nhật cấu hình lương:', error);
      res.status(500).json({ success: false, message: 'Không thể cập nhật cấu hình lương.' });
    }
  }
);

export default router;
