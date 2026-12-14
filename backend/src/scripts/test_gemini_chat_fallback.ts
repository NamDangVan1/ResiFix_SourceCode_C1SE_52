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

  async function expectFallback(reason: string, geminiCalled: boolean) {
    const callsBefore = providerCalls;
    const response = await fetch(`http://127.0.0.1:${port}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: 'Giải thích bảo trì định kỳ và bảo trì phòng ngừa.' }),
    });
    const raw = await response.text();
    const body = JSON.parse(raw);
    assert.equal(response.status, 200);
    assert.ok(body.reply);
    assert.deepEqual(body.meta, { model: 'smart-fallback', reason, geminiCalled, isFallback: true });
    assert.ok(!raw.includes(sensitiveMarker));
    assert.equal(providerCalls, callsBefore + Number(geminiCalled));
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
});
