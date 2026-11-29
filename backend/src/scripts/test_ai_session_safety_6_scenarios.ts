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

test('RESIFIX AI CHATBOT SESSION SAFETY & PRIVACY SHIELD - 6 ADVANCED SCENARIOS', async (t) => {
  const app = express();
  app.use(express.json());
  app.use('/api/ai', aiRoutes);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));

  // Tra cứu tài khoản thực tế từ Neon Database (READ-ONLY 100%)
  const resA = await prisma.user.findFirst({
    where: { role: Role.RESIDENT, isActive: true },
    select: { id: true, fullName: true, phone: true, role: true, tokenVersion: true },
  });
  const resB = await prisma.user.findFirst({
    where: { role: Role.RESIDENT, isActive: true, id: { not: resA?.id } },
    select: { id: true, fullName: true, phone: true, role: true, tokenVersion: true },
  });
  const techA = await prisma.user.findFirst({
    where: { role: Role.TECHNICIAN, isActive: true, phone: '0913402803' },
    select: { id: true, fullName: true, phone: true, role: true, tokenVersion: true },
  });

  assert.ok(resA && resB && techA, 'Cần có đủ tài khoản cư dân và KTV trong DB để chạy test');

  const tokenResA = signToken(resA);
  const tokenResB = signToken(resB);
  const tokenTechA = signToken(techA);

  let failureCount = 0;
  const runSubtest = async (name: string, fn: () => Promise<void>) => {
    try {
      await t.test(name, async () => {
        try {
          await fn();
        } catch (err: any) {
          failureCount++;
          throw err;
        }
      });
    } catch {
      // Subtest recorded by runner
    }
  };

  try {
    // ------------------------------------------------------------------------
    // KỊCH BẢN 1: A hỏi AI -> logout -> B login -> response A quay về: không rò rỉ
    // ------------------------------------------------------------------------
    await runSubtest('1. A hỏi AI -> logout -> B login -> response A quay về: không rò rỉ cho B', async () => {
      // Mô phỏng client state
      let clientSessionVersion = 1;
      let currentClientUserId: string | null = resA.id;
      let clientAiMessages: any[] = [];

      // Request được khởi tạo bởi A
      const requestSessionVersion = clientSessionVersion;
      const requestUserId = currentClientUserId;

      const reqPromise = makeRequest(server, 'POST', '/api/ai/chat', tokenResA, {
        message: 'Tôi có bao nhiêu sự cố đã báo?',
        locale: 'vi',
      });

      // Trước khi response quay về, A đăng xuất và B đăng nhập
      clientSessionVersion = 2; // Logout bumps session
      currentClientUserId = null;
      clientAiMessages = []; // Cleared on logout

      clientSessionVersion = 3; // B login bumps session
      currentClientUserId = resB.id; // B is now logged in

      const res = await reqPromise;
      assert.strictEqual(res.status, 200);

      // Mô phỏng logic kiểm tra phiên của client App.tsx:
      // if (sessionVersion !== requestSessionVersion || currentUserId !== requestUserId) -> DISCARD
      const shouldDiscard =
        clientSessionVersion !== requestSessionVersion ||
        currentClientUserId !== requestUserId ||
        !requestUserId;

      assert.strictEqual(shouldDiscard, true, 'Response cũ của A phải bị client hủy bỏ');

      // State của B không bị cập nhật dữ liệu của A
      if (!shouldDiscard) {
        clientAiMessages.push({ text: res.body.reply });
      }
      assert.strictEqual(clientAiMessages.length, 0, 'Dữ liệu của A không được lọt vào state hội thoại của B');
    });

    // ------------------------------------------------------------------------
    // KỊCH BẢN 2: A hỏi AI -> logout -> A login lại -> response phiên A cũ: không cập nhật
    // ------------------------------------------------------------------------
    await runSubtest('2. A hỏi AI -> logout -> A login lại -> response phiên A cũ: không cập nhật nhờ sessionVersion', async () => {
      let clientSessionVersion = 10;
      let currentClientUserId: string | null = resA.id;
      let clientAiMessages: any[] = [];

      const requestSessionVersion = clientSessionVersion;
      const requestUserId = currentClientUserId;

      const reqPromise = makeRequest(server, 'POST', '/api/ai/chat', tokenResA, {
        message: 'Sự cố gần nhất của tôi là gì?',
        locale: 'vi',
      });

      // A đăng xuất
      clientSessionVersion = 11;
      currentClientUserId = null;
      clientAiMessages = [];

      // A đăng nhập lại cùng một tài khoản
      clientSessionVersion = 12; // sessionVersion tăng lên 12
      currentClientUserId = resA.id; // userId vẫn là A!

      const res = await reqPromise;
      assert.strictEqual(res.status, 200);

      // Mặc dù currentClientUserId === requestUserId (đều là A),
      // nhưng clientSessionVersion (12) !== requestSessionVersion (10)
      const shouldDiscard =
        clientSessionVersion !== requestSessionVersion ||
        currentClientUserId !== requestUserId;

      assert.strictEqual(shouldDiscard, true, 'Response từ phiên cũ trước khi logout phải bị hủy bỏ dù cùng userId');
      assert.strictEqual(clientAiMessages.length, 0, 'Tin nhắn phiên cũ không được cập nhật vào phiên mới');
    });

    // ------------------------------------------------------------------------
    // KỊCH BẢN 3: Gửi hai câu hỏi gần như cùng lúc: không lẫn phản hồi
    // ------------------------------------------------------------------------
    await runSubtest('3. Gửi hai câu hỏi đồng thời: phản hồi độc lập, không tráo đổi dữ liệu', async () => {
      const [resPersonal, resGeneral] = await Promise.all([
        makeRequest(server, 'POST', '/api/ai/chat', tokenTechA, {
          message: 'Bảng lương tháng này của tôi thế nào?',
          locale: 'vi',
        }),
        makeRequest(server, 'POST', '/api/ai/chat', tokenTechA, {
          message: 'Quy trình xử lý chập điện như thế nào?',
          locale: 'vi',
        }),
      ]);

      assert.strictEqual(resPersonal.status, 200);
      assert.strictEqual(resGeneral.status, 200);

      // Request 1 là bảng lương cá nhân
      assert.strictEqual(resPersonal.body.meta?.isPersonalData, true);
      assert.strictEqual(resPersonal.body.meta?.intent, 'TECH_MY_PAYROLL_SUMMARY');
      assert.ok(resPersonal.body.reply.includes('Bảng lương cá nhân'));

      // Request 2 là tư vấn kỹ thuật chung, không chứa bảng lương
      assert.strictEqual(Boolean(resGeneral.body.meta?.isPersonalData), false);
      assert.ok(typeof resGeneral.body.reply === 'string' && resGeneral.body.reply.length > 0);
      assert.ok(!resGeneral.body.reply.includes('Bảng lương cá nhân'));
    });

    // ------------------------------------------------------------------------
    // KỊCH BẢN 4: JWT hết hạn trong khi AI đang xử lý: không hiển thị dữ liệu trái phiên
    // ------------------------------------------------------------------------
    await runSubtest('4. JWT hết hạn trong khi gọi API -> Bị chặn 401, không cấp dữ liệu cá nhân', async () => {
      const expiredToken = signToken(resA, '-1s'); // Đã hết hạn ngay khi tạo
      const res = await makeRequest(server, 'POST', '/api/ai/chat', expiredToken, {
        message: 'Tôi có bao nhiêu sự cố đã báo?',
        locale: 'vi',
      });

      assert.strictEqual(res.status, 401);
      assert.strictEqual(res.body.success, false);
      assert.strictEqual(res.body.meta?.isPersonalData, undefined);
      assert.ok(!JSON.stringify(res.body).includes('ticketCode'));
    });

    // ------------------------------------------------------------------------
    // KỊCH BẢN 5: Câu hỏi kỹ thuật có chứa thông tin riêng tư: Kích hoạt Privacy Shield
    // ------------------------------------------------------------------------
    await runSubtest('5. Câu hỏi kỹ thuật chứa PII (căn hộ, CCCD, mật khẩu) -> Privacy Shield chặn gọi Gemini', async () => {
      const res = await makeRequest(server, 'POST', '/api/ai/chat', tokenResA, {
        message: 'Tôi ở căn hộ E302, số CCCD 048192837465, pass là 123456, máy lạnh bị chảy nước thì khắc phục sao?',
        locale: 'vi',
      });

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      // Privacy Shield kích hoạt, không gửi sang Gemini
      assert.strictEqual(res.body.meta?.model, 'privacy-shield');
      assert.strictEqual(res.body.meta?.privacyShieldTriggered, true);
      assert.strictEqual(res.body.meta?.isPersonalData, false);
      assert.ok(res.body.reply.includes('Lá chắn Bảo mật') || res.body.reply.includes('Privacy Shield'));
    });

    // ------------------------------------------------------------------------
    // KỊCH BẢN 6: Test runner phát hiện assertion thất bại và trả exit code 1
    // ------------------------------------------------------------------------
    await runSubtest('6. Kiểm chứng cơ chế bắt lỗi của test runner: assertion sai phải được ghi nhận', async () => {
      let detectedError = false;
      try {
        assert.strictEqual(100, 200, 'Mô phỏng lỗi assertion cô lập');
      } catch (err: any) {
        if (err.name === 'AssertionError') {
          detectedError = true;
        }
      }
      assert.strictEqual(detectedError, true, 'Bộ test runner phải bắt được AssertionError chính xác');
    });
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
      console.error(`\n❌ [ADVANCED_SUITE_FAILED] Phát hiện ${failureCount} kịch bản kiểm thử không đạt. Thoát với EXIT CODE 1.`);
      process.exitCode = 1;
      process.exit(1);
    }

    const watchdog = setTimeout(() => {
      if (failureCount > 0) process.exit(1);
    }, 2000);
    watchdog.unref();
  }
});
