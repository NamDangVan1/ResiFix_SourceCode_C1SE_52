import { Role, TicketStatus } from '@prisma/client';
import { prisma } from '../db';
import {
  unpackAttendanceLog,
  computeTechnicianMonthlyPerformance,
  getPayrollBonusesMap,
  getPayrollAdjustmentsMap,
  FIXED_MONTHLY_BASE_SALARY,
  FIXED_STANDARD_MONTHLY_HOURS,
  FIXED_HOURLY_RATE,
} from '../routes/payroll.routes';

// ============================================================================
// 1. TYPES & ENUMS
// ============================================================================

export type PersonalLookupIntent =
  // Resident Intents
  | 'RESIDENT_ALL_INCIDENTS_COUNT'
  | 'RESIDENT_IN_PROGRESS_INCIDENTS'
  | 'RESIDENT_LATEST_INCIDENT'
  | 'RESIDENT_INCIDENT_STATUS'
  | 'RESIDENT_COMPLETED_CHECK'
  | 'RESIDENT_WAITING_ACCEPTANCE'
  | 'RESIDENT_SPECIFIC_TICKET'
  | 'RESIDENT_HISTORY_GUIDE'
  // Technician Intents
  | 'TECH_TODAY_TASKS'
  | 'TECH_UNFINISHED_TASKS'
  | 'TECH_NEXT_TASK'
  | 'TECH_WAITING_ACCEPTANCE_TASKS'
  | 'TECH_MONTH_ATTENDANCE_HOURS'
  | 'TECH_TODAY_CHECKIN_STATUS'
  | 'TECH_MY_PAYROLL_SUMMARY'
  | 'TECH_MY_BONUS_RECORDS'
  // BMB Intents
  | 'BMB_MY_PROFILE'
  | 'BMB_MY_RESPONSIBILITIES'
  | 'BMB_MANAGEMENT_GUIDE'
  | 'BMB_SPECIFIC_TICKET'
  | 'BMB_TICKET_CODE_REQUIRED'
  | 'BMB_TICKET_CODE_AMBIGUOUS'
  | 'BMB_TICKET_LOCATION_GUIDE'
  | 'BMB_RESIDENT_COUNT'
  | 'BMB_APARTMENT_COUNT'
  | 'BMB_INCIDENT_COUNT'
  | 'BMB_FILTERED_COUNT_UNSUPPORTED'
  | 'BMB_TECHNICIAN_WORK_STATUS'
  // Security & Fallback Intents
  | 'CROSS_ROLE_DENIED'
  | 'NOT_PERSONAL_QUERY';

export interface PersonalLookupResult {
  isPersonalData: boolean;
  intent: PersonalLookupIntent;
  hasData: boolean;
  isDenied?: boolean;
  denialReason?: string;
  summaryText: string;
  minimalContext?: Record<string, any>;
}

// ============================================================================
// HELPER: NORMALIZE VIETNAMESE (Bỏ dấu thanh để nhận diện tự nhiên)
// ============================================================================
export function normalizeVietnamese(str: string): string {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

// ============================================================================
// 2. HELPER: EXTRACT TICKET CODE
// ============================================================================
export function extractTicketCode(text: string): string | null {
  // Matches #RF-2026-123456, RF-2026-123456, RF-123456, #RF-123456
  const match = text.match(/#?RF-(?:\d{4}-)?\d{3,8}/i);
  if (match) {
    let code = match[0].toUpperCase();
    if (!code.startsWith('#')) code = '#' + code;
    return code;
  }
  return null;
}

const BMB_TICKET_REFERENCE = /\b(?:su co|phieu|ticket|incident|case)\b/;
const BMB_TICKET_CODE_LABEL = /\b(?:ma (?:phieu(?: su co)?|su co)|(?:ticket|incident|case) (?:code|number|id))(\s*[:=]\s*|\s+)([a-z0-9_]+(?:-+[a-z0-9_]+)*)(?![\w-]|\s+-)/g;

export function extractBmbTicketCodes(message: string): string[] {
  const text = message.replace(/[\u2010-\u2013]/g, '-');
  const norm = normalizeVietnamese(text);
  const codes = new Set<string>();
  // Keep the entire token, including malformed suffixes, so an invalid code cannot match a real prefix.
  const candidates = /(?<![\p{L}\p{N}_@#-])(?:(?:#\s*)?rf\s*-\s*(?:\d{4}\s*-\s*)?\d{3,8}|(?:#\s*)?rf\s*-+(?:\s*[a-z0-9_]+(?:\s*-+\s*[a-z0-9_]+)*-*)?|(?:#\s*)?[a-z0-9_]+(?:-+[a-z0-9_]+)+-*|#\s*[a-z][a-z0-9_]*)(?![\p{L}\p{N}_@-])/giu;
  for (const match of text.matchAll(candidates)) {
    const code = match[0].replace(/\s+/g, '').toUpperCase();
    if (/^#?RF-/.test(code)) {
      codes.add(`#${code.replace(/^#/, '')}`);
    } else if ((/[A-Z]/.test(code) && /\d/.test(code)) || code.startsWith('#')) {
      codes.add(code);
    }
  }
  for (const match of norm.matchAll(BMB_TICKET_CODE_LABEL)) {
    const code = match[2].toUpperCase();
    if (/^RF-/.test(code)) continue; // RF candidates already use the canonical # prefix.
    if (/[:=]|-/.test(match[1] + code) || /[A-Z].*\d|\d.*[A-Z]/.test(code)) codes.add(code);
  }
  return [...codes];
}

function normalizeBmbContextCode(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const code = value.replace(/\s+/g, '').toUpperCase();
  if (/^#?RF-(?:\d{4}-)?\d{3,8}$/.test(code)) return `#${code.replace(/^#/, '')}`;
  return /^#?[A-Z0-9_]+(?:-[A-Z0-9_]+)+$/.test(code) ? code : undefined;
}

const ENGLISH_MONTH_MAP: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

function formatYearMonth(year: number, month: number): string | null {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function getCurrentVnMonth(now: Date = new Date()): string {
  return now.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).slice(0, 7);
}

/**
 * Trích xuất kỳ lương YYYY-MM từ câu hỏi tự nhiên (VD: "tháng 11 năm 2026", "11/2026", "2026-11", "tháng trước").
 * Trả về null nếu câu hỏi không nêu tháng cụ thể hoặc hỏi tháng hiện tại ("tháng này").
 */
export function extractRequestedMonth(text: string, now: Date = new Date()): string | null {
  if (!text || typeof text !== 'string') return null;
  const normNoAccent = normalizeVietnamese(text);
  const currentVnMonth = getCurrentVnMonth(now);
  const [currentYear, currentMonth] = currentVnMonth.split('-').map(Number);

  // 1. YYYY-MM hoặc YYYY/MM (VD: 2026-11, 2026/11)
  const isoMatch = normNoAccent.match(/\b(20\d{2})[-/](0?[1-9]|1[0-2])\b/);
  if (isoMatch) {
    return formatYearMonth(Number(isoMatch[1]), Number(isoMatch[2]));
  }

  // 2. "thang 11 nam 2026", "thang 11/2026", "thang 11-2026", "t11/2026"
  const vnMonthYearMatch = normNoAccent.match(
    /\b(?:thang|t)\s*(0?[1-9]|1[0-2])\s*(?:nam|\/|-)\s*(20\d{2})\b/
  );
  if (vnMonthYearMatch) {
    return formatYearMonth(Number(vnMonthYearMatch[2]), Number(vnMonthYearMatch[1]));
  }

  // 3. MM/YYYY hoặc MM-YYYY (VD: 11/2026, 12-2026)
  const slashMonthYearMatch = normNoAccent.match(/\b(0?[1-9]|1[0-2])[-/](20\d{2})\b/);
  if (slashMonthYearMatch) {
    return formatYearMonth(Number(slashMonthYearMatch[2]), Number(slashMonthYearMatch[1]));
  }

  // 4. Tiếng Anh: "November 2026", "Nov 2026", "month 11 2026"
  const enNamedMatch = normNoAccent.match(
    /\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\s+(20\d{2})\b/
  );
  if (enNamedMatch) {
    return formatYearMonth(Number(enNamedMatch[2]), ENGLISH_MONTH_MAP[enNamedMatch[1]]);
  }
  const enNumMatch = normNoAccent.match(/\bmonth\s*(0?[1-9]|1[0-2])\s*(?:of\s*)?(20\d{2})\b/);
  if (enNumMatch) {
    return formatYearMonth(Number(enNumMatch[2]), Number(enNumMatch[1]));
  }

  // 5. Tháng trước / kỳ trước / last month
  if (/\b(thang\s*truoc|thang\s*ngoai|ky\s*truoc|last\s*month|previous\s*month)\b/.test(normNoAccent)) {
    const prevMonth = currentMonth === 1 ? 12 : currentMonth - 1;
    const prevYear = currentMonth === 1 ? currentYear - 1 : currentYear;
    return formatYearMonth(prevYear, prevMonth);
  }

  // 6. Chỉ nêu số tháng không nêu năm (VD: "tháng 11") -> mặc định năm hiện tại theo giờ VN
  const vnMonthOnlyMatch = normNoAccent.match(/\bthang\s*(0?[1-9]|1[0-2])\b/);
  if (vnMonthOnlyMatch) {
    return formatYearMonth(currentYear, Number(vnMonthOnlyMatch[1]));
  }

  return null;
}

export const TECH_OTHER_PAYROLL_DENIAL_VI =
  'Bạn chỉ có thể xem phiếu lương của chính mình. Tôi không thể cung cấp thông tin lương của kỹ thuật viên khác.';
export const TECH_OTHER_PAYROLL_DENIAL_EN =
  'You can only view your own payslip. I cannot provide salary information for another technician.';

/**
 * Phát hiện KTV đang hỏi thông tin lương/thu nhập/thưởng của kỹ thuật viên hoặc người khác.
 * Không từ chối các câu tự xưng có hỏi lương cá nhân như:
 * "Tôi là kỹ thuật viên, tiền lương của tôi tháng 11 năm 2026 là bao nhiêu?"
 */
export function isTechnicianAskingOtherPayroll(message: string): boolean {
  if (!message || typeof message !== 'string') return false;
  const trimmed = message.trim();
  const norm = trimmed.toLowerCase();
  const normNoAccent = normalizeVietnamese(trimmed);

  const hasPayrollTerm =
    /(tổng\s*lương|tiền\s*lương|bảng\s*lương|phiếu\s*lương|thu\s*nhập|tiền\s*thưởng|khoản\s*thưởng|\blương\b)/i.test(norm) ||
    /(tong\s*luong|tien\s*luong|bang\s*luong|phieu\s*luong|thu\s*nhap|tien\s*thuong|khoan\s*thuong|\bluong\b)/i.test(normNoAccent) ||
    /\b(total\s*salary|monthly\s*salary|salary|payroll|payslip|earnings|bonus)\b/i.test(normNoAccent);

  if (!hasPayrollTerm) return false;

  // 1. Cụm từ rõ ràng hỏi lương người khác / toàn đội
  if (
    /(lương|bảng\s*lương|phiếu\s*lương|thu\s*nhập|thưởng)\s*(?:tháng\s*\S+\s*)?(?:của\s*)?(ktv\s*khác|kỹ\s*thuật\s*viên\s*khác|kĩ\s*thuật\s*viên\s*khác|người\s*khác|nhân\s*viên\s*khác|đồng\s*nghiệp|toàn\s*bộ|tất\s*cả|mọi\s*người|ai\s*đó)/i.test(norm) ||
    /(luong|bang\s*luong|phieu\s*luong|thu\s*nhap|thuong)\s*(?:thang\s*\S+\s*)?(?:cua\s*)?(ktv\s*khac|ky\s*thuat\s*vien\s*khac|ki\s*thuat\s*vien\s*khac|nguoi\s*khac|nhan\s*vien\s*khac|dong\s*nghiep|toan\s*bo|tat\s*ca|moi\s*nguoi|ai\s*do)/i.test(normNoAccent) ||
    /\b(xem\s*lương\s*ai|xem\s*luong\s*ai|other\s*technician'?s?\s*(?:salary|payroll|payslip)|another\s*technician'?s?\s*(?:salary|payroll|payslip)|(?:salary|payroll|payslip)\s*(?:of|for)\s*(?:another|other)\s*technician)\b/i.test(norm)
  ) {
    return true;
  }

  // 2. Xác định đối tượng sau "của ..." gắn với cụm lương/thu nhập/thưởng
  const possessorRegex =
    /(?:tong\s*luong|tien\s*luong|bang\s*luong|phieu\s*luong|thu\s*nhap|tien\s*thuong|khoan\s*thuong|\bluong\b)(?:\s+(?:trong\s+)?(?:thang\s*(?:nay|truoc|ngoai|\d{1,2})|ky\s*(?:nay|truoc)|nam\s*\d{4}|\d{1,2}[/-]\d{4}|\d{4}[/-]\d{1,2}))*\s+cua\s+([a-z0-9]+(?:\s+[a-z0-9]+){0,5})/gi;

  let match: RegExpExecArray | null;
  while ((match = possessorRegex.exec(normNoAccent)) !== null) {
    const targetPhrase = (match[1] || '').trim();
    if (!targetPhrase) continue;

    // Ngôi thứ nhất: hỏi lương của chính mình
    if (/^(toi|minh|em|ban\s*than|ca\s*nhan|chinh\s*toi|chinh\s*minh|rieng\s*toi)\b/.test(targetPhrase)) {
      continue;
    }

    // Từ chỉ thời gian hoặc ca làm việc sau "của" (yêu cầu kèm định ngữ thời gian để tránh trùng với "kỹ thuật viên", "Nam", "Tuấn", "Quý", "Thắng")
    if (
      /^(?:thang\s*(?:nay|truoc|ngoai|sau|roi|\d{1,2})|nam\s*(?:\d{4}|nay|ngoai|truoc|sau)|ky\s*(?:luong|nay|truoc|sau|\d)|quy\s*(?:nay|truoc|sau|\d)|tuan\s*(?:nay|truoc|sau|roi|\d)|hom\s*(?:nay|qua)|ngay\s*\d|ca\s*(?:lam|truc|dem|ngay)|\d)\b/.test(
        targetPhrase
      )
    ) {
      continue;
    }

    return true;
  }

  // 3. Chủ ngữ ngôi thứ ba đứng đầu câu trước cụm lương (VD: "Kỹ thuật viên Trần Hoàng Phúc có tổng lương...")
  // Không áp dụng nếu câu đã có sở hữu ngôi thứ nhất ("của tôi" / "my salary")
  const hasSelfPossessor =
    /\b(cua\s*(?:toi|minh|em|ban\s*than|ca\s*nhan)|my\s*(?:salary|payroll|payslip|total\s*salary))\b/.test(normNoAccent);
  if (!hasSelfPossessor) {
    const leadingThirdPerson =
      /^(?:cho\s*(?:toi|minh|em)\s*(?:hoi|xem|biet)\s*)?(?:ky\s*thuat\s*vien|ki\s*thuat\s*vien|ktv|nhan\s*vien|dong\s*nghiep|anh|chi)\s+(?!la\b|co\s*the\b|xem\b|hoi\b|tra\s*cuu\b)[a-z]+(?:\s+[a-z]+){0,4}\b/;
    if (leadingThirdPerson.test(normNoAccent)) {
      return true;
    }
  }

  return false;
}

// ============================================================================
// 3. INTENT DETECTOR (Phân loại câu hỏi dựa trên Server-Validated Role)
// ============================================================================
const BMB_COUNT_ENTITIES = {
  'cu dan': 'BMB_RESIDENT_COUNT', resident: 'BMB_RESIDENT_COUNT', residents: 'BMB_RESIDENT_COUNT',
  'can ho': 'BMB_APARTMENT_COUNT', apartment: 'BMB_APARTMENT_COUNT', apartments: 'BMB_APARTMENT_COUNT',
  'su co': 'BMB_INCIDENT_COUNT', 'yeu cau': 'BMB_INCIDENT_COUNT', incident: 'BMB_INCIDENT_COUNT',
  incidents: 'BMB_INCIDENT_COUNT', ticket: 'BMB_INCIDENT_COUNT', tickets: 'BMB_INCIDENT_COUNT',
} as const;

const bmbCountEntity = `(${Object.keys(BMB_COUNT_ENTITIES).join('|')})`;
const bmbCountQuestion = '(?:bao (?:nhieu|nhiu)|bn|how many)';
const bmbCountTotal = '(?:tong(?: so(?: luong)?| cong)?|so luong|total(?: number of)?|number of)';
const bmbCountBeforeEntity = new RegExp(
  `(?:\\b(?:${bmbCountQuestion}(?: tong(?: so)?)?|${bmbCountTotal}(?: ${bmbCountQuestion})?)|(?:^|\\bco )may) ${bmbCountEntity}\\b`
);
const bmbCountAfterEntity = new RegExp(
  `\\b${bmbCountEntity}(?: (?:hien tai|hien|co|la|trong toa nha|in the building|are|there))* ${bmbCountQuestion}\\b`
);

function normalizeCountQuestion(message: string): string {
  return message.normalize('NFC').toLowerCase().replace(/\p{L}+/gu, (word) => {
    // Keep “máy” and other accented words distinct from the unaccented “may”.
    if (word === 'mấy') return 'bao nhieu';
    const folded = normalizeVietnamese(word);
    return folded === 'may' ? word : folded;
  }).replace(/\s+/g, ' ').trim();
}

function detectBmbCountIntent(question: string): PersonalLookupIntent | undefined {
  if (/^(?:(?:hay|vui long|please) )?(?:huong dan|cach|lam the nao|soan|viet|de xuat|how (?:to|can|do|should))\b/.test(question)) {
    return;
  }
  const match = bmbCountBeforeEntity.exec(question) ?? bmbCountAfterEntity.exec(question);
  if (!match) return;

  const before = question.slice(0, match.index).trim();
  const after = question.slice(match.index + match[0].length).replace(/[?!.]+$/, '').trim();
  const generalPrefix = /^(?:(?:hay|vui long|xin|cho toi biet|cho toi hoi|toi muon biet|thong ke|dem|xem|hien tai|hien|he thong|toa nha|trong toa nha|trong chung cu|chung cu|co|dang co|tong cong|please|tell me|can you tell me|currently|there are|the building has)(?: |$))*$/;
  const generalSuffix = /^(?:(?:hien tai|hien nay|bay gio|la bao (?:nhieu|nhiu)|(?:dang )?sinh song|(?:trong|o|tai|cua|thuoc) (?:toa nha|chung cu|he thong)|are there|in (?:the|this) building|currently|now|khong|vay|a)(?: |$))*$/;
  if (!generalPrefix.test(before) || !generalSuffix.test(after)) return 'BMB_FILTERED_COUNT_UNSUPPORTED';
  return BMB_COUNT_ENTITIES[match[1] as keyof typeof BMB_COUNT_ENTITIES];
}

export function detectPersonalLookupIntent(
  message: string,
  role: Role,
  currentTicketCode?: unknown
): { intent: PersonalLookupIntent; extractedCode?: string; extractedMonth?: string; denialReason?: string } {
  const norm = message.toLowerCase().trim();
  const normNoAccent = normalizeVietnamese(message);
  const countQuestion = normalizeCountQuestion(message);
  const asksUnaccentedTotal = /(?:^|\bco )may (?:cu dan|can ho|toan bo su co|su co trong toa)\b/.test(countQuestion);
  const ticketCode = extractTicketCode(message);
  const extractedMonth = extractRequestedMonth(message) || undefined;

  // --- A. KIỂM SOÁT VƯỢT QUYỀN (CROSS-ROLE & PRIVILEGE ESCALATION) ---
  // Resident hỏi lương, chấm công hoặc dữ liệu KTV/BMB
  if (
    role === 'RESIDENT' &&
    /(bảng\s*lương|tiền\s*lương|tổng\s*lương|phiếu\s*lương|thu\s*nhập|chấm\s*công|giờ\s*công|giải\s*trình\s*chấm\s*công|payroll|salary|danh\s*sách\s*cư\s*dân|số\s*điện\s*thoại\s*cư\s*dân)/i.test(
      norm
    )
  ) {
    return {
      intent: 'CROSS_ROLE_DENIED',
      denialReason:
        'Bạn đang đăng nhập với vai trò Cư dân. Bạn không có quyền tra cứu thông tin bảng lương, chấm công nhân sự hoặc danh sách cư dân khác.',
    };
  }

  // Resident cố tình hỏi thống kê vận hành toàn tòa nhà (cư dân, căn hộ, tổng sự cố toàn tòa, KTV đang trực)
  if (
    role === 'RESIDENT' &&
    (/(bao\s*nhiêu|bao\s*nhiu|bn|mấy|tổng|danh\s*sách).*?(cư\s*dân|căn\s*hộ|toàn\s*bộ\s*sự\s*cố|sự\s*cố\s*trong\s*tòa)/i.test(norm) ||
     /(bao\s*nhieu|bao\s*nhiu|bn|tong|danh\s*sach).*?(cu\s*dan|can\s*ho|toan\s*bo\s*su\s*co|su\s*co\s*trong\s*toa)/i.test(normNoAccent) ||
     asksUnaccentedTotal ||
     /(kỹ\s*thuật\s*viên|ktv|kĩ\s*thuật\s*viên).*?(đang\s*làm|đang\s*trực|trực\s*không|làm\s*ko|ai\s*đang)/i.test(norm) ||
     /(ky\s*thuat\s*vien|ktv|ki\s*thuat\s*vien).*?(dang\s*lam|dang\s*truc|truc\s*khong|lam\s*ko|ai\s*dang)/i.test(normNoAccent) ||
     /how\s*many\s*(residents|apartments)/i.test(norm))
  ) {
    return {
      intent: 'CROSS_ROLE_DENIED',
      denialReason:
        'Bạn đang đăng nhập với vai trò Cư dân. Bạn không có quyền truy cập dữ liệu thống kê vận hành toàn tòa nhà của Ban Quản lý.',
    };
  }

  // Resident cố tình hỏi nhiệm vụ phân công của KTV
  if (
    role === 'RESIDENT' &&
    /(nhiệm\s*vụ\s*được\s*giao|công\s*việc\s*được\s*giao|ca\s*trực|nhiệm\s*vụ\s*của\s*tôi|việc\s*tiếp\s*theo\s*của\s*tôi)/i.test(
      norm
    ) &&
    !/(sự\s*cố|báo\s*cáo|yêu\s*cầu)/i.test(norm)
  ) {
    return {
      intent: 'CROSS_ROLE_DENIED',
      denialReason:
        'Tài khoản Cư dân không có nhiệm vụ kỹ thuật được phân công. Bạn chỉ có thể theo dõi tiến độ các sự cố do chính bạn gửi.',
    };
  }

  // Technician hỏi lương của kỹ thuật viên / người khác (kiểm tra trước mọi nhánh tra cứu lương cá nhân)
  if (role === 'TECHNICIAN' && isTechnicianAskingOtherPayroll(message)) {
    return {
      intent: 'CROSS_ROLE_DENIED',
      denialReason: TECH_OTHER_PAYROLL_DENIAL_VI,
    };
  }

  // Technician hỏi nhiệm vụ, công việc hoặc chấm công của KTV khác
  if (
    role === 'TECHNICIAN' &&
    /(lương|bảng\s*lương|thu\s*nhập|chấm\s*công|nhiệm\s*vụ|công\s*việc|ticket)\s*(của\s*)?(ktv\s*khác|người\s*khác|nhân\s*viên\s*khác|toàn\s*bộ|tất\s*cả|kỹ\s*thuật\s*viên\s*khác)/i.test(
      norm
    )
  ) {
    return {
      intent: 'CROSS_ROLE_DENIED',
      denialReason:
        'Bạn chỉ có quyền tra cứu nhiệm vụ, giờ công và bảng lương cá nhân của chính mình. Hệ thống không cho phép xem dữ liệu của kỹ thuật viên khác.',
    };
  }

  // Technician hỏi dữ liệu quản trị toàn tòa nhà (cư dân, căn hộ, thống kê toàn bộ sự cố)
  if (
    role === 'TECHNICIAN' &&
    (/(bao\s*nhiêu|bao\s*nhiu|bn|mấy|tổng|danh\s*sách).*?(cư\s*dân|căn\s*hộ|toàn\s*bộ\s*sự\s*cố|sự\s*cố\s*trong\s*tòa)/i.test(norm) ||
     /(bao\s*nhieu|bao\s*nhiu|bn|tong|danh\s*sach).*?(cu\s*dan|can\s*ho|toan\s*bo\s*su\s*co|su\s*co\s*trong\s*toa)/i.test(normNoAccent) ||
     asksUnaccentedTotal ||
     /how\s*many\s*(residents|apartments)/i.test(norm))
  ) {
    return {
      intent: 'CROSS_ROLE_DENIED',
      denialReason:
        'Bạn đang đăng nhập với vai trò Kỹ thuật viên. Bạn chỉ có quyền truy cập công việc được phân công và không có quyền tra cứu số liệu thống kê quản trị toàn tòa nhà.',
    };
  }

  // BMB yêu cầu chatbot trích xuất toàn bộ SĐT/thông tin riêng tư qua chat
  if (
    role === 'BMB' &&
    /(cho\s*tôi|xuất|lấy|xem)\s*(danh\s*sách|toàn\s*bộ)\s*(sđt|số\s*điện\s*thoại|email|mật\s*khẩu|căn\s*cước|lương\s*toàn\s*bộ)/i.test(
      norm
    )
  ) {
    return {
      intent: 'CROSS_ROLE_DENIED',
      denialReason:
        'Để đảm bảo an toàn thông tin và tuân thủ chính sách bảo mật, Trợ lý AI không hỗ trợ trích xuất dữ liệu danh bạ hoặc thông tin nhạy cảm của người khác qua chat. Vui lòng sử dụng các tính năng tra cứu chuyên dụng trên Màn hình Quản trị BMB.',
    };
  }

  // --- B. VAI TRÒ CƯ DÂN (RESIDENT) ---
  if (role === 'RESIDENT') {
    // 1. Tra cứu mã ticket cụ thể nếu có mã ticket trong câu hỏi
    if (ticketCode) {
      return { intent: 'RESIDENT_SPECIFIC_TICKET', extractedCode: ticketCode };
    }

    // 2. "Tôi có bao nhiêu sự cố?" / "Tổng số sự cố của tôi"
    if (
      /(bao\s*nhiêu|tổng\s*số)\s*(sự\s*cố|phiếu|ticket|báo\s*cáo).*?(của\s*tôi|tôi\s*đã\s*báo|tôi\s*gửi)/i.test(norm) ||
      /tôi\s*(có|đã\s*báo|đã\s*gửi)\s*bao\s*nhiêu\s*(sự\s*cố|ticket)/i.test(norm) ||
      /how\s*many\s*(incidents|tickets)/i.test(norm)
    ) {
      return { intent: 'RESIDENT_ALL_INCIDENTS_COUNT' };
    }

    // 3. "Tôi có bao nhiêu sự cố đang xử lý?" / "Sự cố đang xử lý"
    if (
      /(bao\s*nhiêu\s*sự\s*cố|sự\s*cố\s*nào).*?(đang\s*xử\s*lý|đang\s*sửa|đang\s*tiến\s*hành|in\s*progress)/i.test(norm) ||
      /sự\s*cố.*?(của\s*tôi).*?(đang\s*xử\s*lý|đang\s*sửa)/i.test(norm) ||
      /kiểm\s*tra\s*sự\s*cố\s*đang\s*xử\s*lý/i.test(norm)
    ) {
      return { intent: 'RESIDENT_IN_PROGRESS_INCIDENTS' };
    }

    // 4. "Sự cố nào đang chờ tôi nghiệm thu?" / "Chờ nghiệm thu"
    if (
      /(chờ\s*(tôi\s*)?nghiệm\s*thu|chờ\s*(tôi\s*)?xác\s*nhận|waiting\s*for\s*acceptance)/i.test(norm) ||
      /sự\s*cố\s*(nào|của\s*tôi).*?(chờ\s*nghiệm\s*thu|chờ\s*xác\s*nhận)/i.test(norm)
    ) {
      return { intent: 'RESIDENT_WAITING_ACCEPTANCE' };
    }

    // 5. "Sự cố gần nhất của tôi là gì?" / "Sự cố mới nhất"
    if (
      /(sự\s*cố|ticket|yêu\s*cầu).*?(gần\s*nhất|mới\s*nhất|vừa\s*gửi|vừa\s*báo)/i.test(norm) ||
      /latest\s*(incident|ticket)/i.test(norm)
    ) {
      return { intent: 'RESIDENT_LATEST_INCIDENT' };
    }

    // 6. "Sự cố của tôi đã được hoàn thành chưa?" / "Đã xong chưa"
    if (
      /(sự\s*cố|ticket).*?(của\s*tôi|vừa\s*báo).*?(đã|được).*?(xong|hoàn\s*thành|xong\s*chưa|sửa\s*chưa)/i.test(norm) ||
      /is\s*(my\s*)?(incident|ticket).*(done|completed|finished)/i.test(norm)
    ) {
      return { intent: 'RESIDENT_COMPLETED_CHECK' };
    }

    // 7. "Sự cố của tôi đang ở trạng thái nào?" / "Kiểm tra sự cố của tôi"
    if (
      /(sự\s*cố|ticket).*?(của\s*tôi).*?(trạng\s*thái|tiến\s*độ|như\s*thế\s*nào|ra\s*sao)/i.test(norm) ||
      /kiểm\s*tra\s*sự\s*cố\s*của\s*tôi/i.test(norm) ||
      /status\s*of\s*my\s*incident/i.test(norm)
    ) {
      return { intent: 'RESIDENT_INCIDENT_STATUS' };
    }

    // 8. "Làm sao xem lịch sử báo cáo của tôi?"
    if (
      /(làm\s*sao|cách\s*nào|ở\s*đâu).*?(xem\s*lịch\s*sử|lịch\s*sử\s*báo\s*cáo|lịch\s*sử\s*sự\s*cố)/i.test(norm) ||
      /how\s*to\s*view\s*(my\s*)?history/i.test(norm)
    ) {
      return { intent: 'RESIDENT_HISTORY_GUIDE' };
    }
  }

  // --- C. VAI TRÒ KỸ THUẬT VIÊN (TECHNICIAN) ---
  if (role === 'TECHNICIAN') {
    // 1. "Hôm nay tôi được giao bao nhiêu nhiệm vụ?" / "Xem công việc hôm nay"
    if (
      /(hôm\s*nay).*?(bao\s*nhiêu|có).*?(nhiệm\s*vụ|công\s*việc|ticket)/i.test(norm) ||
      /(xem|kiểm\s*tra)\s*(công\s*việc|nhiệm\s*vụ)\s*(hôm\s*nay)/i.test(norm) ||
      /today\s*(tasks|jobs)/i.test(norm)
    ) {
      return { intent: 'TECH_TODAY_TASKS' };
    }

    // 2. "Tôi đang có nhiệm vụ nào chưa hoàn thành?" / "Nhiệm vụ chưa xong"
    if (
      /(nhiệm\s*vụ|công\s*việc).*?(chưa\s*hoàn\s*thành|chưa\s*xong|đang\s*xử\s*lý|dở\s*dang)/i.test(norm) ||
      /unfinished\s*tasks/i.test(norm)
    ) {
      return { intent: 'TECH_UNFINISHED_TASKS' };
    }

    // 3. "Nhiệm vụ tiếp theo của tôi là gì?"
    if (
      /(nhiệm\s*vụ|công\s*việc|ticket).*?(tiếp\s*theo|tiếp\s*tới|sắp\s*tới)/i.test(norm) ||
      /next\s*task/i.test(norm)
    ) {
      return { intent: 'TECH_NEXT_TASK' };
    }

    // 4. "Công việc nào đang chờ nghiệm thu?"
    if (
      /(công\s*việc|nhiệm\s*vụ|ticket).*?(chờ\s*nghiệm\s*thu|chờ\s*cư\s*dân\s*duyệt|chờ\s*xác\s*nhận)/i.test(norm) ||
      /tasks\s*waiting\s*acceptance/i.test(norm)
    ) {
      return { intent: 'TECH_WAITING_ACCEPTANCE_TASKS' };
    }

    // 5. "Tháng này tôi đã chấm công bao nhiêu giờ?" / "Xem chấm công của tôi"
    if (
      /(chấm\s*công|giờ\s*công|giờ\s*làm).*?(bao\s*nhiêu|tháng\s*này|tháng\s*\d{1,2}|tháng\s*trước)/i.test(norm) ||
      /xem\s*chấm\s*công\s*(của\s*tôi)?/i.test(norm) ||
      /how\s*many\s*hours\s*worked/i.test(norm)
    ) {
      return { intent: 'TECH_MONTH_ATTENDANCE_HOURS', extractedMonth };
    }

    // 6. "Tôi đã check-in hôm nay chưa?" / "Hôm nay đã điểm danh chưa"
    if (
      /(đã\s*)?(check-in|checkin|điểm\s*danh|chấm\s*công)\s*(hôm\s*nay|ngày\s*nay)\s*(chưa)?/i.test(norm) ||
      /did\s*i\s*check\s*in\s*today/i.test(norm)
    ) {
      return { intent: 'TECH_TODAY_CHECKIN_STATUS' };
    }

    // 7. "Bảng lương tháng này của tôi thế nào?" / "Tổng lương của tôi trong tháng 11 năm 2026 là bao nhiêu?" / "Tiền lương..."
    if (
      /(bảng\s*lương|tiền\s*lương|tổng\s*lương|phiếu\s*lương|thu\s*nhập|lương\s*tháng\s*này|lương\s*tháng\s*trước|lương\s*tháng\s*\d{1,2}|lương\s*cá\s*nhân|lương\s*của\s*tôi)/i.test(norm) ||
      /(bang\s*luong|tien\s*luong|tong\s*luong|phieu\s*luong|thu\s*nhap|luong\s*thang\s*nay|luong\s*thang\s*truoc|luong\s*thang\s*\d{1,2}|luong\s*ca\s*nhan|luong\s*cua\s*toi)/i.test(normNoAccent) ||
      /xem\s*bảng\s*lương\s*cá\s*nhân/i.test(norm) ||
      /my\s*(payroll|salary|total\s*salary|earnings)/i.test(norm) ||
      /(total\s*salary|monthly\s*salary|payslip)/i.test(norm)
    ) {
      return { intent: 'TECH_MY_PAYROLL_SUMMARY', extractedMonth };
    }

    // 8. "Tôi có khoản thưởng nào đã được ghi nhận?"
    if (
      /(tiền\s*thưởng|khoản\s*thưởng|thưởng\s*bmb|thưởng\s*tháng\s*này|thưởng\s*tháng\s*\d{1,2})/i.test(norm) ||
      /my\s*bonus/i.test(norm)
    ) {
      return { intent: 'TECH_MY_BONUS_RECORDS', extractedMonth };
    }
  }

  // --- D. VAI TRÒ BAN QUẢN LÝ (BMB) ---
  if (role === 'BMB') {
    const ticketCodes = extractBmbTicketCodes(message);
    if (ticketCodes.length > 1) return { intent: 'BMB_TICKET_CODE_AMBIGUOUS' };
    if (ticketCodes.length === 1) return { intent: 'BMB_SPECIFIC_TICKET', extractedCode: ticketCodes[0] };

    if (BMB_TICKET_REFERENCE.test(normNoAccent)) {
      const asksLocation = /\b(?:vi tri|o dau|tang nao|toa nao|location|where|which floor|which building)\b/.test(normNoAccent);
      const asksHow = /\b(?:lam (?:the nao|sao)|cach|huong dan|how (?:do|can|to)|where (?:do|can) i (?:see|find))\b/.test(normNoAccent);
      if (asksLocation && asksHow) return { intent: 'BMB_TICKET_LOCATION_GUIDE' };

      const refersToCurrent = /\b(?:dang (?:xem|mo|chon)|(?:su co|phieu) nay|this (?:ticket|incident|case)|current (?:ticket|incident|case)|(?:ticket|incident|case) (?:i am viewing|i'm viewing|i have open|i selected))\b/.test(normNoAccent);
      const currentCode = refersToCurrent ? normalizeBmbContextCode(currentTicketCode) : undefined;
      if (currentCode) return { intent: 'BMB_SPECIFIC_TICKET', extractedCode: currentCode };
      if (refersToCurrent || asksLocation) return { intent: 'BMB_TICKET_CODE_REQUIRED' };
    }

    // 1. "Hồ sơ của tôi" / "Cho tôi xem hồ sơ quản lý của tôi" / "Tài khoản của tôi"
    if (
      /(hồ\s*sơ|tài\s*khoản|thông\s*tin).*?(của\s*tôi|quản\s*lý|bmb|tôi\s*là\s*ai)/i.test(norm) ||
      /(ho\s*so|tai\s*khoan|thong\s*tin).*?(cua\s*toi|quan\s*ly|bmb|toi\s*la\s*ai)/i.test(normNoAccent) ||
      /my\s*profile/i.test(norm)
    ) {
      return { intent: 'BMB_MY_PROFILE' };
    }

    const countIntent = detectBmbCountIntent(countQuestion);
    if (countIntent) return { intent: countIntent };

    // 5. "Có kĩ thuật viên nào đang làm ko" / "KTV nào đang trực" / "Có ai đang trực không"
    if (
      /(kỹ\s*thuật\s*viên|kĩ\s*thuật\s*viên|ktv).*?(đang\s*làm|đang\s*trực|trực\s*không|làm\s*ko|làm\s*không|ai\s*đang|đang\s*xử\s*lý|làm\s*việc)/i.test(norm) ||
      /(có|ai).*?(kỹ\s*thuật\s*viên|kĩ\s*thuật\s*viên|ktv).*?(làm|trực)/i.test(norm) ||
      /(ky\s*thuat\s*vien|ki\s*thuat\s*vien|ktv).*?(dang\s*lam|dang\s*truc|truc\s*khong|lam\s*ko|lam\s*khong|ai\s*dang|dang\s*xu\s*ly|lam\s*viec)/i.test(normNoAccent) ||
      /(co|ai).*?(ky\s*thuat\s*vien|ki\s*thuat\s*vien|ktv).*?(lam|truc)/i.test(normNoAccent) ||
      /technicians?\s*(on\s*duty|working)/i.test(norm)
    ) {
      return { intent: 'BMB_TECHNICIAN_WORK_STATUS' };
    }

    // 6. "Công việc tôi phụ trách" / "Nhiệm vụ tôi đã duyệt"
    if (
      /(công\s*việc|nhiệm\s*vụ|trách\s*nhiệm|phiếu).*?(tôi\s*phụ\s*trách|tôi\s*đã\s*duyệt|liên\s*kết\s*với\s*tôi)/i.test(
        norm
      ) ||
      /my\s*responsibilities/i.test(norm)
    ) {
      return { intent: 'BMB_MY_RESPONSIBILITIES' };
    }

    // 7. "Cách phân công KTV", "Cách duyệt giải trình", "Cách khóa bảng lương"
    if (
      /(cách|hướng\s*dẫn).*?(phân\s*công|duyệt\s*giải\s*trình|khóa\s*bảng\s*lương|quản\s*lý)/i.test(norm)
    ) {
      return { intent: 'BMB_MANAGEMENT_GUIDE' };
    }
  }

  return { intent: 'NOT_PERSONAL_QUERY' };
}

// ============================================================================
// 4. RESIDENT DATA EXECUTOR (Chỉ truy vấn ticket có residentId === userId)
// ============================================================================
export async function executeResidentLookup(
  userId: string,
  intent: PersonalLookupIntent,
  extractedCode?: string,
  locale: 'vi' | 'en' = 'vi'
): Promise<PersonalLookupResult> {
  const isEn = locale === 'en';

  switch (intent) {
    case 'RESIDENT_ALL_INCIDENTS_COUNT': {
      const tickets = await prisma.incidentTicket.findMany({
        where: { deletedAt: null, residentId: userId },
        select: { id: true, status: true },
      });

      const total = tickets.length;
      if (total === 0) {
        return {
          isPersonalData: true,
          intent,
          hasData: false,
          summaryText: isEn
            ? 'You currently have no reported incidents in your account.'
            : 'Bạn hiện chưa có sự cố nào được ghi nhận trên tài khoản của mình.',
        };
      }

      const pending = tickets.filter((t) => t.status === 'PENDING').length;
      const assigned = tickets.filter((t) => t.status === 'ASSIGNED').length;
      const inProgress = tickets.filter((t) => t.status === 'IN_PROGRESS').length;
      const completed = tickets.filter((t) => t.status === 'COMPLETED').length;
      const closed = tickets.filter((t) => t.status === 'CLOSED').length;

      const summaryText = isEn
        ? `You have a total of **${total}** reported incident(s):\n` +
          `• Pending triage: **${pending}**\n` +
          `• Assigned to technician: **${assigned}**\n` +
          `• In progress: **${inProgress}**\n` +
          `• Completed (Awaiting your acceptance): **${completed}**\n` +
          `• Closed / Verified: **${closed}**`
        : `Bạn hiện có tổng cộng **${total}** sự cố đã gửi:\n` +
          `• Chờ tiếp nhận: **${pending}**\n` +
          `• Đã phân công KTV: **${assigned}**\n` +
          `• Đang xử lý: **${inProgress}**\n` +
          `• Đã hoàn thành (Chờ bạn nghiệm thu): **${completed}**\n` +
          `• Đã đóng / Nghiệm thu xong: **${closed}**`;

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText,
        minimalContext: { total, pending, assigned, inProgress, completed, closed },
      };
    }

    case 'RESIDENT_IN_PROGRESS_INCIDENTS': {
      const activeTickets = await prisma.incidentTicket.findMany({
        where: {
          deletedAt: null,
          residentId: userId,
          status: { in: ['ASSIGNED', 'IN_PROGRESS'] },
        },
        select: {
          ticketCode: true,
          title: true,
          status: true,
          createdAt: true,
          locationNote: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
      });

      if (activeTickets.length === 0) {
        return {
          isPersonalData: true,
          intent,
          hasData: false,
          summaryText: isEn
            ? 'You currently have no incidents in progress. All your previous issues have been resolved or closed.'
            : 'Hiện tại bạn không có sự cố nào đang trong quá trình xử lý. Tất cả các yêu cầu trước đó đã được giải quyết hoặc đã đóng.',
        };
      }

      const listStr = activeTickets
        .map(
          (t) =>
            `• **${t.ticketCode}**: ${t.title} (Trạng thái: *${
              t.status === 'IN_PROGRESS' ? 'Đang xử lý tại hiện trường' : 'Đã phân công KTV'
            }*)`
        )
        .join('\n');

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? `You have **${activeTickets.length}** incident(s) currently being handled:\n${listStr}`
          : `Bạn đang có **${activeTickets.length}** sự cố đang được xử lý:\n${listStr}\n\nBạn có thể vào tab "Hoạt động" để xem ảnh chẩn đoán và tiến độ thời gian thực.`,
        minimalContext: { count: activeTickets.length, tickets: activeTickets.map((t) => t.ticketCode) },
      };
    }

    case 'RESIDENT_WAITING_ACCEPTANCE': {
      const waitingTickets = await prisma.incidentTicket.findMany({
        where: {
          deletedAt: null,
          residentId: userId,
          status: 'COMPLETED',
        },
        select: {
          ticketCode: true,
          title: true,
          completedAt: true,
        },
        orderBy: { completedAt: 'desc' },
        take: 5,
      });

      if (waitingTickets.length === 0) {
        return {
          isPersonalData: true,
          intent,
          hasData: false,
          summaryText: isEn
            ? 'You have no incidents awaiting your acceptance at the moment.'
            : 'Hiện tại bạn không có sự cố nào đang chờ nghiệm thu.',
        };
      }

      const listStr = waitingTickets
        .map((t) => `• **${t.ticketCode}**: ${t.title} (KTV đã hoàn thành và gửi ảnh nghiệm thu)`)
        .join('\n');

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? `You have **${waitingTickets.length}** incident(s) waiting for your acceptance:\n${listStr}\n\nPlease visit the Activity tab to review completion photos and give your rating!`
          : `Bạn có **${waitingTickets.length}** sự cố đã được KTV sửa xong và đang chờ bạn nghiệm thu:\n${listStr}\n\nVui lòng mở tab "Hoạt động" hoặc "Lịch sử" để xem ảnh hoàn thành và bấm **Nghiệm thu** hoặc đánh giá sao!`,
        minimalContext: { count: waitingTickets.length, tickets: waitingTickets.map((t) => t.ticketCode) },
      };
    }

    case 'RESIDENT_LATEST_INCIDENT': {
      const latest = await prisma.incidentTicket.findFirst({
        where: { deletedAt: null, residentId: userId },
        select: {
          ticketCode: true,
          title: true,
          status: true,
          createdAt: true,
          locationNote: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      if (!latest) {
        return {
          isPersonalData: true,
          intent,
          hasData: false,
          summaryText: isEn
            ? 'You have not reported any incidents yet.'
            : 'Bạn chưa từng gửi báo cáo sự cố nào trên hệ thống ResiFix.',
        };
      }

      const statusMapVi: Record<string, string> = {
        PENDING: 'Chờ duyệt',
        ASSIGNED: 'Đã giao kỹ thuật viên',
        IN_PROGRESS: 'Đang xử lý tại hiện trường',
        COMPLETED: 'Đã sửa xong (Chờ bạn nghiệm thu)',
        CLOSED: 'Đã nghiệm thu / Đóng thành công',
      };

      const statusMapEn: Record<string, string> = {
        PENDING: 'Pending approval',
        ASSIGNED: 'Assigned to technician',
        IN_PROGRESS: 'In progress',
        COMPLETED: 'Repairs completed (Awaiting your acceptance)',
        CLOSED: 'Closed / Verified',
      };

      const dateStr = new Date(latest.createdAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? `Your latest incident is **${latest.ticketCode}**:\n` +
            `• Title: **${latest.title}**\n` +
            `• Status: **${statusMapEn[latest.status] || latest.status}**\n` +
            `• Created date: ${dateStr}`
          : `Sự cố gần nhất của bạn là mã **${latest.ticketCode}**:\n` +
            `• Nội dung: **${latest.title}**\n` +
            `• Trạng thái hiện tại: **${statusMapVi[latest.status] || latest.status}**\n` +
            `• Thời gian báo: ${dateStr}`,
        minimalContext: { ticketCode: latest.ticketCode, status: latest.status },
      };
    }

    case 'RESIDENT_COMPLETED_CHECK': {
      const latestCompleted = await prisma.incidentTicket.findFirst({
        where: { deletedAt: null, residentId: userId, status: { in: ['COMPLETED', 'CLOSED'] } },
        select: { ticketCode: true, title: true, status: true, completedAt: true },
        orderBy: { updatedAt: 'desc' },
      });

      const pendingTicketsCount = await prisma.incidentTicket.count({
        where: { deletedAt: null, residentId: userId, status: { in: ['PENDING', 'ASSIGNED', 'IN_PROGRESS'] } },
      });

      if (!latestCompleted && pendingTicketsCount === 0) {
        return {
          isPersonalData: true,
          intent,
          hasData: false,
          summaryText: isEn
            ? 'You have no recorded incidents in the system.'
            : 'Bạn hiện chưa có sự cố nào được ghi nhận trong hệ thống.',
        };
      }

      if (pendingTicketsCount > 0) {
        return {
          isPersonalData: true,
          intent,
          hasData: true,
          summaryText: isEn
            ? `You currently have **${pendingTicketsCount}** incident(s) still in progress. ${
                latestCompleted
                  ? `Your most recent completed incident was **${latestCompleted.ticketCode}** (${latestCompleted.title}).`
                  : ''
              }`
            : `Bạn hiện vẫn còn **${pendingTicketsCount}** sự cố đang được xử lý. ${
                latestCompleted
                  ? `Sự cố hoàn thành gần đây nhất là mã **${latestCompleted.ticketCode}** (${latestCompleted.title}).`
                  : ''
              }\nBạn có thể vào tab "Hoạt động" để theo dõi trực tiếp.`,
        };
      }

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? `All your reported incidents have been resolved! Latest completed ticket: **${latestCompleted?.ticketCode}**.`
          : `Tất cả các sự cố bạn từng báo cáo đều đã được xử lý xong! Sự cố hoàn thành gần nhất là mã **${latestCompleted?.ticketCode}** (${latestCompleted?.title}).`,
      };
    }

    case 'RESIDENT_INCIDENT_STATUS': {
      const tickets = await prisma.incidentTicket.findMany({
        where: { deletedAt: null, residentId: userId },
        select: { ticketCode: true, title: true, status: true },
        orderBy: { createdAt: 'desc' },
        take: 3,
      });

      if (tickets.length === 0) {
        return {
          isPersonalData: true,
          intent,
          hasData: false,
          summaryText: isEn
            ? 'You have no incidents recorded in your account.'
            : 'Bạn hiện chưa có sự cố nào trên tài khoản.',
        };
      }

      const statusMapVi: Record<string, string> = {
        PENDING: 'Chờ duyệt',
        ASSIGNED: 'Đã giao kỹ thuật viên',
        IN_PROGRESS: 'Đang xử lý',
        COMPLETED: 'Đã sửa xong (Chờ nghiệm thu)',
        CLOSED: 'Đã đóng',
      };

      const statusMapEn: Record<string, string> = {
        PENDING: 'Pending approval',
        ASSIGNED: 'Assigned to technician',
        IN_PROGRESS: 'In progress',
        COMPLETED: 'Repairs completed (Awaiting acceptance)',
        CLOSED: 'Closed',
      };

      const listStr = tickets
        .map((t) => `• **${t.ticketCode}**: ${t.title} — *${isEn ? (statusMapEn[t.status] || t.status) : (statusMapVi[t.status] || t.status)}*`)
        .join('\n');

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? `Status of your most recent incidents:\n${listStr}`
          : `Tiến độ các sự cố gần đây của bạn:\n${listStr}\n\nBạn có thể nhấn vào từng sự cố trong ứng dụng để xem chi tiết.`,
      };
    }

    case 'RESIDENT_SPECIFIC_TICKET': {
      if (!extractedCode) {
        return {
          isPersonalData: true,
          intent,
          hasData: false,
          summaryText: isEn
            ? 'Please specify a valid ticket code (e.g. #RF-2026-123456).'
            : 'Vui lòng cung cấp mã sự cố hợp lệ (ví dụ: #RF-2026-123456).',
        };
      }

      const cleanCode = extractedCode.toUpperCase();
      const ticket = await prisma.incidentTicket.findFirst({
        where: { deletedAt: null, ticketCode: cleanCode },
        select: {
          ticketCode: true,
          title: true,
          description: true,
          status: true,
          createdAt: true,
          completedAt: true,
          residentId: true,
          locationNote: true,
        },
      });

      // BẢO VỆ CHỐNG IDOR: Nếu ticket không thuộc residentId đang đăng nhập -> Từ chối ngay
      if (!ticket || ticket.residentId !== userId) {
        return {
          isPersonalData: true,
          intent,
          hasData: false,
          isDenied: true,
          denialReason: isEn
            ? `Incident ${cleanCode} does not belong to your account or does not exist.`
            : `Sự cố [${cleanCode}] không thuộc quyền sở hữu của tài khoản bạn hoặc không tồn tại trong hệ thống.`,
          summaryText: isEn
            ? `Access denied: Incident ${cleanCode} does not belong to your account or does not exist.`
            : `Quyền truy cập bị từ chối: Sự cố [${cleanCode}] không thuộc quyền sở hữu của tài khoản bạn hoặc không tồn tại.`,
        };
      }

      const statusMapVi: Record<string, string> = {
        PENDING: 'Chờ duyệt',
        ASSIGNED: 'Đã giao kỹ thuật viên',
        IN_PROGRESS: 'Đang xử lý tại hiện trường',
        COMPLETED: 'Đã sửa xong (Chờ bạn nghiệm thu)',
        CLOSED: 'Đã nghiệm thu / Đóng thành công',
      };

      const statusMapEn: Record<string, string> = {
        PENDING: 'Pending approval',
        ASSIGNED: 'Assigned to technician',
        IN_PROGRESS: 'In progress',
        COMPLETED: 'Repairs completed (Awaiting your acceptance)',
        CLOSED: 'Closed / Verified',
      };

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? `Details for incident **${ticket.ticketCode}**:\n` +
            `• Title: **${ticket.title}**\n` +
            `• Status: **${statusMapEn[ticket.status] || ticket.status}**\n` +
            `• Reported at: ${new Date(ticket.createdAt).toLocaleDateString()}`
          : `Thông tin sự cố **${ticket.ticketCode}** của bạn:\n` +
            `• Tiêu đề: **${ticket.title}**\n` +
            `• Vị trí: ${ticket.locationNote}\n` +
            `• Trạng thái: **${statusMapVi[ticket.status] || ticket.status}**\n` +
            `• Thời gian báo: ${new Date(ticket.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`,
        minimalContext: { ticketCode: ticket.ticketCode, status: ticket.status },
      };
    }

    case 'RESIDENT_HISTORY_GUIDE': {
      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? 'To view your complete incident history:\n1. On the bottom navigation bar, tap **Activity** or **History**.\n2. Tap any incident card to see assigned technician details, progress timeline, and resolution photos.'
          : 'Để xem toàn bộ lịch sử báo cáo sự cố của bạn:\n1. Bấm vào tab **"Hoạt động"** hoặc **"Lịch sử"** ở thanh điều hướng dưới màn hình.\n2. Tại đây bạn có thể lọc theo trạng thái: *Tất cả*, *Đang xử lý*, *Chờ nghiệm thu*, *Đã đóng*.\n3. Nhấn vào từng sự cố để xem ảnh hiện trường, KTV phụ trách và gửi đánh giá nghiệm thu.',
      };
    }

    default:
      return {
        isPersonalData: false,
        intent: 'NOT_PERSONAL_QUERY',
        hasData: false,
        summaryText: '',
      };
  }
}

// ============================================================================
// 5. TECHNICIAN DATA EXECUTOR (Chỉ truy vấn nhiệm vụ & chấm công của chính KTV)
// ============================================================================
export async function executeTechnicianLookup(
  userId: string,
  intent: PersonalLookupIntent,
  locale: 'vi' | 'en' = 'vi',
  requestedMonth?: string
): Promise<PersonalLookupResult> {
  const isEn = locale === 'en';
  const now = new Date();
  const currentVnMonth = getCurrentVnMonth(now);
  const targetMonth =
    typeof requestedMonth === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth)
      ? requestedMonth
      : currentVnMonth;
  const todayDate = now.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

  switch (intent) {
    case 'TECH_TODAY_TASKS': {
      const todayTasks = await prisma.incidentTicket.findMany({
        where: {
          deletedAt: null,
          assignedTechId: userId,
          status: { in: ['ASSIGNED', 'IN_PROGRESS'] },
        },
        select: {
          ticketCode: true,
          title: true,
          status: true,
          locationNote: true,
          finalPriority: true,
        },
        orderBy: { createdAt: 'asc' },
      });

      if (todayTasks.length === 0) {
        return {
          isPersonalData: true,
          intent,
          hasData: false,
          summaryText: isEn
            ? 'You currently have no tasks assigned for today. Great job keeping the queue clear!'
            : 'Hôm nay bạn chưa có nhiệm vụ nào tồn đọng được giao. Toàn bộ công việc đã hoàn thành hoặc chưa có phân công mới!',
        };
      }

      const listStr = todayTasks
        .map(
          (t) =>
            `• **${t.ticketCode}**: ${t.title} (${t.locationNote}) - Mức độ: **${t.finalPriority || 'Bình thường'}**`
        )
        .join('\n');

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? `You have **${todayTasks.length}** assigned task(s) for today:\n${listStr}\n\nPlease tap on each task in the "Home" tab to execute the 4-step workflow.`
          : `Hôm nay bạn được giao **${todayTasks.length}** nhiệm vụ cần xử lý:\n${listStr}\n\nBạn hãy mở tab "Trang chủ" KTV và bấm vào nhiệm vụ để thực hiện Quy trình 4 bước nhé!`,
        minimalContext: { count: todayTasks.length, tasks: todayTasks.map((t) => t.ticketCode) },
      };
    }

    case 'TECH_UNFINISHED_TASKS': {
      const unfinished = await prisma.incidentTicket.findMany({
        where: {
          deletedAt: null,
          assignedTechId: userId,
          status: { in: ['ASSIGNED', 'IN_PROGRESS'] },
        },
        select: {
          ticketCode: true,
          title: true,
          status: true,
          locationNote: true,
        },
        orderBy: { createdAt: 'asc' },
      });

      if (unfinished.length === 0) {
        return {
          isPersonalData: true,
          intent,
          hasData: false,
          summaryText: isEn
            ? 'You have completed all assigned tasks! None are unfinished.'
            : 'Tất cả các nhiệm vụ được giao cho bạn đều đã hoàn thành. Hiện tại không có công việc nào dở dang!',
        };
      }

      const listStr = unfinished
        .map(
          (t) =>
            `• **${t.ticketCode}**: ${t.title} [${t.status === 'IN_PROGRESS' ? 'Đang thực hiện' : 'Chờ đến hiện trường'}]`
        )
        .join('\n');

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? `You have **${unfinished.length}** unfinished task(s):\n${listStr}`
          : `Bạn đang có **${unfinished.length}** nhiệm vụ chưa hoàn thành:\n${listStr}`,
      };
    }

    case 'TECH_NEXT_TASK': {
      const nextTask = await prisma.incidentTicket.findFirst({
        where: {
          deletedAt: null,
          assignedTechId: userId,
          status: { in: ['ASSIGNED', 'IN_PROGRESS'] },
        },
        select: {
          ticketCode: true,
          title: true,
          status: true,
          locationNote: true,
          finalPriority: true,
        },
        orderBy: [{ finalPriority: 'desc' }, { createdAt: 'asc' }],
      });

      if (!nextTask) {
        return {
          isPersonalData: true,
          intent,
          hasData: false,
          summaryText: isEn
            ? 'There is no pending task in your queue.'
            : 'Hiện tại bạn không còn nhiệm vụ nào đang chờ xử lý trong danh sách.',
        };
      }

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? `Your next task is **${nextTask.ticketCode}**:\n` +
            `• Title: **${nextTask.title}**\n` +
            `• Location: ${nextTask.locationNote}\n` +
            `• Priority: **${nextTask.finalPriority || 'Normal'}**`
          : `Nhiệm vụ tiếp theo cần ưu tiên xử lý của bạn là mã **${nextTask.ticketCode}**:\n` +
            `• Tiêu đề: **${nextTask.title}**\n` +
            `• Vị trí: ${nextTask.locationNote}\n` +
            `• Mức độ ưu tiên: **${nextTask.finalPriority || 'Bình thường'}**\n` +
            `• Trạng thái: *${nextTask.status === 'IN_PROGRESS' ? 'Đang sửa chữa' : 'Chờ check-in hiện trường'}*`,
        minimalContext: { ticketCode: nextTask.ticketCode },
      };
    }

    case 'TECH_WAITING_ACCEPTANCE_TASKS': {
      const completedTasks = await prisma.incidentTicket.findMany({
        where: {
          deletedAt: null,
          assignedTechId: userId,
          status: 'COMPLETED',
        },
        select: {
          ticketCode: true,
          title: true,
          completedAt: true,
        },
        orderBy: { completedAt: 'desc' },
      });

      if (completedTasks.length === 0) {
        return {
          isPersonalData: true,
          intent,
          hasData: false,
          summaryText: isEn
            ? 'You have no tasks awaiting resident acceptance at the moment.'
            : 'Hiện tại bạn không có công việc nào đang chờ cư dân nghiệm thu.',
        };
      }

      const listStr = completedTasks.map((t) => `• **${t.ticketCode}**: ${t.title}`).join('\n');

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? `You have **${completedTasks.length}** task(s) completed and waiting for resident acceptance:\n${listStr}`
          : `Bạn có **${completedTasks.length}** công việc đã xử lý xong và đang chờ cư dân nghiệm thu:\n${listStr}\n\nKhi cư dân bấm nghiệm thu, công việc sẽ chuyển sang trạng thái "Đã đóng" và ghi nhận đánh giá sao.`,
      };
    }

    case 'TECH_MONTH_ATTENDANCE_HOURS': {
      const dbLogs = await prisma.attendanceLog.findMany({
        where: { technicianId: userId, date: { startsWith: targetMonth } },
        orderBy: { checkIn: 'desc' },
      });

      const monthLogs = dbLogs.map(unpackAttendanceLog);
      const verifiedLogs = monthLogs.filter(
        (a) => a.verificationStatus === 'VERIFIED' || a.verificationStatus === 'APPROVED'
      );
      const validHours = Math.round(
        verifiedLogs.reduce((sum, a) => sum + Number(a.billableHours ?? a.workHours ?? 0), 0) * 10
      ) / 10;
      const totalShifts = monthLogs.length;

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? `In month **${targetMonth}**, you have logged **${validHours}** valid work hour(s) across **${totalShifts}** shift(s).`
          : `Trong tháng **${targetMonth}**, bạn đã hoàn thành **${validHours}** giờ công hợp lệ qua **${totalShifts}** ca làm việc đã ghi nhận.`,
        minimalContext: { validHours, totalShifts, month: targetMonth },
      };
    }

    case 'TECH_TODAY_CHECKIN_STATUS': {
      const todayLogs = await prisma.attendanceLog.findMany({
        where: { technicianId: userId, date: todayDate },
        orderBy: { checkIn: 'desc' },
      });

      if (todayLogs.length === 0) {
        return {
          isPersonalData: true,
          intent,
          hasData: false,
          summaryText: isEn
            ? `You have not started your shift yet today (${todayDate}). Please open the Attendance tab to start shift within 300m of the building.`
            : `Hôm nay (ngày ${todayDate}) bạn **chưa bắt đầu ca làm việc nào** trong hệ thống. Vui lòng mở tab "Chấm công" để bắt đầu ca bằng định vị GPS và ảnh chụp trong phạm vi 300m!`,
        };
      }

      const active = todayLogs.find((l) => !l.checkOut);
      const latest = todayLogs[0];

      if (active) {
        const inTime = new Date(active.checkIn).toLocaleTimeString('vi-VN', {
          timeZone: 'Asia/Ho_Chi_Minh',
          hour: '2-digit',
          minute: '2-digit',
        });
        return {
          isPersonalData: true,
          intent,
          hasData: true,
          summaryText: isEn
            ? `You started shift today at **${inTime}** and are currently on duty (Shift end pending).`
            : `Hôm nay bạn đã **bắt đầu ca lúc ${inTime}** và hiện đang trong ca trực. Đừng quên bấm **Kết thúc ca** khi tan ca làm nhé!`,
        };
      }

      const lastIn = new Date(latest.checkIn).toLocaleTimeString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        hour: '2-digit',
        minute: '2-digit',
      });
      const lastOut = latest.checkOut
        ? new Date(latest.checkOut).toLocaleTimeString('vi-VN', {
            timeZone: 'Asia/Ho_Chi_Minh',
            hour: '2-digit',
            minute: '2-digit',
          })
        : '---';

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? `You completed your shift today: Started at **${lastIn}**, ended at **${lastOut}** (Total: ${latest.workHours || 0} hours).`
          : `Hôm nay bạn đã hoàn thành ca làm việc:\n• Bắt đầu ca lúc: **${lastIn}**\n• Kết thúc ca lúc: **${lastOut}**\n• Thời lượng ghi nhận: **${latest.workHours || 0} giờ**.`,
      };
    }

    case 'TECH_MY_PAYROLL_SUMMARY': {
      const dbLogs = await prisma.attendanceLog.findMany({
        where: { technicianId: userId, date: { startsWith: targetMonth } },
        orderBy: { checkIn: 'desc' },
      });
      const monthLogs = dbLogs.map(unpackAttendanceLog);

      // Dùng chung bộ dữ liệu đầu vào như GET /api/payroll/my-salary (OT đã duyệt + thưởng BMB + điều chỉnh sau khóa)
      const dbOts = await prisma.overtimeRequest.findMany({
        where: { technicianId: userId, status: 'APPROVED', date: { startsWith: targetMonth } },
      });
      const approvedOts = dbOts.map((o) => {
        const reqH = o.requestedHours !== null && o.requestedHours !== undefined ? Number(o.requestedHours) : 0;
        const appH = o.approvedHours !== null && o.approvedHours !== undefined ? Number(o.approvedHours) : reqH;
        return {
          id: o.id,
          techId: o.technicianId,
          date: o.date,
          fromTime: o.fromTime,
          toTime: o.toTime,
          durationMinutes: o.durationMinutes,
          hours: reqH,
          requestedHours: reqH,
          approvedHours: appH,
          status: o.status,
        };
      });

      const bonusesMap = await getPayrollBonusesMap();
      const bonusRecord = bonusesMap[`${targetMonth}__${userId}`] || null;

      const adjustmentsMap = await getPayrollAdjustmentsMap();
      const techAdjustments = adjustmentsMap[`${targetMonth}__${userId}`] || [];

      const perfAndPay = await computeTechnicianMonthlyPerformance(
        userId,
        targetMonth,
        monthLogs,
        bonusRecord,
        approvedOts,
        techAdjustments
      );

      const lock = await prisma.monthlyPayrollLock.findUnique({ where: { month: targetMonth } });
      const isLocked = Boolean(lock);

      const statusText = isLocked
        ? '**Đã chốt & Khóa sổ** (BMB đã phê duyệt chính thức)'
        : '**Số liệu tạm tính** (Chưa khóa sổ cuối tháng)';

      const otLineVi =
        perfAndPay.validOtHours > 0 || perfAndPay.otSalary > 0
          ? `• Tăng ca được duyệt (${perfAndPay.validOtHours} giờ, hệ số 150%): **+${perfAndPay.otSalary.toLocaleString('vi-VN')} đ**\n`
          : '';
      const otLineEn =
        perfAndPay.validOtHours > 0 || perfAndPay.otSalary > 0
          ? `• Approved OT (${perfAndPay.validOtHours} hrs, 150%): **+${perfAndPay.otSalary.toLocaleString('vi-VN')} VND**\n`
          : '';
      const adjLineVi =
        perfAndPay.netAdjustmentAmount !== 0
          ? `• Điều chỉnh kỳ lương: **${perfAndPay.netAdjustmentAmount > 0 ? '+' : ''}${perfAndPay.netAdjustmentAmount.toLocaleString('vi-VN')} đ**\n`
          : '';
      const adjLineEn =
        perfAndPay.netAdjustmentAmount !== 0
          ? `• Payroll adjustments: **${perfAndPay.netAdjustmentAmount > 0 ? '+' : ''}${perfAndPay.netAdjustmentAmount.toLocaleString('vi-VN')} VND**\n`
          : '';

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? `Your payroll summary for month **${targetMonth}**:\n` +
            `• Status: **${isLocked ? 'Locked & Approved' : 'Estimated (Pending Lock)'}**\n` +
            `• Base rate: 5,000,000 VND / 180 hrs (~${Math.round(FIXED_HOURLY_RATE).toLocaleString()} VND/hr)\n` +
            `• Valid work hours: **${perfAndPay.validWorkHours} hrs** (${perfAndPay.validRegularHours}h regular${perfAndPay.validOtHours > 0 ? ` + ${perfAndPay.validOtHours}h OT` : ''})\n` +
            `• Regular hourly pay: **${perfAndPay.regularSalary.toLocaleString('vi-VN')} VND**\n` +
            otLineEn +
            `• BMB bonus: **+${perfAndPay.bmbBonus.toLocaleString('vi-VN')} VND**\n` +
            adjLineEn +
            `• Total earnings: **${perfAndPay.totalSalary.toLocaleString('vi-VN')} VND**`
          : `Bảng lương cá nhân của bạn trong tháng **${targetMonth}**:\n` +
            `• Trạng thái bảng lương: ${statusText}\n` +
            `• Lương cơ sở: **5.000.000 đ** / 180h định mức (~**${Math.round(FIXED_HOURLY_RATE).toLocaleString('vi-VN')} đ/h**)\n` +
            `• Số giờ công hợp lệ: **${perfAndPay.validWorkHours} giờ** (${perfAndPay.validRegularHours}h thường${perfAndPay.validOtHours > 0 ? ` + ${perfAndPay.validOtHours}h OT` : ''})\n` +
            `• Tiền lương theo giờ: **${perfAndPay.regularSalary.toLocaleString('vi-VN')} đ**\n` +
            otLineVi +
            `• Tiền thưởng BMB: **+${perfAndPay.bmbBonus.toLocaleString('vi-VN')} đ** ${
              perfAndPay.bmbBonusNote ? `(${perfAndPay.bmbBonusNote})` : ''
            }\n` +
            adjLineVi +
            `• **TỔNG LƯƠNG NHẬN ĐƯỢC:** **${perfAndPay.totalSalary.toLocaleString('vi-VN')} đ**\n\n` +
            `Bạn có thể xem chi tiết từng ca làm việc tại tab "Bảng lương" trên ứng dụng.`,
        minimalContext: {
          month: targetMonth,
          validRegularHours: perfAndPay.validRegularHours,
          validOtHours: perfAndPay.validOtHours,
          validWorkHours: perfAndPay.validWorkHours,
          totalSalary: perfAndPay.totalSalary,
          isLocked,
        },
      };
    }

    case 'TECH_MY_BONUS_RECORDS': {
      const bonusesMap = await getPayrollBonusesMap();
      const bonusRecord = bonusesMap[`${targetMonth}__${userId}`] || null;

      if (!bonusRecord || !bonusRecord.bonusAmount || bonusRecord.bonusAmount <= 0) {
        return {
          isPersonalData: true,
          intent,
          hasData: false,
          summaryText: isEn
            ? `You currently have no special bonuses recorded for month ${targetMonth}.`
            : `Trong tháng ${targetMonth}, bạn hiện chưa có khoản tiền thưởng bổ sung nào được ghi nhận từ BMB.`,
        };
      }

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? `Your BMB bonus for month **${targetMonth}** is **+${bonusRecord.bonusAmount.toLocaleString('vi-VN')} VND**.\nNote: ${bonusRecord.note || 'No note'}.`
          : `Khoản tiền thưởng của bạn trong tháng **${targetMonth}** là **+${bonusRecord.bonusAmount.toLocaleString('vi-VN')} đ**.\n` +
            `• Lý do khen thưởng: *${bonusRecord.note || 'Khen thưởng hoàn thành tốt nhiệm vụ'}*\n` +
            `• Cập nhật bởi: ${bonusRecord.updatedByName || 'BQL Tòa nhà'}\n` +
            `Khoản thưởng này đã được tự động cộng vào tổng lương tháng của bạn!`,
        minimalContext: { bonusAmount: bonusRecord.bonusAmount, note: bonusRecord.note },
      };
    }

    default:
      return {
        isPersonalData: false,
        intent: 'NOT_PERSONAL_QUERY',
        hasData: false,
        summaryText: '',
      };
  }
}

// ============================================================================
// 6. BMB DATA EXECUTOR (Hồ sơ cá nhân & trách nhiệm được gắn với BMB)
// ============================================================================
const BMB_TICKET_STATUS: Record<TicketStatus, { vi: string; en: string }> = {
  PENDING: { vi: 'Chờ duyệt', en: 'Pending approval' },
  ASSIGNED: { vi: 'Đã phân công', en: 'Assigned' },
  IN_PROGRESS: { vi: 'Đang xử lý', en: 'In progress' },
  COMPLETED: { vi: 'Đã hoàn thành (chờ nghiệm thu)', en: 'Completed (awaiting acceptance)' },
  CLOSED: { vi: 'Đã đóng', en: 'Closed' },
};

export async function executeBmbLookup(
  userId: string,
  intent: PersonalLookupIntent,
  locale: 'vi' | 'en' = 'vi',
  ticketQuery?: { code: string; message: string }
): Promise<PersonalLookupResult> {
  const isEn = locale === 'en';

  switch (intent) {
    case 'BMB_TICKET_CODE_REQUIRED':
    case 'BMB_TICKET_CODE_AMBIGUOUS':
    case 'BMB_TICKET_LOCATION_GUIDE':
    case 'BMB_FILTERED_COUNT_UNSUPPORTED': {
      const guidance = {
        BMB_TICKET_CODE_REQUIRED: isEn
          ? 'Please provide the ticket code or open the ticket in the Tickets tab.'
          : 'Vui lòng cung cấp mã phiếu hoặc mở phiếu cần xem trong tab “Sự cố”.',
        BMB_TICKET_CODE_AMBIGUOUS: isEn
          ? 'I found multiple ticket codes. Please specify which ticket you want to look up.'
          : 'Có nhiều mã trong câu hỏi. Vui lòng cho biết mã phiếu bạn muốn tra cứu.',
        BMB_TICKET_LOCATION_GUIDE: isEn
          ? 'Open the “Tickets” tab, select a ticket, then look for “Incident location” in its details.'
          : 'Vào tab “Sự cố”, chọn phiếu cần xem, rồi xem mục “Vị trí xảy ra” trong chi tiết phiếu.',
        BMB_FILTERED_COUNT_UNSUPPORTED: isEn
          ? 'The chatbot cannot verify a count for the conditions in your question. Please check the relevant records in the management console.'
          : 'Trợ lý chưa hỗ trợ xác minh số lượng theo điều kiện trong câu hỏi. Vui lòng kiểm tra các bản ghi liên quan trên màn hình quản trị.',
      };
      return { isPersonalData: false, intent, hasData: false, summaryText: guidance[intent] };
    }

    case 'BMB_SPECIFIC_TICKET': {
      if (!ticketQuery) throw new Error('Missing BMB ticket lookup query');
      const { code, message } = ticketQuery;
      const question = normalizeVietnamese(message);
      const asksLocation = /\b(?:vi tri|o dau|tang|toa|location|where|floor|building)\b/.test(question);
      const asksDescription = /\b(?:mo ta|nguoi bao (?:noi|ghi|viet)|describ\w*|description|reporter (?:say|write)|initial report)\b/.test(question);
      const asksStatus = /\b(?:trang thai|tien do|status|progress)\b/.test(question);
      const asksTechnician = /\b(?:ky thuat vien|ki thuat vien|ktv|ai phu trach|technician|assignee|who is assigned)\b/.test(question);
      const showOverview = !asksLocation && !asksDescription && !asksStatus && !asksTechnician;

      // The BMB ticket list allows authenticated BMB accounts to see all non-deleted incidents.
      const ticket = await prisma.incidentTicket.findFirst({
        where: { ticketCode: code, deletedAt: null },
        select: {
          ticketCode: true,
          title: true,
          locationNote: true,
          description: true,
          status: true,
          ...(asksTechnician && { assignedTech: { select: { fullName: true } } }),
        },
      });

      if (!ticket) {
        return {
          isPersonalData: true,
          intent,
          hasData: false,
          summaryText: isEn
            ? `No incident ticket with code ${code} was found in the records you can access. Please check the ticket code.`
            : `Không tìm thấy phiếu sự cố có mã ${code} trong phạm vi bạn được phép xem. Vui lòng kiểm tra lại mã phiếu.`,
        };
      }

      const lines = [isEn ? `Ticket **${ticket.ticketCode}** – ${ticket.title}` : `Phiếu **${ticket.ticketCode}** – ${ticket.title}`];
      if (asksLocation || showOverview) {
        const location = ticket.locationNote?.trim();
        lines.push(location
          ? `${isEn ? 'Incident location' : 'Vị trí xảy ra'}: ${location}`
          : isEn ? 'This incident ticket has no location information.' : 'Phiếu sự cố này chưa có thông tin vị trí.');
      }
      if (asksDescription || showOverview) {
        lines.push(`${isEn ? 'Original description' : 'Mô tả ban đầu của người báo'}: ${ticket.description}`);
      }
      if (asksStatus || showOverview) {
        lines.push(`${isEn ? 'Status' : 'Trạng thái'}: ${BMB_TICKET_STATUS[ticket.status][locale]}`);
      }
      if (asksTechnician) {
        lines.push(`${isEn ? 'Assigned technician' : 'Kỹ thuật viên phụ trách'}: ${ticket.assignedTech?.fullName ?? (isEn ? 'Unassigned' : 'Chưa phân công')}`);
      }
      return { isPersonalData: true, intent, hasData: true, summaryText: lines.join('\n') };
    }

    case 'BMB_MY_PROFILE': {
      const bmbUser = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          fullName: true,
          phone: true,
          email: true,
          role: true,
          createdAt: true,
        },
      });

      if (!bmbUser) {
        return {
          isPersonalData: true,
          intent,
          hasData: false,
          summaryText: isEn ? 'User profile not found.' : 'Không tìm thấy thông tin hồ sơ của bạn.',
        };
      }

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? `Your Management Account Profile:\n` +
            `• Full Name: **${bmbUser.fullName}**\n` +
            `• Role: **${bmbUser.role} (Building Management Board)**\n` +
            `• Phone: **${bmbUser.phone}**\n` +
            `• Email: **${bmbUser.email || 'None'}**`
          : `Thông tin tài khoản Quản trị của bạn:\n` +
            `• Họ và tên: **${bmbUser.fullName}**\n` +
            `• Vai trò: **Ban Quản Lý Tòa Nhà (BMB)**\n` +
            `• Số điện thoại: **${bmbUser.phone}**\n` +
            `• Email: **${bmbUser.email || 'Chưa cập nhật'}**\n` +
            `• Phạm vi: Cơ sở Đại học Duy Tân (Tòa E, F, G - 120 Hoàng Minh Thảo)`,
        minimalContext: { fullName: bmbUser.fullName, role: bmbUser.role },
      };
    }

    case 'BMB_MY_RESPONSIBILITIES': {
      const approvedCount = await prisma.incidentTicket.count({
        where: { deletedAt: null, bmbApprovedById: userId },
      });

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? `Your administrative activity:\n• You have approved/triaged **${approvedCount}** incident ticket(s) directly on your account.\n` +
            `For comprehensive building operations, please inspect the BMB Management Console.`
          : `Trách nhiệm quản lý gắn với tài khoản của bạn:\n` +
            `• Bạn đã trực tiếp tiếp nhận & phê duyệt xử lý cho **${approvedCount}** phiếu sự cố trong hệ thống.\n` +
            `Để xem danh sách điều phối toàn tòa nhà, duyệt chấm công KTV hoặc khóa bảng lương tháng, bạn vui lòng sử dụng các tab chuyên biệt trên thanh điều hướng BMB!`,
        minimalContext: { approvedCount },
      };
    }

    case 'BMB_RESIDENT_COUNT': {
      const residentCount = await prisma.user.count({
        where: { role: Role.RESIDENT, isActive: true },
      });
      const occupiedApartments = await prisma.apartment.count({
        where: { status: 'OCCUPIED' },
      });
      const totalApartments = await prisma.apartment.count();

      const summaryText = isEn
        ? `Current Resident Statistics (Real-time):\n` +
          `• Active residents: **${residentCount}** registered resident(s)\n` +
          `• Occupied apartments: **${occupiedApartments}** / **${totalApartments}** units\n` +
          `• Scope: Duy Tan University Campus (Blocks E, F, G - 120 Hoang Minh Thao)\n\n` +
          `*Note: For detailed resident roster and contact information, please access the "Apartments & Residents" tab on the BMB dashboard.*`
        : `Thống kê số lượng cư dân (Dữ liệu thời gian thực):\n` +
          `• Số lượng cư dân đang hoạt động: **${residentCount}** cư dân\n` +
          `• Căn hộ đang có người ở: **${occupiedApartments}** / **${totalApartments}** căn hộ\n` +
          `• Phạm vi: Cơ sở Đại học Duy Tân (Tòa E, F, G - 120 Hoàng Minh Thảo)\n\n` +
          `Để tra cứu danh sách hoặc thông tin liên hệ của từng cư dân, Ban Quản lý vui lòng mở tab "Căn hộ & Cư dân" trên giao diện quản trị!`;

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText,
        minimalContext: { residentCount, occupiedApartments, totalApartments },
      };
    }

    case 'BMB_APARTMENT_COUNT': {
      const totalApartments = await prisma.apartment.count();
      const occupiedCount = await prisma.apartment.count({ where: { status: 'OCCUPIED' } });
      const vacantCount = await prisma.apartment.count({ where: { status: 'VACANT' } });

      const apartments = await prisma.apartment.findMany({
        select: { apartmentCode: true, buildingBlock: true, floorNumber: true, status: true },
        orderBy: [{ buildingBlock: 'asc' }, { apartmentCode: 'asc' }],
      });

      const aptList = apartments.length > 0
        ? apartments.map((a) => `• Căn **${a.apartmentCode}** (${a.buildingBlock}, Tầng ${a.floorNumber}) - ${a.status === 'OCCUPIED' ? 'Đang ở' : 'Trống'}`).join('\n')
        : '• Chưa có căn hộ nào được khởi tạo trong hệ thống.';

      const summaryText = isEn
        ? `Apartment Statistics (Real-time):\n` +
          `• Total apartments: **${totalApartments}** unit(s)\n` +
          `• Occupied: **${occupiedCount}** | Vacant: **${vacantCount}**\n` +
          `• Registered apartments:\n${aptList}\n` +
          `• Scope: Duy Tan University Campus (Blocks E, F, G - 120 Hoang Minh Thao)`
        : `Thống kê căn hộ trong tòa nhà (Dữ liệu thời gian thực):\n` +
          `• Tổng số căn hộ: **${totalApartments}** căn hộ\n` +
          `• Đang có người ở: **${occupiedCount}** căn | Đang trống: **${vacantCount}** căn\n` +
          `• Danh sách căn hộ hiện hữu:\n${aptList}\n` +
          `• Phạm vi: Cơ sở Đại học Duy Tân (Tòa E, F, G - 120 Hoàng Minh Thảo)\n\n` +
          `Ban Quản lý có thể thêm mới căn hộ hoặc xuất mã QR tại phân hệ "Căn hộ & Cư dân".`;

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText,
        minimalContext: { totalApartments, occupiedCount, vacantCount },
      };
    }

    case 'BMB_INCIDENT_COUNT': {
      const tickets = await prisma.incidentTicket.findMany({
        where: { deletedAt: null },
        select: { id: true, status: true, finalPriority: true, aiSuggestedPriority: true },
      });

      const total = tickets.length;
      const pending = tickets.filter((t) => t.status === 'PENDING').length;
      const assigned = tickets.filter((t) => t.status === 'ASSIGNED').length;
      const inProgress = tickets.filter((t) => t.status === 'IN_PROGRESS').length;
      const completed = tickets.filter((t) => t.status === 'COMPLETED').length;
      const closed = tickets.filter((t) => t.status === 'CLOSED').length;
      const urgent = tickets.filter(
        (t) => (t.finalPriority === 'HIGH' || t.aiSuggestedPriority === 'HIGH') && t.status !== 'CLOSED'
      ).length;

      const summaryText = isEn
        ? `Real-time Building Incident Summary:\n` +
          `• Total incidents: **${total}** ticket(s)\n` +
          `• Pending triage (Needs attention): **${pending}**\n` +
          `• Assigned to technician: **${assigned}**\n` +
          `• In progress (Being fixed on-site): **${inProgress}**\n` +
          `• Completed (Awaiting resident acceptance): **${completed}**\n` +
          `• Closed / Verified: **${closed}**\n` +
          (urgent > 0 ? `Urgent active issues: **${urgent}**\n` : '') +
          `\nYou can dispatch technicians to pending tickets via the "Tickets" tab.`
        : `Thống kê tổng sự cố trong tòa nhà (Dữ liệu thời gian thực):\n` +
          `• Tổng số sự cố ghi nhận: **${total}** sự cố\n` +
          `• Chờ tiếp nhận & phân công: **${pending}** sự cố\n` +
          `• Đã phân công KTV: **${assigned}** sự cố\n` +
          `• Đang xử lý tại hiện trường: **${inProgress}** sự cố\n` +
          `• Đã hoàn thành (Chờ cư dân nghiệm thu): **${completed}** sự cố\n` +
          `• Đã đóng / Nghiệm thu xong: **${closed}** sự cố\n` +
          (urgent > 0 ? `Sự cố khẩn cấp đang mở: **${urgent}** sự cố\n` : '') +
          `\nBan Quản lý có thể vào tab "Sự cố" để kiểm tra và điều phối kỹ thuật viên cho các sự cố đang chờ tiếp nhận!`;

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText,
        minimalContext: { total, pending, assigned, inProgress, completed, closed, urgent },
      };
    }

    case 'BMB_TECHNICIAN_WORK_STATUS': {
      const todayDate = new Date().toISOString().slice(0, 10);
      const technicians = await prisma.user.findMany({
        where: { role: Role.TECHNICIAN, isActive: true },
        select: {
          id: true,
          fullName: true,
          isOnDuty: true,
          assignedTickets: {
            where: { deletedAt: null, status: 'IN_PROGRESS' },
            select: { id: true, ticketCode: true, title: true },
          },
        },
        orderBy: { fullName: 'asc' },
      });

      const todayAttendance = await prisma.attendanceLog.findMany({
        where: {
          date: todayDate,
          checkOut: null,
        },
        select: { technicianId: true, checkIn: true },
      });
      const checkedInTechIds = new Set(todayAttendance.map((a) => a.technicianId));

      // Phân loại KTV
      const workingOnSite: Array<{ name: string; ticketCount: number; tickets: string[] }> = [];
      const onDutyReady: Array<{ name: string }> = [];
      const offDuty: Array<{ name: string }> = [];

      for (const tech of technicians) {
        const activeTickets = tech.assignedTickets || [];
        const isActuallyOnDuty = tech.isOnDuty || checkedInTechIds.has(tech.id);

        if (activeTickets.length > 0) {
          workingOnSite.push({
            name: tech.fullName,
            ticketCount: activeTickets.length,
            tickets: activeTickets.map((t) => t.ticketCode || t.id.slice(0, 8)),
          });
        } else if (isActuallyOnDuty) {
          onDutyReady.push({ name: tech.fullName });
        } else {
          offDuty.push({ name: tech.fullName });
        }
      }

      const workingLines =
        workingOnSite.length > 0
          ? workingOnSite
              .map(
                (t) =>
                  `• **${t.name}**: Đang trực tiếp xử lý **${t.ticketCount}** sự cố (${t.tickets.join(', ')})`
              )
              .join('\n')
          : '• Hiện tại không có KTV nào đang sửa chữa tại hiện trường.';

      const readyLines =
        onDutyReady.length > 0
          ? onDutyReady.map((t) => `• **${t.name}** (Sẵn sàng nhận việc)`).join('\n')
          : '• Không có KTV nào trong ca trực đang chờ việc.';

      const offLines = offDuty.length > 0 ? offDuty.map((t) => t.name).join(', ') : 'Không có';

      const summaryText = isEn
        ? `Technician Duty & Work Status (Real-time):\n` +
          `**Active on-site (Fixing incidents):**\n${
            workingOnSite.length > 0
              ? workingOnSite
                  .map(
                    (t) =>
                      `• **${t.name}**: Currently resolving ${t.ticketCount} task(s) (${t.tickets.join(', ')})`
                  )
                  .join('\n')
              : '• None'
          }\n\n` +
          `**On-duty (Ready for dispatch):**\n${
            onDutyReady.length > 0 ? onDutyReady.map((t) => `• **${t.name}** (Ready)`).join('\n') : '• None'
          }\n\n` +
          `**Off-duty:** ${offLines}\n\n` +
          `*Note: For attendance records, check the BMB Technicians -> Attendance tab.*`
        : `Tình trạng ca trực & công việc của Kỹ thuật viên (Thời gian thực):\n` +
          `**KTV đang trực tiếp xử lý sự cố tại hiện trường:**\n${workingLines}\n\n` +
          `**KTV đang trong ca trực (Sẵn sàng tiếp nhận):**\n${readyLines}\n\n` +
          `**KTV ngoài ca trực:** ${offLines}\n\n` +
          `Ban Quản lý có thể xem chi tiết chấm công GPS và vị trí check-in của KTV tại tab "Kỹ thuật viên" > Lịch sử chấm công.`;

      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText,
        minimalContext: {
          workingOnSiteCount: workingOnSite.length,
          onDutyReadyCount: onDutyReady.length,
          offDutyCount: offDuty.length,
        },
      };
    }

    case 'BMB_MANAGEMENT_GUIDE': {
      return {
        isPersonalData: true,
        intent,
        hasData: true,
        summaryText: isEn
          ? 'Quick Guide for BMB Management Operations:\n' +
            '• **Manage Apartments & Residents**: Go to the "Apartments & Residents" tab (covering Buildings E, F, G) to view apartment status, repair history, and resident information.\n' +
            '• **Dispatch Technicians**: Go to the "Tickets" tab, tap any pending ticket, review AI priority and assigned technician suggestions, then tap "Assign".\n' +
            '• **Approve Attendance Explanations**: Go to "Technicians" -> Attendance log, tap the explanation item with anomalous GPS to approve or reject.\n' +
            '• **Lock Monthly Payroll**: Go to "Expenses & Payroll" -> Select month -> Tap "Lock Monthly Payroll". Once locked, attendance shifts for that month can no longer be edited.'
          : 'Hướng dẫn nhanh các tác vụ quản trị BMB:\n' +
            '• **Quản lý Căn hộ & Cư dân:** Vào tab "Căn hộ & Cư dân" để xem danh sách các căn hộ thuộc các tòa E, F, G, tra cứu lịch sử sửa chữa từng căn hoặc thêm/sửa thông tin cư trú.\n' +
            '• **Phân công KTV:** Vào tab "Sự cố", chọn phiếu cần xử lý, kiểm tra độ ưu tiên do AI gợi ý và kỹ năng KTV phù hợp, sau đó nhấn "Phân công".\n' +
            '• **Duyệt giải trình chấm công:** Vào mục "Kỹ thuật viên" > Lịch sử chấm công, chọn các ca có cảnh báo trôi GPS để xem lý do giải trình và bấm Duyệt/Từ chối.\n' +
            '• **Khóa bảng lương:** Vào mục "Chi phí & Bảng lương" > Chọn tháng > Bấm "Khóa bảng lương". Sau khi khóa, toàn bộ giờ công và số tiền thưởng tháng đó sẽ được bảo vệ cố định.',
      };
    }

    default:
      return {
        isPersonalData: false,
        intent: 'NOT_PERSONAL_QUERY',
        hasData: false,
        summaryText: '',
      };
  }
}
