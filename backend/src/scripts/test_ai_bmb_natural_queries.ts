import test from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import express from 'express';
import jwt from 'jsonwebtoken';
import { Role } from '@prisma/client';
import { prisma } from '../db';
import aiRoutes from '../routes/ai.routes';

const JWT_SECRET = process.env.JWT_SECRET || 'your-fallback-secret';

function signToken(user: any, expiresIn: string | number = '1h'): string {
  return jwt.sign(
    {
      userId: user.id,
      phone: user.phone,
      role: user.role,
      tokenVersion: user.tokenVersion ?? 1,
    },
    JWT_SECRET,
    { expiresIn: expiresIn as any }
  );
}

function makeRequest(
  server: http.Server,
  method: string,
  path: string,
  token?: string | null,
  body?: any
): Promise<{ status: number; body: any }> {
  return new Promise((resolve, reject) => {
    const address = server.address();
    if (!address || typeof address === 'string') return reject(new Error('Invalid address'));

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Connection: 'close',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: address.port,
        path,
        method,
        headers,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          let parsed = null;
          try {
            parsed = JSON.parse(data);
          } catch {
            parsed = data;
          }
          resolve({ status: res.statusCode || 500, body: parsed });
        });
      }
    );

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

test('RESIFIX AI CHATBOT BMB NATURAL QUERIES & LIVE NEON DB VERIFICATION', async (t) => {
  const app = express();
  app.use(express.json());
  app.use('/api/ai', aiRoutes);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));

  let failureCount = 0;

  async function runSubtest(name: string, fn: () => Promise<void>) {
    await t.test(name, async () => {
      try {
        await fn();
        console.log(`  [PASS] ${name}`);
      } catch (err: any) {
        failureCount++;
        console.error(`  [FAIL] ${name}: ${err?.message || err}`);
        throw err;
      }
    });
  }

  try {
    // 1. Lấy thông tin user thật từ Neon Database (READ-ONLY)
    const bmbUser = await prisma.user.findFirst({
      where: { role: Role.BMB, isActive: true },
    });
    assert.ok(bmbUser, 'Phải tồn tại tài khoản BMB active trong Neon DB');

    const residentUser = await prisma.user.findFirst({
      where: { role: Role.RESIDENT, isActive: true },
    });
    assert.ok(residentUser, 'Phải tồn tại tài khoản RESIDENT active trong Neon DB');

    const techUser = await prisma.user.findFirst({
      where: { role: Role.TECHNICIAN, isActive: true },
    });
    assert.ok(techUser, 'Phải tồn tại tài khoản TECHNICIAN active trong Neon DB');

    const tokenBMB = signToken(bmbUser);
    const tokenResident = signToken(residentUser);
    const tokenTech = signToken(techUser);

    // Lấy số liệu thật để đối chiếu
    const realResidentCount = await prisma.user.count({
      where: { role: Role.RESIDENT, isActive: true },
    });
    const realApartmentCount = await prisma.apartment.count();
    const realTicketCount = await prisma.incidentTicket.count();

    console.log(`\n--- DỮ LIỆU THỰC TẾ TRONG NEON DB ---`);
    console.log(`• Cư dân hoạt động: ${realResidentCount}`);
    console.log(`• Tổng số căn hộ: ${realApartmentCount}`);
    console.log(`• Tổng số sự cố: ${realTicketCount}`);
    console.log(`------------------------------------\n`);

    // ------------------------------------------------------------------------
    // KỊCH BẢN 1: BMB hỏi "hiện có bao nhiêu cư dân" (Câu 1 thực tế)
    // ------------------------------------------------------------------------
    await runSubtest('1. BMB hỏi "hiện có bao nhiêu cư dân" -> Trả về đúng số lượng cư dân thật từ DB, không lộ PII', async () => {
      const res = await makeRequest(server, 'POST', '/api/ai/chat', tokenBMB, {
        message: 'hiện có bao nhiêu cư dân',
        locale: 'vi',
      });

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.meta?.model, 'verified-db');
      assert.strictEqual(res.body.meta?.isPersonalData, true);
      assert.strictEqual(res.body.meta?.intent, 'BMB_RESIDENT_COUNT');

      // Chứa con số thực tế
      assert.ok(
        res.body.reply.includes(String(realResidentCount)),
        `Câu trả lời phải chứa đúng số lượng cư dân (${realResidentCount})`
      );

      // Bảo vệ PII: Không chứa SĐT hoặc email cá nhân của cư dân
      assert.strictEqual(
        /(?:\+84|0)(?:3|5|7|8|9)\d{8}/.test(res.body.reply),
        false,
        'Không được để lộ SĐT cư dân trong chatbot'
      );
      assert.strictEqual(
        /[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+/.test(res.body.reply),
        false,
        'Không được để lộ Email cư dân trong chatbot'
      );
    });

    // ------------------------------------------------------------------------
    // KỊCH BẢN 2: BMB hỏi "có bao nhiu tổng sự cố" (Câu 2 thực tế)
    // ------------------------------------------------------------------------
    await runSubtest('2. BMB hỏi "có bao nhiu tổng sự cố" -> Trả về đúng tổng số sự cố thực tế và phân tách trạng thái', async () => {
      const res = await makeRequest(server, 'POST', '/api/ai/chat', tokenBMB, {
        message: 'có bao nhiu tổng sự cố',
        locale: 'vi',
      });

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.meta?.model, 'verified-db');
      assert.strictEqual(res.body.meta?.isPersonalData, true);
      assert.strictEqual(res.body.meta?.intent, 'BMB_INCIDENT_COUNT');

      // Chứa đúng tổng số sự cố
      assert.ok(
        res.body.reply.includes(String(realTicketCount)),
        `Câu trả lời phải chứa đúng tổng số sự cố (${realTicketCount})`
      );

      // Chứa các trạng thái chuẩn
      assert.ok(res.body.reply.includes('Chờ tiếp nhận'), 'Phải có mục Chờ tiếp nhận');
      assert.ok(res.body.reply.includes('Đang xử lý'), 'Phải có mục Đang xử lý');
      assert.ok(res.body.reply.includes('Đã hoàn thành'), 'Phải có mục Đã hoàn thành');
    });

    // ------------------------------------------------------------------------
    // KỊCH BẢN 3: BMB hỏi "có kĩ thuật viên nào đang làm ko" (Câu 3 thực tế)
    // ------------------------------------------------------------------------
    await runSubtest('3. BMB hỏi "có kĩ thuật viên nào đang làm ko" -> Phân biệt rõ KTV đang xử lý sự cố và KTV trong ca trực', async () => {
      const res = await makeRequest(server, 'POST', '/api/ai/chat', tokenBMB, {
        message: 'có kĩ thuật viên nào đang làm ko',
        locale: 'vi',
      });

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.meta?.model, 'verified-db');
      assert.strictEqual(res.body.meta?.isPersonalData, true);
      assert.strictEqual(res.body.meta?.intent, 'BMB_TECHNICIAN_WORK_STATUS');

      // Phải có phân loại xử lý sự cố tại hiện trường và ca trực
      assert.ok(
        res.body.reply.includes('KTV đang trực tiếp xử lý sự cố') ||
        res.body.reply.includes('xử lý sự cố tại hiện trường'),
        'Phải nêu rõ KTV đang xử lý sự cố'
      );
      assert.ok(
        res.body.reply.includes('ca trực') || res.body.reply.includes('Sẵn sàng'),
        'Phải nêu rõ KTV trong ca trực'
      );

      // Không lộ thông tin nhạy cảm
      assert.strictEqual(/(?:\+84|0)(?:3|5|7|8|9)\d{8}/.test(res.body.reply), false);
    });

    // ------------------------------------------------------------------------
    // KỊCH BẢN 4: BMB hỏi "Cho tôi xem hồ sơ quản lý của tôi." (Câu 4 thực tế)
    // ------------------------------------------------------------------------
    await runSubtest('4. BMB hỏi "Cho tôi xem hồ sơ quản lý của tôi." -> Nhận diện đúng BMB_MY_PROFILE dù có từ "quản lý"', async () => {
      const res = await makeRequest(server, 'POST', '/api/ai/chat', tokenBMB, {
        message: 'Cho tôi xem hồ sơ quản lý của tôi.',
        locale: 'vi',
      });

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.meta?.model, 'verified-db');
      assert.strictEqual(res.body.meta?.isPersonalData, true);
      assert.strictEqual(res.body.meta?.intent, 'BMB_MY_PROFILE');

      // Chứa tên của chính BMB đang đăng nhập
      assert.ok(
        res.body.reply.includes(bmbUser.fullName),
        `Phải chứa đúng tên của BMB: ${bmbUser.fullName}`
      );
      assert.ok(res.body.reply.includes('Ban Quản Lý Tòa Nhà'));
    });

    // ------------------------------------------------------------------------
    // KỊCH BẢN 5: BMB hỏi "có bao nhiêu căn hộ" (Mở rộng)
    // ------------------------------------------------------------------------
    await runSubtest('5. BMB hỏi "có bao nhiêu căn hộ" -> Nhận diện BMB_APARTMENT_COUNT và trả về số căn hộ thật', async () => {
      const res = await makeRequest(server, 'POST', '/api/ai/chat', tokenBMB, {
        message: 'có bao nhiêu căn hộ',
        locale: 'vi',
      });

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.meta?.model, 'verified-db');
      assert.strictEqual(res.body.meta?.isPersonalData, true);
      assert.strictEqual(res.body.meta?.intent, 'BMB_APARTMENT_COUNT');

      assert.ok(
        res.body.reply.includes(String(realApartmentCount)),
        `Phải chứa đúng số lượng căn hộ (${realApartmentCount})`
      );
    });

    // ------------------------------------------------------------------------
    // KỊCH BẢN 6: Resident hỏi thống kê toàn hệ thống của BMB -> BỊ CHẶN (CROSS_ROLE_DENIED)
    // ------------------------------------------------------------------------
    await runSubtest('6. Resident hỏi "hiện có bao nhiêu cư dân" và "có bao nhiêu căn hộ" -> Bị từ chối bằng CROSS_ROLE_DENIED', async () => {
      const res1 = await makeRequest(server, 'POST', '/api/ai/chat', tokenResident, {
        message: 'hiện có bao nhiêu cư dân',
        locale: 'vi',
      });

      assert.strictEqual(res1.status, 200);
      assert.strictEqual(res1.body.meta?.isDenied, true, 'Resident không được xem số lượng cư dân toàn tòa');
      assert.ok(res1.body.reply.includes('Bạn đang đăng nhập với vai trò Cư dân'));

      const res2 = await makeRequest(server, 'POST', '/api/ai/chat', tokenResident, {
        message: 'có bao nhiêu căn hộ',
        locale: 'vi',
      });

      assert.strictEqual(res2.status, 200);
      assert.strictEqual(res2.body.meta?.isDenied, true, 'Resident không được xem số lượng căn hộ toàn tòa');
      assert.ok(res2.body.reply.includes('Bạn đang đăng nhập với vai trò Cư dân'));
    });

    // ------------------------------------------------------------------------
    // KỊCH BẢN 7: Technician hỏi thống kê toàn hệ thống của BMB -> BỊ CHẶN (CROSS_ROLE_DENIED)
    // ------------------------------------------------------------------------
    await runSubtest('7. Technician hỏi "có bao nhiu tổng sự cố" và "hiện có bao nhiêu cư dân" -> Bị từ chối bằng CROSS_ROLE_DENIED', async () => {
      const res1 = await makeRequest(server, 'POST', '/api/ai/chat', tokenTech, {
        message: 'hiện có bao nhiêu cư dân',
        locale: 'vi',
      });

      assert.strictEqual(res1.status, 200);
      assert.strictEqual(res1.body.meta?.isDenied, true, 'Technician không được xem số lượng cư dân toàn tòa');
      assert.ok(res1.body.reply.includes('Bạn đang đăng nhập với vai trò Kỹ thuật viên'));

      const res2 = await makeRequest(server, 'POST', '/api/ai/chat', tokenTech, {
        message: 'bao nhiêu căn hộ',
        locale: 'vi',
      });

      assert.strictEqual(res2.status, 200);
      assert.strictEqual(res2.body.meta?.isDenied, true, 'Technician không được xem số lượng căn hộ toàn tòa');
      assert.ok(res2.body.reply.includes('Bạn đang đăng nhập với vai trò Kỹ thuật viên'));
    });

    // ------------------------------------------------------------------------
    // KỊCH BẢN 8: Kiểm tra loại bỏ thông tin cũ "76 căn hộ", "Tháp A/B"
    // ------------------------------------------------------------------------
    await runSubtest('8. Kiểm tra chatbot không chứa thông tin lỗi thời ("76 căn hộ", "Tháp A", "Tháp B")', async () => {
      const res = await makeRequest(server, 'POST', '/api/ai/chat', tokenBMB, {
        message: 'hướng dẫn quản lý căn hộ cư dân cho bmb',
        locale: 'vi',
      });

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.reply.includes('76 căn'), false, 'Không được chứa "76 căn"');
      assert.strictEqual(res.body.reply.includes('Tháp A'), false, 'Không được chứa "Tháp A"');
      assert.strictEqual(res.body.reply.includes('Tháp B'), false, 'Không được chứa "Tháp B"');
      assert.ok(
        res.body.reply.includes('E, F, G') || res.body.reply.includes('Căn hộ & Cư dân'),
        'Phải nhắc đến các tòa E, F, G hoặc tab Căn hộ & Cư dân'
      );
    });

  } catch (outerErr: any) {
    failureCount++;
    console.error(`\n❌ [OUTER_ERROR] Lỗi khởi tạo hoặc kết nối DB: ${outerErr?.message || outerErr}`);
    throw outerErr;
  } finally {
    try {
      if (typeof (server as any).closeAllConnections === 'function') {
        (server as any).closeAllConnections();
      }
      await new Promise<void>((resolve) => server.close(() => resolve()));
    } catch {}
    try {
      await prisma.$disconnect();
    } catch {}

    if (failureCount > 0) {
      console.error(`\n❌ [TEST_BMB_QUERIES_FAILED] Có ${failureCount} test thất bại. Thoát với EXIT CODE 1.`);
      process.exitCode = 1;
      process.exit(1);
    } else {
      console.log(`\n✅ [TEST_BMB_QUERIES_PASSED] Tất cả 8 kịch bản BMB & Cross-role đã PASS thành công!`);
    }

    const watchdog = setTimeout(() => {
      if (failureCount > 0) process.exit(1);
    }, 2000);
    watchdog.unref();
  }
});
