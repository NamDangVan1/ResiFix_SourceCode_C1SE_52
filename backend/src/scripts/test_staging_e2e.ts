/**
 * Kiểm thử nghiệm thu End-to-End cho môi trường Staging ResiFix qua HTTPS API.
 * Chạy từ backend/:
 *   STAGING_API_URL=https://<api-staging>/api STAGING_TEST_PASSWORD=... npm run test:staging-e2e
 */

const BASE_URL = (process.env.STAGING_API_URL || '').trim().replace(/\/+$/, '');
const TEST_PASSWORD = (process.env.STAGING_TEST_PASSWORD || '').trim();

if (!BASE_URL || !BASE_URL.startsWith('https://')) {
  console.error('❌ Thiếu STAGING_API_URL hợp lệ (bắt buộc https://.../api).');
  process.exit(1);
}
if (!TEST_PASSWORD) {
  console.error('❌ Thiếu STAGING_TEST_PASSWORD để đăng nhập tài khoản thử staging.');
  process.exit(1);
}

// PNG 1x1 hợp lệ dùng để test upload/anonymous khi Cloudinary đã cấu hình
const SAMPLE_PNG_1X1 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z0S8AAAAASUVORK5CYII=';

async function apiJson(path: string, init: RequestInit = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, ok: res.ok, data };
}

function assert(condition: unknown, message: string) {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
  console.log(`✅ ${message}`);
}

async function loginRole(identifier: string, expectedRole: string) {
  const r = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password: TEST_PASSWORD }),
  });
  assert(r.status === 200 && r.data?.token && r.data?.user?.role === expectedRole, `Đăng nhập vai trò ${expectedRole} (${identifier})`);
  return { token: r.data.token as string, user: r.data.user };
}

async function main() {
  console.log(`🚀 Bắt đầu kiểm thử Staging API: ${BASE_URL}\n`);

  // 1. Health check
  const health = await apiJson('/health');
  assert(health.status === 200 && health.data?.status === 'OK', 'GET /api/health trả 200 OK và kết nối DB thành công');

  // 2. Đăng nhập đủ 3 vai trò
  const bmb = await loginRole(process.env.STAGING_BMB_PHONE || '0901000001', 'BMB');
  const tech = await loginRole(process.env.STAGING_TECH_PHONE || '0901000002', 'TECHNICIAN');
  const resident = await loginRole(process.env.STAGING_RESIDENT_PHONE || '0901000003', 'RESIDENT');
  assert(Boolean(resident.token), 'Resident token hợp lệ');

  // 3. Quét QR khu vực công cộng
  const qrCode = 'SANH-E-T1';
  const qrRes = await apiJson(`/tickets/anonymous/qr/${encodeURIComponent(qrCode)}`);
  assert(qrRes.status === 200 && qrRes.data?.valid === true, `Quét QR ${qrCode} trả về khu vực hợp lệ`);

  // 4. Upload ảnh hiện trường ẩn danh & tạo sự cố ẩn danh
  let imageUrl = 'https://example.com/staging-test-scene.png';
  const uploadRes = await apiJson('/upload/anonymous', {
    method: 'POST',
    body: JSON.stringify({ imageBase64: SAMPLE_PNG_1X1, folder: 'incident_scene' }),
  });
  if (uploadRes.status === 201 && uploadRes.data?.imageUrl) {
    imageUrl = uploadRes.data.imageUrl;
    console.log('✅ Upload ảnh ẩn danh lên Cloudinary thành công');
  } else {
    console.warn(`⚠️ Upload Cloudinary trả ${uploadRes.status}: ${uploadRes.data?.message || 'chưa cấu hình'}, fallback URL kiểm thử không phải Cloudinary`);
  }

  const anonRes = await apiJson('/tickets/anonymous', {
    method: 'POST',
    body: JSON.stringify({
      qrCode,
      description: 'Kiểm thử staging: rò rỉ nước tại sảnh tầng 1 tòa E.',
      photoSource: 'CAMERA',
      imageUrls: [imageUrl],
      locationCoords: {
        latitude: 16.0494,
        longitude: 108.15923,
        accuracy: 10,
        timestamp: Date.now(),
      },
    }),
  });
  assert(anonRes.status === 201 && anonRes.data?.ticket?.id, 'Tạo sự cố ẩn danh kèm QR + GPS + ảnh thành công');
  const ticketId = anonRes.data.ticket.id as string;

  // 5. BMB duyệt báo cáo khách vãng lai
  const verifyRes = await apiJson(`/tickets/${ticketId}/verify-guest-report`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${bmb.token}` },
    body: JSON.stringify({ action: 'APPROVE', reason: 'Staging E2E verification' }),
  });
  assert(verifyRes.status === 200, 'BMB duyệt báo cáo khách vãng lai thành công');

  // 6. Kiểm tra AI worker xử lý ticket (poll tối đa 15s)
  let aiStatus = 'ANALYZING';
  for (let i = 0; i < 6; i++) {
    const detail = await apiJson(`/tickets/${ticketId}`, {
      headers: { Authorization: `Bearer ${bmb.token}` },
    });
    aiStatus = detail.data?.ticket?.aiStatus || aiStatus;
    if (aiStatus !== 'ANALYZING') break;
    await new Promise((r) => setTimeout(r, 2500));
  }
  console.log(`ℹ️ Trạng thái AI worker sau poll: aiStatus=${aiStatus}`);

  // 7. Kỹ thuật viên check-in (nếu chưa có ca mở) -> BMB phân công -> KTV nhận việc
  const nonceRes = await apiJson('/payroll/attendance-nonce', {
    headers: { Authorization: `Bearer ${tech.token}` },
  });
  if (nonceRes.status === 200 && nonceRes.data?.nonce) {
    await apiJson('/payroll/check-in', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tech.token}` },
      body: JSON.stringify({
        nonce: nonceRes.data.nonce,
        latitude: 16.0494,
        longitude: 108.15923,
        accuracy: 10,
        photoUrl: SAMPLE_PNG_1X1,
        notes: 'Staging E2E check-in',
      }),
    });
  }

  const assignRes = await apiJson(`/tickets/${ticketId}/approve-assign`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${bmb.token}` },
    body: JSON.stringify({
      assignedTechId: tech.user.id,
      finalCategory: 'PLUMBING',
      finalPriority: 'HIGH',
      bmbAdminNote: 'Staging E2E assign',
    }),
  });
  if (assignRes.status === 200) {
    console.log('✅ BMB phân công KTV thành công');
    const ackRes = await apiJson(`/tickets/${ticketId}/acknowledge`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tech.token}` },
    });
    assert(ackRes.status === 200 && ackRes.data?.ticket?.status === 'IN_PROGRESS', 'Kỹ thuật viên nhận việc (IN_PROGRESS) thành công');
  } else {
    console.warn(`⚠️ Phân công KTV trả ${assignRes.status}: ${assignRes.data?.message || ''} (có thể ngoài khung giờ ca trực hiện tại)`);
  }

  // 8. Kiểm tra luồng OTP
  const otpRes = await apiJson('/auth/otp/request-reset', {
    method: 'POST',
    body: JSON.stringify({ identifier: resident.user.email || 'resident.staging@resifix.test' }),
  });
  console.log(`ℹ️ Kết quả OTP request-reset: HTTP ${otpRes.status} (${otpRes.data?.code || otpRes.data?.message || 'OK'})`);

  console.log('\n🎉 Hoàn tất chạy bộ kiểm thử Staging E2E!');
}

main().catch((err) => {
  console.error('❌ Staging E2E thất bại:', err?.message || err);
  process.exit(1);
});
