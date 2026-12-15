import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { GoogleGenerativeAI, GoogleGenerativeAIAbortError, GoogleGenerativeAIFetchError } from '@google/generative-ai';
import * as env from '../config/env';
import { prisma } from '../config/database';
import aiRoutes from '../routes/ai.routes';

test('Chat Gemini fallback and provider error metadata', async (t) => {
  const secret = process.env.JWT_SECRET;
  assert.ok(env.isTestMode && secret, 'Run this test with --test-env');
  const user = { id: 'gemini-fallback-qa', role: 'BMB', phone: '', fullName: 'BMB QA', isActive: true };
  const findUnique = prisma.user.findUnique;
  prisma.user.findUnique = (async () => user) as unknown as typeof findUnique;
  t.after(() => { prisma.user.findUnique = findUnique; });

  let configuredKey: string | undefined;
  t.mock.method(env, 'readGeminiEnv', (name: string) => name === 'GEMINI_API_KEY' ? configuredKey : undefined);

  const sensitiveMarker = 'SDK-error-secret-marker';
  let providerError: Error | undefined;
  let providerReply = '';
  let providerCalls = 0;
  t.mock.method(GoogleGenerativeAI.prototype, 'getGenerativeModel', () => ({
    async generateContent(_input: unknown, options: { timeout?: number }) {
      providerCalls++;
      assert.equal(options.timeout, 8000);
      if (providerError) throw providerError;
      return { response: { text: () => providerReply } };
    },
  }));

  const app = express();
  app.use(express.json());
  app.use('/api/ai', aiRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const { port } = address;
  const token = jwt.sign({ userId: user.id, role: user.role }, secret);

  async function ask(message: string, locale: 'vi' | 'en' = 'vi') {
    const response = await fetch(`http://127.0.0.1:${port}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message, locale }),
    });
    const raw = await response.text();
    const body = JSON.parse(raw);
    assert.equal(response.status, 200);
    assert.ok(body.reply);
    assert.ok(!raw.includes(sensitiveMarker));
    return body;
  }

  async function expectFallback(reason: string, geminiCalled: boolean, message = 'Giải thích bảo trì định kỳ và bảo trì phòng ngừa.', locale: 'vi' | 'en' = 'vi') {
    const callsBefore = providerCalls;
    const body = await ask(message, locale);
    assert.deepEqual(body.meta, { model: 'smart-fallback', reason, geminiCalled, isFallback: true });
    assert.equal(providerCalls, callsBefore + Number(geminiCalled));
    return body.reply as string;
  }

  for (const [label, value] of [
    ['missing', undefined], ['empty', ''], ['whitespace', '  '],
    ['placeholder', 'YOUR_GEMINI_API_KEY'], ['mock marker', 'mock-key-for-test'],
  ] as const) {
    await t.test(`skips the provider for a ${label} key`, async () => {
      configuredKey = value;
      await expectFallback('GEMINI_KEY_NOT_CONFIGURED', false);
    });
  }

  configuredKey = 'isolated-unit-test-key';
  const failures: Array<[string, Error | undefined, string]> = [
    ['invalid key', new GoogleGenerativeAIFetchError(sensitiveMarker, 400, undefined, [{ reason: 'API_KEY_INVALID' }]), 'GEMINI_API_KEY_REJECTED'],
    ['timeout', new GoogleGenerativeAIAbortError(sensitiveMarker), 'GEMINI_TIMEOUT'],
    ['network error', new TypeError(`fetch failed: ${sensitiveMarker}`), 'GEMINI_NETWORK_ERROR'],
    ['quota exceeded', new GoogleGenerativeAIFetchError(sensitiveMarker, 429), 'GEMINI_QUOTA_EXCEEDED'],
    ['empty reply', undefined, 'EMPTY_GEMINI_RESPONSE'],
  ];
  for (const [label, error, reason] of failures) {
    await t.test(`reports a sanitized reason for ${label}`, async () => {
      providerError = error;
      providerReply = '  ';
      await expectFallback(reason, true);
    });
  }

  providerError = new GoogleGenerativeAIFetchError(sensitiveMarker, 429);
  const quotaReason = 'GEMINI_QUOTA_EXCEEDED';
  const reportQuestion = 'Muốn tạo phiếu sửa chữa trên ResiFix, cư dân cần ghi những gì?';
  await t.test('guides residents through submitting and tracking an incident', async () => {
    const reply = await expectFallback(quotaReason, true, reportQuestion);
    for (const text of ['Gửi yêu cầu sửa chữa mới', 'vị trí sự cố', 'thời điểm', 'Lịch sử']) {
      assert.ok(reply.includes(text), text);
    }
  });

  await t.test('chooses utility reporting ahead of equipment troubleshooting', async () => {
    const reply = await expectFallback(quotaReason, true, 'Nếu mất điện hoặc rò rỉ nước, cư dân gửi yêu cầu sửa chữa qua kênh nào?');
    assert.match(reply, /phản ánh sự cố điện nước trên ResiFix/);
    assert.match(reply, /Gửi yêu cầu sửa chữa ngay/);
  });

  await t.test('chooses an operational elevator outage plan for BMB', async () => {
    const reply = await expectFallback(quotaReason, true, 'Thang máy bị hỏng, BMB nên bố trí hỗ trợ và cập nhật cho cư dân ra sao?');
    for (const text of ['Thông báo cho cư dân', 'đơn vị bảo trì', 'người cao tuổi', 'cập nhật tiến độ']) {
      assert.ok(reply.includes(text), text);
    }
  });

  await t.test('preserves generic safety guidance and explicit housing operations', async () => {
    assert.match(await expectFallback(quotaReason, true, 'Cư dân cần làm gì khi thang máy bị kẹt?'), /Khi bị kẹt trong cabin/);
    assert.match(await expectFallback(quotaReason, true, 'Ban quản lý xem danh sách chủ hộ và khách thuê ở đâu?'), /Quản lý Căn hộ & Cư dân/);
  });

  await t.test('handles equivalent English reporting requests', async () => {
    const reply = await expectFallback(quotaReason, true, 'How can residents report an electrical problem?', 'en');
    assert.match(reply, /Reporting an electrical or water issue/);
    assert.match(reply, /History/);
  });

  await t.test('returns a successful Gemini reply without taking the fallback branch', async () => {
    providerError = undefined;
    providerReply = 'Provider response for the repair request.';
    const result = await ask(reportQuestion);
    assert.equal(result.reply, providerReply);
    assert.equal(result.meta.geminiCalled, true);
    assert.equal(result.meta.isFallback, false);
    assert.notEqual(result.meta.model, 'smart-fallback');
  });

  await t.test('returns only the Gemini draft for a direct resident notice request', async () => {
    const draft = 'Thông báo mất điện\nKính gửi cư dân,\nKhu vực: [khu vực ảnh hưởng].\nBan Quản lý';
    providerReply = `Bản nháp:\n<resident_notice>${draft}</resident_notice>\nLưu ý sau khi soạn.`;
    const result = await ask('Nhờ bạn soạn giúp tôi thông báo mất điện cho cư dân.');
    assert.equal(result.reply, draft);
    assert.equal(result.meta.isFallback, false);
  });

  await t.test('keeps the full operational plan when it includes a Gemini notice draft', async () => {
    providerReply = 'Bố trí hỗ trợ cư dân.\n<resident_notice>Thông báo tạm ngừng thang.</resident_notice>\nCập nhật tiến độ.';
    const result = await ask('Hãy đề xuất phương án hỗ trợ cư dân khi thang máy ngừng hoạt động.');
    assert.equal(result.reply, 'Bố trí hỗ trợ cư dân.\nThông báo tạm ngừng thang.\nCập nhật tiến độ.');
    assert.equal(result.meta.isFallback, false);
  });
});
