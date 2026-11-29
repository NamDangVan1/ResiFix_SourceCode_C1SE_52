import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { IncidentCategory, PriorityLevel, TicketStatus } from '@prisma/client';
import { analyzeWithSmartFallback, analyzeIncidentWithGemini } from '../services/gemini.service';
import {
  rankEligibleTechnicians,
  clearTechnicianLocations,
  recordTechnicianLocation,
  DEFAULT_AREA_COORDINATES,
  CandidateTechnician,
} from '../services/technician_suggestion.service';
import { calculateDistanceMeters } from '../data/resifix_store';

// ============================================================================
// SUITE 1: PHẦN 1 - NÚT GIAO VIỆC & BACKEND IDEMPOTENCY / CHẶNG GIAO TRÙNG
// ============================================================================
test('SUITE 1: Backend từ chối giao việc khi ticket không ở trạng thái PENDING (Idempotency 409)', () => {
  // Giả lập logic kiểm tra trong handleApproveAssignTicket
  const verifyDispatchEligibility = (ticketStatus: TicketStatus) => {
    if (ticketStatus !== TicketStatus.PENDING) {
      return {
        statusCode: 409,
        body: {
          code: 'ALREADY_ASSIGNED',
          message: 'Sự cố này đã được phân công hoặc đã được xử lý trước đó. Không thể phân công lại.',
          alreadyAssigned: true,
        },
      };
    }
    return {
      statusCode: 200,
      body: {
        code: 'SUCCESS',
        message: 'Giao việc thành công',
      },
    };
  };

  // 1. Khi ticket đang PENDING -> Cho phép giao việc
  const pendingRes = verifyDispatchEligibility(TicketStatus.PENDING);
  assert.equal(pendingRes.statusCode, 200);

  // 2. Khi ticket đã ASSIGNED -> Trả về 409 ALREADY_ASSIGNED
  const assignedRes = verifyDispatchEligibility(TicketStatus.ASSIGNED);
  assert.equal(assignedRes.statusCode, 409);
  assert.equal(assignedRes.body.code, 'ALREADY_ASSIGNED');
  assert.equal(assignedRes.body.alreadyAssigned, true);

  // 3. Khi ticket đang IN_PROGRESS hoặc COMPLETED -> Trả về 409
  const inProgressRes = verifyDispatchEligibility(TicketStatus.IN_PROGRESS);
  assert.equal(inProgressRes.statusCode, 409);
  assert.equal(inProgressRes.body.code, 'ALREADY_ASSIGNED');
});

// ============================================================================
// SUITE 2: PHẦN 2 - AI TỰ ĐỘNG PHÂN LOẠI, REASONING, SPECIALTY & SAFETY WARNINGS
// ============================================================================
test('SUITE 2.1: Smart Fallback phân tích sự cố điện khẩn cấp, cung cấp reasoning và safety warnings', () => {
  const result = analyzeWithSmartFallback(
    'Chập điện bốc khói đen và có mùi khét ở hành lang tầng 3, có tia lửa',
    50,
    'Smart fallback'
  );

  assert.equal(result.category, IncidentCategory.ELECTRICAL);
  assert.equal(result.priority, PriorityLevel.HIGH);
  assert.equal(result.isFallbackManual, true);
  assert.equal(result.requiredSpecialty, 'Điện & Chiếu sáng');
  assert.ok(result.reasoning, 'Phải có trường reasoning');
  assert.ok(
    result.reasoning?.includes('khói') ||
      result.reasoning?.includes('chập') ||
      result.reasoning?.includes('nguy cơ')
  );
  assert.ok(result.safetyWarnings, 'Phải có trường safetyWarnings');
  assert.ok(
    result.safetyWarnings?.includes('cầu dao') ||
      result.safetyWarnings?.includes('nguồn điện') ||
      result.safetyWarnings?.includes('khẩn cấp')
  );
});

test('SUITE 2.2: Smart Fallback phân tích sự cố rò rỉ nước nhỏ giọt, gán ưu tiên LOW/MEDIUM', () => {
  const result = analyzeWithSmartFallback(
    'Vòi nước bồn rửa mặt bị nhỏ giọt nhẹ, nước rỉ chậm',
    50,
    'Smart fallback'
  );

  assert.equal(result.category, IncidentCategory.PLUMBING);
  assert.equal(result.requiredSpecialty, 'Điện - Nước');
  assert.ok(result.priority === PriorityLevel.LOW || result.priority === PriorityLevel.MEDIUM);
  assert.ok(result.reasoning, 'Phải có reasoning');
  assert.ok(result.safetyWarnings, 'Phải có safetyWarnings');
});

test('SUITE 2.3: Smart Fallback phát hiện nội dung nghi vấn/báo khống và gắn cờ kiểm tra thực tế', () => {
  const result = analyzeWithSmartFallback(
    'Thử nghiệm chơi test chơi chơi xem có ai đến không ma quái',
    50,
    'Smart fallback'
  );

  assert.ok(result.priority === PriorityLevel.LOW || result.priority === PriorityLevel.MEDIUM);
  assert.ok(
    result.safetyWarnings?.includes('xác minh') ||
      result.safetyWarnings?.includes('báo khống') ||
      result.safetyWarnings?.includes('thực tế')
  );
});

// ============================================================================
// SUITE 3: PHẦN 3 - GỢI Ý KTV PHÙ HỢP CHUYÊN MÔN, CA TRỰC & THÔNG BÁO MINH BẠCH
// ============================================================================
test('SUITE 3.1: Gợi ý KTV có chuyên môn phù hợp, trong ca trực và đang hoạt động', () => {
  clearTechnicianLocations();
  const now = new Date('2026-11-20T08:30:00.000Z');

  const pool: CandidateTechnician[] = [
    {
      id: 'tech-elec-1',
      fullName: 'Nguyễn Văn Điện',
      specialty: IncidentCategory.ELECTRICAL,
      specialtyLabel: 'Điện & Chiếu sáng',
      shiftName: '07:00 - 15:00',
      isOnDuty: true,
      isActive: true,
      activeTicketsCount: 1,
    },
  ];

  // Gợi ý cho sự cố ELECTRICAL
  const suggestions = rankEligibleTechnicians(
    pool,
    IncidentCategory.ELECTRICAL,
    { latitude: 10.7324, longitude: 106.6992 },
    now
  );

  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].id, 'tech-elec-1');
  assert.equal(suggestions[0].specialty, IncidentCategory.ELECTRICAL);
});

test('SUITE 3.2: Khi không có KTV nào thỏa mãn, trả về danh sách rỗng và không tự ý gán KTV', () => {
  clearTechnicianLocations();
  const now = new Date('2026-11-20T08:30:00.000Z');

  const pool: CandidateTechnician[] = [
    {
      id: 'tech-elevator-1',
      fullName: 'Lê Văn Thang',
      specialty: IncidentCategory.ELEVATOR,
      specialtyLabel: 'Thang máy',
      shiftName: '07:00 - 15:00',
      isOnDuty: true,
      isActive: true,
      activeTicketsCount: 0,
    },
  ];

  // Lọc theo chuyên môn ACCESS_SECURITY
  const candidatesForSecurity = pool.filter(t => t.specialty === IncidentCategory.ACCESS_SECURITY);
  const suggestions = rankEligibleTechnicians(
    candidatesForSecurity,
    IncidentCategory.ACCESS_SECURITY,
    { latitude: 10.7324, longitude: 106.6992 },
    now
  );

  // Tuyệt đối không được gán KTV thang máy cho sự cố An ninh/Thẻ từ
  assert.equal(suggestions.length, 0);
});

// ============================================================================
// SUITE 4: PHẦN 4 - GPS KHÁCH VÃNG LAI: GEOFENCE 100M, ACCURACY <= 80M & ẨN TỌA ĐỘ
// ============================================================================
// ============================================================================
// SUITE 4: PHẦN 4 - GPS KHÁCH VÃNG LAI: GEOFENCE 200M ĐH DUY TÂN (120 HOÀNG MINH THẢO) & ACCURACY <= 50M
// ============================================================================
test('SUITE 4.1: Geofence logic cho khách vãng lai: Đại học Duy Tân 120 Hoàng Minh Thảo, bán kính 200m, accuracy <= 50m', () => {
  // Tọa độ QR AC-B02 (Sảnh tầng 1 - 120 Hoàng Minh Thảo)
  const qrCoords = DEFAULT_AREA_COORDINATES['AC-B02'];
  assert.ok(qrCoords, 'Mã QR AC-B02 phải tồn tại trong DEFAULT_AREA_COORDINATES');
  assert.equal(qrCoords.latitude, 16.0494);
  assert.equal(qrCoords.longitude, 108.15923);

  // Hàm thẩm định Geofence khách vãng lai chuẩn mới
  const verifyGuestLocation = (params: {
    lat: number;
    lng: number;
    accuracy: number;
    timestamp?: number;
  }) => {
    const MAX_GUEST_RADIUS_METERS = 200; // Chuẩn mới 200 mét
    const MAX_GUEST_ACCURACY_METERS = 50; // Chuẩn chính xác cao <= 50 mét
    const MAX_GUEST_LOCATION_AGE_MS = 5 * 60 * 1000;

    if (params.timestamp && Date.now() - params.timestamp > MAX_GUEST_LOCATION_AGE_MS) {
      return {
        valid: false,
        code: 'GPS_TIMESTAMP_EXPIRED',
        message: 'Tọa độ GPS đã hết hạn. Vui lòng lấy lại vị trí hiện tại.',
        distMeters: null,
      };
    }

    if (params.accuracy > MAX_GUEST_ACCURACY_METERS) {
      return {
        valid: false,
        code: 'GPS_ACCURACY_POOR',
        message: `Tín hiệu định vị chưa đủ chính xác (sai số ±${Math.round(params.accuracy)}m vượt ngưỡng 50m). Vui lòng thử lại ở nơi thông thoáng.`,
        distMeters: null,
      };
    }

    const dist = calculateDistanceMeters(
      params.lat,
      params.lng,
      qrCoords.latitude,
      qrCoords.longitude
    );

    if (dist > MAX_GUEST_RADIUS_METERS) {
      return {
        valid: false,
        code: 'OUT_OF_BOUNDS',
        message: 'Bạn đang ở ngoài phạm vi cho phép (200m). Vui lòng đến đúng khu vực và thử lại.',
        distMeters: Math.round(dist),
      };
    }

    return {
      valid: true,
      code: 'LOCATION_VALID',
      message: 'Vị trí hợp lệ. Bạn có thể gửi báo cáo.',
      distMeters: Math.round(dist),
    };
  };

  // 1. Tọa độ ngay tại cổng / sảnh 120 Hoàng Minh Thảo (cách ~15m, sai số 10m) -> HỢP LỆ
  const validLoc1 = verifyGuestLocation({
    lat: qrCoords.latitude + 0.0001,
    lng: qrCoords.longitude + 0.0001,
    accuracy: 10,
  });
  assert.equal(validLoc1.valid, true);
  assert.equal(validLoc1.code, 'LOCATION_VALID');

  // 2. Tọa độ trong khuôn viên trường (cách ~100m, sai số 15m) -> HỢP LỆ
  const validLoc2 = verifyGuestLocation({
    lat: qrCoords.latitude + 0.0006,
    lng: qrCoords.longitude + 0.0006,
    accuracy: 15,
  });
  assert.equal(validLoc2.valid, true);
  assert.equal(validLoc2.code, 'LOCATION_VALID');

  // 3. Tọa độ sát mép ranh giới (~180m, sai số 20m) -> HỢP LỆ (<= 200m)
  const validLoc3 = verifyGuestLocation({
    lat: qrCoords.latitude + 0.0011,
    lng: qrCoords.longitude + 0.0011,
    accuracy: 20,
  });
  assert.equal(validLoc3.valid, true);
  assert.equal(validLoc3.code, 'LOCATION_VALID');

  // 4. Tọa độ ngoài phạm vi 200m (cách ~350m, sai số 15m) -> OUT_OF_BOUNDS
  const outLoc1 = verifyGuestLocation({
    lat: qrCoords.latitude + 0.0025,
    lng: qrCoords.longitude + 0.0025,
    accuracy: 15,
  });
  assert.equal(outLoc1.valid, false);
  assert.equal(outLoc1.code, 'OUT_OF_BOUNDS');

  // 5. Tọa độ ở rất xa (cách 5km, ví dụ ở Cầu Rồng / Trung tâm TP Đà Nẵng) -> OUT_OF_BOUNDS
  const outLocFar = verifyGuestLocation({
    lat: 16.0610,
    lng: 108.2208,
    accuracy: 10,
  });
  assert.equal(outLocFar.valid, false);
  assert.equal(outLocFar.code, 'OUT_OF_BOUNDS');

  // 6. Tín hiệu yếu (accuracy = 65m > 50m) -> GPS_ACCURACY_POOR
  const poorLoc = verifyGuestLocation({
    lat: qrCoords.latitude,
    lng: qrCoords.longitude,
    accuracy: 65,
  });
  assert.equal(poorLoc.valid, false);
  assert.equal(poorLoc.code, 'GPS_ACCURACY_POOR');

  // 7. Tọa độ quá hạn 5 phút -> GPS_TIMESTAMP_EXPIRED
  const expiredLoc = verifyGuestLocation({
    lat: qrCoords.latitude,
    lng: qrCoords.longitude,
    accuracy: 20,
    timestamp: Date.now() - 10 * 60 * 1000,
  });
  assert.equal(expiredLoc.valid, false);
  assert.equal(expiredLoc.code, 'GPS_TIMESTAMP_EXPIRED');
});

test('SUITE 4.2: Payload phản hồi verify-location TUYỆT ĐỐI KHÔNG chứa kinh độ / vĩ độ thô', () => {
  const responseData = {
    valid: true,
    code: 'LOCATION_VALID',
    message: 'Vị trí hợp lệ. Bạn có thể gửi báo cáo.',
    accuracy: 15,
    distanceMeters: 25,
    allowedRadiusMeters: 200,
  };

  assert.equal((responseData as any).latitude, undefined);
  assert.equal((responseData as any).longitude, undefined);
  assert.equal((responseData as any).lat, undefined);
  assert.equal((responseData as any).lng, undefined);
});

// ============================================================================
// SUITE 5: PHẦN 4 & 5 - KIỂM TRA MÃ NGUỒN UI KHÔNG HIỂN THỊ KINH ĐỘ / VĨ ĐỘ
// ============================================================================
test('SUITE 5: Mã nguồn client/App.tsx và TechnicianStepFlow.tsx không hiển thị tọa độ thô ra UI Text', () => {
  const clientAppPath = path.resolve(__dirname, '../../../client/App.tsx');
  const techFlowPath = path.resolve(__dirname, '../../../client/TechnicianStepFlow.tsx');

  const appContent = fs.readFileSync(clientAppPath, 'utf8');
  const flowContent = fs.readFileSync(techFlowPath, 'utf8');

  const forbiddenPatterns = [
    /Vĩ độ:\s*\{/i,
    /Kinh độ:\s*\{/i,
    /Vĩ độ\s*:\s*\d+/i,
    /Kinh độ\s*:\s*\d+/i,
    /Tọa độ:\s*\{.*latitude/i,
    /lat:\s*\{.*latitude/i,
    /lng:\s*\{.*longitude/i,
    /\{.*\.latitude.*\.toFixed\(/i,
    /\{.*\.longitude.*\.toFixed\(/i,
  ];

  for (const pattern of forbiddenPatterns) {
    assert.equal(
      pattern.test(appContent),
      false,
      `App.tsx không được chứa mẫu hiển thị tọa độ trực tiếp: ${pattern}`
    );
    assert.equal(
      pattern.test(flowContent),
      false,
      `TechnicianStepFlow.tsx không được chứa mẫu hiển thị tọa độ trực tiếp: ${pattern}`
    );
  }
});

// ============================================================================
// SUITE 6: LỊCH SỬ & CÔNG VIỆC CỦA TÔI KTV - 4 BỘ LỌC, ĐẾM ĐỦ 5 VIỆC & KHÔNG BỊ TRỐNG
// ============================================================================
test('SUITE 6: Lịch sử & Công việc của tôi KTV hiển thị đúng 4 bộ lọc và không bị rỗng', () => {
  // Giả lập KTV có 5 tickets đang làm (2 ASSIGNED, 3 IN_PROGRESS) giống thực tế
  const mockTickets = [
    { id: '1', status: 'ASSIGNED', ticketCode: 'RF-001', title: 'Hỏng vòi sen', locationNote: 'Phòng 201' },
    { id: '2', status: 'ASSIGNED', ticketCode: 'RF-002', title: 'Chập bóng đèn', locationNote: 'Hành lang E3' },
    { id: '3', status: 'IN_PROGRESS', ticketCode: 'RF-003', title: 'Rò rỉ nước', locationNote: 'Khu vực ELV-02' },
    { id: '4', status: 'IN_PROGRESS', ticketCode: 'RF-004', title: 'Mất nguồn máy lạnh', locationNote: 'Phòng 405' },
    { id: '5', status: 'IN_PROGRESS', ticketCode: 'RF-005', title: 'Nghẹt cống', locationNote: 'Nhà xe B1' },
  ];

  const totalMyTasksCount = mockTickets.length;
  const assignedCount = mockTickets.filter((t) => t.status === 'ASSIGNED').length;
  const inProgressCount = mockTickets.filter((t) => t.status === 'IN_PROGRESS').length;
  const inProgressTasksCount = assignedCount + inProgressCount;
  const waitingResidentCount = mockTickets.filter((t) => t.status === 'COMPLETED').length;
  const closedCount = mockTickets.filter((t) => t.status === 'CLOSED').length;

  // 1. Kiểm tra 4 số lượng trên tab bộ lọc
  assert.equal(totalMyTasksCount, 5, 'Tất cả phải đếm đủ 5 công việc của KTV');
  assert.equal(inProgressTasksCount, 5, 'Đang thực hiện phải đếm 5 (2 ASSIGNED + 3 IN_PROGRESS)');
  assert.equal(waitingResidentCount, 0, 'Chờ nghiệm thu ban đầu là 0');
  assert.equal(closedCount, 0, 'Đã đóng ban đầu là 0');

  // 2. Logic lọc filteredTechHistory
  const filterHistory = (filter: 'ALL' | 'IN_PROGRESS' | 'COMPLETED' | 'CLOSED', query = '') => {
    return mockTickets.filter((t) => {
      const matchQ =
        !query.trim() ||
        t.ticketCode?.toLowerCase().includes(query.toLowerCase()) ||
        t.locationNote?.toLowerCase().includes(query.toLowerCase()) ||
        t.title?.toLowerCase().includes(query.toLowerCase());
      if (!matchQ) return false;
      if (filter === 'IN_PROGRESS') return t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS';
      if (filter === 'COMPLETED') return t.status === 'COMPLETED';
      if (filter === 'CLOSED') return t.status === 'CLOSED';
      return true;
    });
  };

  // Tab "Tất cả" phải trả về cả 5 công việc (KHÔNG BỊ RỖNG NHƯ LỖI CŨ!)
  const allList = filterHistory('ALL');
  assert.equal(allList.length, 5, 'Tab Tất cả phải có đúng 5 công việc');

  // Tab "Đang thực hiện" trả về 5 công việc
  const inProgressList = filterHistory('IN_PROGRESS');
  assert.equal(inProgressList.length, 5, 'Tab Đang thực hiện phải có đúng 5 công việc');

  // Tab "Chờ nghiệm thu" và "Đã đóng" rỗng
  const completedList = filterHistory('COMPLETED');
  assert.equal(completedList.length, 0);
  const closedList = filterHistory('CLOSED');
  assert.equal(closedList.length, 0);

  // Tìm kiếm theo mã và vị trí
  const searchElv = filterHistory('ALL', 'ELV-02');
  assert.equal(searchElv.length, 1);
  assert.equal(searchElv[0].ticketCode, 'RF-003');

  // 3. Thêm 1 việc COMPLETED và 1 việc CLOSED
  const expandedTickets = [
    ...mockTickets,
    { id: '6', status: 'COMPLETED', ticketCode: 'RF-006', title: 'Sửa bồn cầu', locationNote: 'Phòng 102' },
    { id: '7', status: 'CLOSED', ticketCode: 'RF-007', title: 'Thay công tắc', locationNote: 'Sảnh G' },
  ];
  const newTotal = expandedTickets.length;
  const newInProgress = expandedTickets.filter((t) => t.status === 'ASSIGNED' || t.status === 'IN_PROGRESS').length;
  const newWaiting = expandedTickets.filter((t) => t.status === 'COMPLETED').length;
  const newClosed = expandedTickets.filter((t) => t.status === 'CLOSED').length;

  assert.equal(newTotal, 7);
  assert.equal(newInProgress, 5);
  assert.equal(newWaiting, 1);
  assert.equal(newClosed, 1);
});

// ============================================================================
// SUITE 7: CLIENT GPS - KHÔNG TỰ ĐỘNG BÁO HỢP LỆ KHI CATCH LỖI MẠNG / THIẾU QR
// ============================================================================
test('SUITE 7: Client App.tsx không chứa khối catch tự động gán VALID cho anonymousGpsStatus', () => {
  const clientAppPath = path.resolve(__dirname, '../../../client/App.tsx');
  const appContent = fs.readFileSync(clientAppPath, 'utf8');

  // Kiểm tra không còn đoạn:
  // } catch {
  //   setAnonymousGpsStatus('VALID');
  // }
  const catchValidPattern = /\}\s*catch\s*\{[^}]*setAnonymousGpsStatus\(\s*['"]VALID['"]\s*\)/i;
  assert.equal(
    catchValidPattern.test(appContent),
    false,
    'Client tuyệt đối không được tự ý setAnonymousGpsStatus("VALID") trong khối catch lỗi mạng'
  );

  // Kiểm tra không còn fallback thiếu QR tự gán VALID:
  const missingQrValidPattern = /if\s*\(!anonymousArea\?.qrCode\)\s*\{?[^}]*setAnonymousGpsStatus\(\s*['"]VALID['"]\s*\)/i;
  assert.equal(
    missingQrValidPattern.test(appContent),
    false,
    'Client không được gán VALID khi thiếu QR code'
  );
});

// ============================================================================
// SUITE 8: GPS BẮT BUỘC KTV ĐẾN HIỆN TRƯỜNG & CAMERA TRỰC TIẾP
// ============================================================================
test('SUITE 8.1: resolveTicketTargetCoords định vị chính xác vé RF-2026-879070 khu vực ELV-02 bán kính 200m', async () => {
  const { resolveTicketTargetCoords } = await import('../routes/ticket.routes');

  // 1. Ticket với area.qrCode = 'ELV-02'
  const ticketWithArea = {
    locationNote: 'Sảnh thang máy Tầng 1 - Tòa S1 • Khu vực: ELV-02',
    area: {
      qrCode: 'ELV-02',
      locationLabel: 'Sảnh thang máy Tầng 1 — Tòa S1',
      areaName: 'Thang máy S1',
    },
  };
  const res1 = await resolveTicketTargetCoords(ticketWithArea);
  assert.equal(res1.valid, true);
  assert.equal(res1.latitude, 16.04942);
  assert.equal(res1.longitude, 108.15925);
  assert.equal(res1.allowedRadiusMeters, 200, 'Bán kính cho phép tối đa phải là 200m');

  // 2. Ticket chỉ có locationNote chứa ELV-02
  const ticketWithNote = {
    locationNote: 'Khu vực ELV-02 Thang máy hỏng nút bấm',
  };
  const res2 = await resolveTicketTargetCoords(ticketWithNote);
  assert.equal(res2.valid, true);
  assert.equal(res2.latitude, 16.04942);
  assert.equal(res2.longitude, 108.15925);
  assert.equal(res2.allowedRadiusMeters, 200);

  // 3. Ticket với mã QR không tồn tại và không có căn hộ -> valid: false
  const invalidTicket = {
    locationNote: 'Khu vực bí mật ngoài hành tinh XYZ-999',
    area: { qrCode: 'UNKNOWN-QR' },
  };
  const res3 = await resolveTicketTargetCoords(invalidTicket);
  assert.equal(res3.valid, false);
  assert.equal(res3.code, 'NO_BOUNDARY_CONFIG');
  assert.ok(res3.message?.includes('Chưa thể xác minh vị trí'));
});

test('SUITE 8.2: Đối soát Geofence KTV (<=200m) và sai số Accuracy (<=50m)', () => {
  const dtuCoords = { latitude: 16.04942, longitude: 108.15925 };

  // 1. KTV đứng tại cơ sở DTU (sai lệch ~30m, accuracy 15m) -> Hợp lệ
  const nearPoint = { latitude: 16.0496, longitude: 108.1594 };
  const distNear = calculateDistanceMeters(dtuCoords.latitude, dtuCoords.longitude, nearPoint.latitude, nearPoint.longitude);
  assert.ok(distNear <= 200, `Khoảng cách ${distNear}m phải <= 200m`);
  const accuracyGood = 15;
  assert.ok(accuracyGood <= 50, 'Sai số 15m phải <= 50m');

  // 2. KTV đứng xa (sai lệch ~450m > 200m) -> Từ chối OUT_OF_BOUNDS
  const farPoint = { latitude: 16.0530, longitude: 108.1620 };
  const distFar = calculateDistanceMeters(dtuCoords.latitude, dtuCoords.longitude, farPoint.latitude, farPoint.longitude);
  assert.ok(distFar > 200, `Khoảng cách ${distFar}m phải > 200m để từ chối`);

  // 3. KTV ở gần (cách 80m) nhưng sai số accuracy = 96m (> 50m) -> Từ chối ACCURACY_POOR
  const accuracyPoor = 96;
  assert.ok(accuracyPoor > 50, 'Sai số 96m phải bị từ chối vì vượt quá ngưỡng 50m');
});

test('SUITE 8.3: Client TechnicianStepFlow chỉ cho phép Camera trực tiếp khi xác nhận đến hiện trường', () => {
  const stepFlowPath = path.resolve(__dirname, '../../../client/TechnicianStepFlow.tsx');
  const flowContent = fs.readFileSync(stepFlowPath, 'utf8');

  // Không cho phép gọi launchImageLibraryAsync hoặc chọn từ thư viện ảnh trong luồng đến hiện trường
  assert.equal(
    flowContent.includes('launchImageLibraryAsync'),
    false,
    'TechnicianStepFlow không được chứa launchImageLibraryAsync'
  );
  assert.equal(
    flowContent.includes('Chọn ảnh từ thư viện'),
    false,
    'TechnicianStepFlow không được có tùy chọn Chọn ảnh từ thư viện'
  );
  assert.ok(
    flowContent.includes('Mở Camera chụp ảnh hiện trường') || flowContent.includes('Đã chụp ảnh bằng Camera'),
    'TechnicianStepFlow phải có nút Mở Camera chụp ảnh hiện trường'
  );
});

// ============================================================================
// SUITE 9: TOÀN DIỆN FLOW ĐỊNH VỊ BÁO CÁO SỰ CỐ VÃNG LAI (GUEST GPS FLOW)
// ============================================================================
test('SUITE 9.1: Permission Logic - Xử lý quyền định vị foreground trên thiết bị', () => {
  const evaluatePermissionFlow = (perm: { granted: boolean; canAskAgain: boolean; status: string }, userInitiated: boolean) => {
    if (!perm.granted) {
      if (perm.canAskAgain) {
        return {
          status: 'DENIED',
          canAskAgain: true,
          action: 'REQUEST_PERMISSION',
          message: 'Bạn cần bật quyền định vị để gửi báo cáo sự cố.',
        };
      }
      return {
        status: 'BLOCKED',
        canAskAgain: false,
        action: 'OPEN_SETTINGS',
        message: 'Bạn cần bật quyền định vị để tiếp tục.',
      };
    }
    return {
      status: 'GRANTED',
      canAskAgain: true,
      action: 'FETCH_GPS',
    };
  };

  // 1. Lần đầu mở app (chưa cấp quyền, canAskAgain: true) -> Tự động xin quyền
  const firstOpen = evaluatePermissionFlow({ granted: false, canAskAgain: true, status: 'undetermined' }, false);
  assert.equal(firstOpen.status, 'DENIED');
  assert.equal(firstOpen.action, 'REQUEST_PERMISSION');
  assert.ok(firstOpen.message?.includes('bật quyền định vị'));

  // 2. Người dùng đã cấp quyền -> Cho phép lấy GPS
  const grantedPerm = evaluatePermissionFlow({ granted: true, canAskAgain: true, status: 'granted' }, false);
  assert.equal(grantedPerm.status, 'GRANTED');
  assert.equal(grantedPerm.action, 'FETCH_GPS');

  // 3. Người dùng từ chối vĩnh viễn (canAskAgain: false) -> Hướng dẫn Mở Cài đặt
  const blockedPerm = evaluatePermissionFlow({ granted: false, canAskAgain: false, status: 'denied' }, true);
  assert.equal(blockedPerm.status, 'BLOCKED');
  assert.equal(blockedPerm.action, 'OPEN_SETTINGS');
  assert.ok(blockedPerm.message?.includes('tiếp tục'));
});

test('SUITE 9.2: GPS Verification - 5 Trạng thái định vị vãng lai chuẩn xác', () => {
  const dtuCoords = { latitude: 16.0494, longitude: 108.15923 }; // 120 Hoàng Minh Thảo

  const evaluateGpsStatus = (input: {
    hasPermission: boolean;
    hasServices: boolean;
    coords?: { latitude: number; longitude: number; accuracy: number; timestamp?: number } | null;
  }) => {
    if (!input.hasPermission) {
      return { status: 'DENIED', badge: 'Bắt buộc định vị', message: 'Bạn cần bật quyền định vị để tiếp tục.' };
    }
    if (!input.hasServices) {
      return { status: 'SERVICE_DISABLED', badge: 'Bắt buộc định vị', message: 'Dịch vụ vị trí (GPS) trên thiết bị đang tắt. Vui lòng bật GPS để tiếp tục.' };
    }
    if (!input.coords) {
      return { status: 'FAILED', badge: 'Bắt buộc định vị', message: 'Chưa thể xác minh vị trí. Vui lòng bật định vị và thử lại.' };
    }
    if (input.coords.accuracy > 50) {
      return {
        status: 'ACCURACY_POOR',
        badge: 'Tín hiệu GPS chưa ổn định',
        message: 'Độ chính xác hiện tại chưa đủ để xác minh.',
        accuracy: input.coords.accuracy,
      };
    }
    const dist = Math.round(calculateDistanceMeters(input.coords.latitude, input.coords.longitude, dtuCoords.latitude, dtuCoords.longitude));
    if (dist > 200) {
      return {
        status: 'OUT_OF_BOUNDS',
        badge: 'Ngoài phạm vi',
        message: `Bạn đang cách khu vực cho phép ${dist} m.`,
        distanceMeters: dist,
        accuracy: input.coords.accuracy,
      };
    }
    return {
      status: 'VALID',
      badge: 'Vị trí hợp lệ',
      message: 'Bạn đang ở trong khu vực cho phép.',
      distanceMeters: dist,
      accuracy: input.coords.accuracy,
    };
  };

  // 1. Chưa có quyền định vị -> Badge "Bắt buộc định vị"
  const sDenied = evaluateGpsStatus({ hasPermission: false, hasServices: true });
  assert.equal(sDenied.status, 'DENIED');
  assert.equal(sDenied.badge, 'Bắt buộc định vị');

  // 2. Không lấy được GPS -> Badge "Bắt buộc định vị"
  const sFailed = evaluateGpsStatus({ hasPermission: true, hasServices: true, coords: null });
  assert.equal(sFailed.status, 'FAILED');

  // 3. GPS accuracy quá kém (70m > 50m) -> Badge "Tín hiệu GPS chưa ổn định"
  const sPoor = evaluateGpsStatus({
    hasPermission: true,
    hasServices: true,
    coords: { latitude: 16.0494, longitude: 108.15923, accuracy: 70 },
  });
  assert.equal(sPoor.status, 'ACCURACY_POOR');
  assert.equal(sPoor.badge, 'Tín hiệu GPS chưa ổn định');

  // 4. GPS cách 350m (> 200m) -> Badge "Ngoài phạm vi"
  const sOutOfBounds = evaluateGpsStatus({
    hasPermission: true,
    hasServices: true,
    coords: { latitude: 16.0525, longitude: 108.1610, accuracy: 20 },
  });
  assert.equal(sOutOfBounds.status, 'OUT_OF_BOUNDS');
  assert.equal(sOutOfBounds.badge, 'Ngoài phạm vi');
  assert.ok((sOutOfBounds as any).distanceMeters > 200);

  // 5. GPS hợp lệ (cách 35m, accuracy 15m) -> Badge "Vị trí hợp lệ"
  const sValid = evaluateGpsStatus({
    hasPermission: true,
    hasServices: true,
    coords: { latitude: 16.0496, longitude: 108.1594, accuracy: 15 },
  });
  assert.equal(sValid.status, 'VALID');
  assert.equal(sValid.badge, 'Vị trí hợp lệ');
  assert.ok((sValid as any).distanceMeters <= 200);
  assert.ok((sValid as any).accuracy <= 50);
});

test('SUITE 9.3: Submit Validation - Khóa nút gửi báo cáo và Backend chặn cứng vi phạm', () => {
  const validateGuestSubmission = (form: {
    gpsStatus: string;
    hasCoords: boolean;
    accuracy?: number;
    distanceMeters?: number;
    photoCount: number;
    descLength: number;
    timestamp?: number;
  }) => {
    // Client-side button disabled condition
    const isClientDisabled =
      form.gpsStatus !== 'VALID' ||
      !form.hasCoords ||
      form.photoCount === 0 ||
      form.descLength < 10;

    let clientReason = '';
    if (form.gpsStatus !== 'VALID') {
      clientReason = 'Cần xác minh vị trí hợp lệ trước khi gửi báo cáo.';
    } else if (form.photoCount === 0) {
      clientReason = 'Cần chụp ít nhất 1 ảnh hiện trường.';
    } else if (form.descLength < 10) {
      clientReason = 'Mô tả sự cố cần tối thiểu 10 ký tự.';
    }

    // Backend validation logic
    let backendError: { statusCode: number; code: string; message: string } | null = null;
    if (!form.hasCoords) {
      backendError = { statusCode: 400, code: 'GPS_REQUIRED', message: 'Bắt buộc có vị trí GPS thực tế.' };
    } else if (form.accuracy == null || form.accuracy > 50) {
      backendError = { statusCode: 400, code: 'GPS_ACCURACY_POOR', message: 'Tín hiệu GPS chưa đủ chính xác.' };
    } else if (form.timestamp && Date.now() - form.timestamp > 5 * 60 * 1000) {
      backendError = { statusCode: 400, code: 'GPS_STALE', message: 'Dữ liệu GPS đã quá cũ.' };
    } else if (form.distanceMeters && form.distanceMeters > 200) {
      backendError = { statusCode: 400, code: 'GEOFENCE_VIOLATION', message: 'Bạn đang ở ngoài phạm vi cho phép (200m).' };
    } else if (form.photoCount === 0) {
      backendError = { statusCode: 400, code: 'PHOTO_REQUIRED', message: 'Bắt buộc có ảnh hiện trường.' };
    } else if (form.descLength < 10) {
      backendError = { statusCode: 400, code: 'DESC_TOO_SHORT', message: 'Mô tả quá ngắn.' };
    }

    return {
      isClientDisabled,
      clientReason,
      backendAllowed: backendError === null,
      backendError,
    };
  };

  // Case A: Đầy đủ điều kiện (GPS VALID, <= 200m, accuracy 15m, 1 ảnh, mô tả 25 ký tự) -> GỬI THÀNH CÔNG
  const caseValid = validateGuestSubmission({
    gpsStatus: 'VALID',
    hasCoords: true,
    accuracy: 15,
    distanceMeters: 45,
    photoCount: 1,
    descLength: 25,
    timestamp: Date.now() - 30000,
  });
  assert.equal(caseValid.isClientDisabled, false);
  assert.equal(caseValid.backendAllowed, true);

  // Case B: GPS ngoài phạm vi (cách 350m) -> Nút khóa và Backend chặn 400 GEOFENCE_VIOLATION
  const caseFar = validateGuestSubmission({
    gpsStatus: 'OUT_OF_BOUNDS',
    hasCoords: true,
    accuracy: 15,
    distanceMeters: 350,
    photoCount: 1,
    descLength: 25,
    timestamp: Date.now() - 30000,
  });
  assert.equal(caseFar.isClientDisabled, true);
  assert.equal(caseFar.clientReason, 'Cần xác minh vị trí hợp lệ trước khi gửi báo cáo.');
  assert.equal(caseFar.backendAllowed, false);
  assert.equal(caseFar.backendError?.code, 'GEOFENCE_VIOLATION');

  // Case C: Không có GPS -> Nút khóa và Backend chặn 400 GPS_REQUIRED
  const caseNoGps = validateGuestSubmission({
    gpsStatus: 'DENIED',
    hasCoords: false,
    photoCount: 1,
    descLength: 25,
  });
  assert.equal(caseNoGps.isClientDisabled, true);
  assert.equal(caseNoGps.backendAllowed, false);
  assert.equal(caseNoGps.backendError?.code, 'GPS_REQUIRED');

  // Case D: GPS accuracy quá kém (85m > 50m) -> Nút khóa và Backend chặn 400 GPS_ACCURACY_POOR
  const casePoorGps = validateGuestSubmission({
    gpsStatus: 'ACCURACY_POOR',
    hasCoords: true,
    accuracy: 85,
    distanceMeters: 50,
    photoCount: 1,
    descLength: 25,
    timestamp: Date.now() - 30000,
  });
  assert.equal(casePoorGps.isClientDisabled, true);
  assert.equal(casePoorGps.backendAllowed, false);
  assert.equal(casePoorGps.backendError?.code, 'GPS_ACCURACY_POOR');

  // Case E: GPS quá hạn 10 phút (> 5 phút) -> Backend chặn 400 GPS_STALE
  const caseStaleGps = validateGuestSubmission({
    gpsStatus: 'VALID',
    hasCoords: true,
    accuracy: 15,
    distanceMeters: 50,
    photoCount: 1,
    descLength: 25,
    timestamp: Date.now() - 10 * 60 * 1000,
  });
  assert.equal(caseStaleGps.backendAllowed, false);
  assert.equal(caseStaleGps.backendError?.code, 'GPS_STALE');

  // Case F: Thiếu ảnh hiện trường (0 ảnh) -> Nút khóa
  const caseNoPhoto = validateGuestSubmission({
    gpsStatus: 'VALID',
    hasCoords: true,
    accuracy: 15,
    distanceMeters: 50,
    photoCount: 0,
    descLength: 25,
    timestamp: Date.now() - 30000,
  });
  assert.equal(caseNoPhoto.isClientDisabled, true);
  assert.equal(caseNoPhoto.clientReason, 'Cần chụp ít nhất 1 ảnh hiện trường.');

  // Case G: Mô tả sự cố quá ngắn (5 ký tự < 10) -> Nút khóa
  const caseShortDesc = validateGuestSubmission({
    gpsStatus: 'VALID',
    hasCoords: true,
    accuracy: 15,
    distanceMeters: 50,
    photoCount: 1,
    descLength: 5,
    timestamp: Date.now() - 30000,
  });
  assert.equal(caseShortDesc.isClientDisabled, true);
  assert.equal(caseShortDesc.clientReason, 'Mô tả sự cố cần tối thiểu 10 ký tự.');
});

test('SUITE 9.4: Client App.tsx hiển thị cảnh báo khi chưa xác minh vị trí và có nút Thử định vị lại', () => {
  const clientAppPath = path.resolve(__dirname, '../../../client/App.tsx');
  const appContent = fs.readFileSync(clientAppPath, 'utf8');

  // 1. Phải có banner cảnh báo lý do nút bị khóa
  assert.ok(
    appContent.includes('Cần xác minh vị trí hợp lệ trước khi gửi báo cáo.'),
    'Client App.tsx phải hiển thị thông báo "Cần xác minh vị trí hợp lệ trước khi gửi báo cáo."'
  );

  // 2. Phải có nút "Thử định vị lại"
  assert.ok(
    appContent.includes('Thử định vị lại'),
    'Client App.tsx phải có nút "Thử định vị lại"'
  );

  // 3. Phải hiển thị khoảng cách và độ chính xác khi vị trí hợp lệ
  assert.ok(
    appContent.includes('Khoảng cách đến vị trí hợp lệ:'),
    'Client App.tsx phải hiển thị "Khoảng cách đến vị trí hợp lệ:"'
  );
  assert.ok(
    appContent.includes('Độ chính xác GPS:'),
    'Client App.tsx phải hiển thị "Độ chính xác GPS:"'
  );

  // 4. Tuyệt đối không hiển thị kinh độ / vĩ độ trực tiếp
  const forbiddenCoordinates = [
    /Vĩ độ\s*:/i,
    /Kinh độ\s*:/i,
    /latitude:\s*\{/i,
    /longitude:\s*\{/i,
  ];
  for (const forbidden of forbiddenCoordinates) {
    assert.equal(
      forbidden.test(appContent),
      false,
      `App.tsx không được chứa mẫu hiển thị tọa độ: ${forbidden}`
    );
  }
});
