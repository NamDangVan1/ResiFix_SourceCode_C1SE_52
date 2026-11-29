import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import ticketRoutes from '../routes/ticket.routes';

const app = express();
app.use(express.json());
app.use('/api/tickets', ticketRoutes);

function makeRequest(server: http.Server, method: string, path: string, body?: any): Promise<{ status: number; body: any }> {
  return new Promise((resolve, reject) => {
    const address = server.address();
    if (!address || typeof address === 'string') return reject(new Error('Invalid address'));

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: address.port,
        path,
        method,
        headers: {
          'Content-Type': 'application/json',
        },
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

const EXPECTED_AREAS = [
  // Tòa E (6 mã)
  { code: 'SANH-E-T1', block: 'Tòa E', name: 'Sảnh tầng 1 – Tòa E', floor: 'Tầng 1' },
  { code: 'THUONG-E', block: 'Tòa E', name: 'Tầng thượng – Tòa E', floor: 'Tầng thượng' },
  { code: 'CT-E-01', block: 'Tòa E', name: 'Cầu thang số 1 – Tòa E', floor: 'Khu vực cầu thang' },
  { code: 'CT-E-02', block: 'Tòa E', name: 'Cầu thang số 2 – Tòa E', floor: 'Khu vực cầu thang' },
  { code: 'CT-E-03', block: 'Tòa E', name: 'Cầu thang số 3 – Tòa E', floor: 'Khu vực cầu thang' },
  { code: 'CT-E-04', block: 'Tòa E', name: 'Cầu thang số 4 – Tòa E', floor: 'Khu vực cầu thang' },
  // Tòa F (6 mã)
  { code: 'SANH-F-T1', block: 'Tòa F', name: 'Sảnh tầng 1 – Tòa F', floor: 'Tầng 1' },
  { code: 'THUONG-F', block: 'Tòa F', name: 'Tầng thượng – Tòa F', floor: 'Tầng thượng' },
  { code: 'CT-F-01', block: 'Tòa F', name: 'Cầu thang số 1 – Tòa F', floor: 'Khu vực cầu thang' },
  { code: 'CT-F-02', block: 'Tòa F', name: 'Cầu thang số 2 – Tòa F', floor: 'Khu vực cầu thang' },
  { code: 'CT-F-03', block: 'Tòa F', name: 'Cầu thang số 3 – Tòa F', floor: 'Khu vực cầu thang' },
  { code: 'CT-F-04', block: 'Tòa F', name: 'Cầu thang số 4 – Tòa F', floor: 'Khu vực cầu thang' },
  // Tòa G (6 mã)
  { code: 'SANH-G-T1', block: 'Tòa G', name: 'Sảnh tầng 1 – Tòa G', floor: 'Tầng 1' },
  { code: 'THUONG-G', block: 'Tòa G', name: 'Tầng thượng – Tòa G', floor: 'Tầng thượng' },
  { code: 'CT-G-01', block: 'Tòa G', name: 'Cầu thang số 1 – Tòa G', floor: 'Khu vực cầu thang' },
  { code: 'CT-G-02', block: 'Tòa G', name: 'Cầu thang số 2 – Tòa G', floor: 'Khu vực cầu thang' },
  { code: 'CT-G-03', block: 'Tòa G', name: 'Cầu thang số 3 – Tòa G', floor: 'Khu vực cầu thang' },
  { code: 'CT-G-04', block: 'Tòa G', name: 'Cầu thang số 4 – Tòa G', floor: 'Khu vực cầu thang' },
];

test('SUITE 1: Kiểm chứng toàn bộ 18 mã QR qua API GET /api/tickets/anonymous/qr/:qrCode thực tế', async () => {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));

  try {
    for (const item of EXPECTED_AREAS) {
      // 1. Quét bằng mã trực tiếp
      const res = await makeRequest(server, 'GET', `/api/tickets/anonymous/qr/${item.code}`);
      assert.strictEqual(res.status, 200, `Mã ${item.code} không trả về 200 OK`);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.qrType, 'COMMON_AREA');
      assert.strictEqual(res.body.area.qrCode, item.code);
      assert.strictEqual(res.body.area.areaName, item.name);
      assert.strictEqual(res.body.area.buildingBlock, item.block);
      assert.strictEqual(res.body.building.buildingName, 'Đại học Duy Tân');
      assert.ok(
        res.body.building.buildingAddress.includes('120 Hoàng Minh Thảo'),
        `Địa chỉ không đúng 120 Hoàng Minh Thảo: ${res.body.building.buildingAddress}`
      );
      // Kiểm chứng UUID thật từ Neon Database (Không còn là null hay catalog preview)
      assert.ok(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(res.body.area.id),
        `Mã ${item.code} không có UUID thật từ DB: ${res.body.area.id}`
      );
      assert.strictEqual(res.body.area.isActive, true, `Mã ${item.code} không có isActive=true`);

      // 2. Quét bằng URL qrserver thực tế
      const encodedUrl = encodeURIComponent(`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${item.code}`);
      const resUrl = await makeRequest(server, 'GET', `/api/tickets/anonymous/qr/${encodedUrl}`);
      assert.strictEqual(resUrl.status, 200, `Quét qua URL cho ${item.code} không trả về 200 OK`);
      assert.strictEqual(resUrl.body.area.qrCode, item.code);
      assert.ok(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(resUrl.body.area.id),
        `Quét URL mã ${item.code} không có UUID thật từ DB: ${resUrl.body.area.id}`
      );
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('SUITE 2: Kiểm chứng API POST /api/tickets/anonymous/verify-location với Geofence 200m và sai số GPS', async () => {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));

  try {
    const testCases = [
      { qr: 'SANH-E-T1', block: 'Tòa E' },
      { qr: 'THUONG-F', block: 'Tòa F' },
      { qr: 'CT-G-03', block: 'Tòa G' },
    ];

    for (const tc of testCases) {
      // 1. GPS hợp lệ tại khuôn viên ĐH Duy Tân (16.0494, 108.15923)
      const resValid = await makeRequest(server, 'POST', '/api/tickets/anonymous/verify-location', {
        qrCode: tc.qr,
        latitude: 16.0494,
        longitude: 108.15923,
        accuracy: 12,
        timestamp: Date.now(),
      });
      assert.strictEqual(resValid.status, 200);
      assert.strictEqual(resValid.body.success, true);
      assert.strictEqual(resValid.body.valid, true);
      assert.strictEqual(typeof resValid.body.distanceMeters, 'number');
      assert.ok(resValid.body.distanceMeters <= 200);

      // 2. GPS ngoài bán kính 200m (vd: Cầu Rồng Đà Nẵng) -> OUT_OF_BOUNDS
      const resOut = await makeRequest(server, 'POST', '/api/tickets/anonymous/verify-location', {
        qrCode: tc.qr,
        latitude: 16.0612,
        longitude: 108.2272,
        accuracy: 10,
        timestamp: Date.now(),
      });
      assert.strictEqual(resOut.status, 200);
      assert.strictEqual(resOut.body.valid, false);
      assert.strictEqual(resOut.body.code, 'OUT_OF_BOUNDS');

      // 3. Sai số GPS > 50m -> GPS_ACCURACY_POOR
      const resPoor = await makeRequest(server, 'POST', '/api/tickets/anonymous/verify-location', {
        qrCode: tc.qr,
        latitude: 16.0494,
        longitude: 108.15923,
        accuracy: 75,
        timestamp: Date.now(),
      });
      assert.strictEqual(resPoor.status, 200);
      assert.strictEqual(resPoor.body.valid, false);
      assert.strictEqual(resPoor.body.code, 'GPS_ACCURACY_POOR');
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('SUITE 3: Kiểm chứng QrScannerModal.tsx đã loại bỏ hoàn toàn các mã QR demo cũ', () => {
  const modalPath = path.join(__dirname, '../../../client/QrScannerModal.tsx');
  const content = fs.readFileSync(modalPath, 'utf8');

  // Lấy danh sách SAMPLE_QR_CODES
  const match = content.match(/const SAMPLE_QR_CODES = \[([\s\S]*?)\];/);
  assert.ok(match, 'Không tìm thấy SAMPLE_QR_CODES trong QrScannerModal.tsx');

  const sampleCodesText = match[1];
  const demoCodes = ['HL-B12', 'AC-B02', 'ELV-02', 'PK-B1-02', 'WP-1204', 'AREA-SANH-T1', 'AREA-HL-B'];
  for (const d of demoCodes) {
    assert.ok(
      !sampleCodesText.includes(`'${d}'`),
      `Mã demo cũ ${d} vẫn còn xuất hiện trong danh sách chọn nhanh SAMPLE_QR_CODES!`
    );
  }

  // Đảm bảo chứa các mã đại diện chính thức
  assert.ok(sampleCodesText.includes('SANH-E-T1'));
  assert.ok(sampleCodesText.includes('THUONG-F'));
  assert.ok(sampleCodesText.includes('CT-G-03'));
});
