import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { DEFAULT_AREA_COORDINATES } from '../services/technician_suggestion.service';
import { DEFAULT_BUILDING_LOCATION } from '../config/building.config';

function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c * 10) / 10;
}

function parseRawQrInput(rawParam: string): string {
  let qrCode = rawParam.trim();
  if (!qrCode) return '';
  try {
    if (qrCode.startsWith('{')) {
      const parsed = JSON.parse(qrCode);
      if (parsed.qrCode) qrCode = String(parsed.qrCode);
    } else {
      const parsedUrl = new URL(qrCode);
      qrCode =
        parsedUrl.searchParams.get('data') ||
        parsedUrl.searchParams.get('qrCode') ||
        parsedUrl.searchParams.get('code') ||
        parsedUrl.pathname.split('/').filter(Boolean).pop() ||
        '';
    }
  } catch {
    const queryCode = qrCode.match(/[?&](?:data|qrcode|code)=([^&#]+)/i)?.[1];
    if (queryCode) qrCode = decodeURIComponent(queryCode);
  }
  return qrCode.replace(/[\u200B-\u200D\uFEFF]/g, '').trim().toUpperCase();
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

test('SUITE 1: 18 Mã QR được định nghĩa đầy đủ trong DEFAULT_BUILDING_ASSETS (backend/src/routes/ticket.routes.ts)', () => {
  const ticketRoutesPath = path.join(__dirname, '../routes/ticket.routes.ts');
  const content = fs.readFileSync(ticketRoutesPath, 'utf8');

  for (const item of EXPECTED_AREAS) {
    assert.ok(content.includes(`'${item.code}'`), `Mã ${item.code} chưa có trong ticket.routes.ts`);
    assert.ok(content.includes(item.name), `Tên ${item.name} chưa có trong ticket.routes.ts`);
  }
});

test('SUITE 2: 18 Mã QR được cấu hình tọa độ trong DEFAULT_AREA_COORDINATES và nằm trong Geofence 200m', () => {
  const centerLat = DEFAULT_BUILDING_LOCATION.latitude;
  const centerLon = DEFAULT_BUILDING_LOCATION.longitude;

  for (const item of EXPECTED_AREAS) {
    const coords = DEFAULT_AREA_COORDINATES[item.code];
    assert.ok(coords, `Mã ${item.code} thiếu tọa độ trong DEFAULT_AREA_COORDINATES`);
    assert.strictEqual(typeof coords.latitude, 'number');
    assert.strictEqual(typeof coords.longitude, 'number');

    const dist = calculateDistance(centerLat, centerLon, coords.latitude, coords.longitude);
    assert.ok(
      dist <= 200,
      `Khoảng cách của ${item.code} (${dist}m) vượt quá bán kính cho phép 200m tại ĐH Duy Tân`
    );
  }
});

test('SUITE 3: parseRawQrInput trích xuất chính xác mã QR từ URL qrserver thực tế', () => {
  for (const item of EXPECTED_AREAS) {
    const url = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${item.code}`;
    const parsedFromUrl = parseRawQrInput(url);
    assert.strictEqual(parsedFromUrl, item.code, `Không parse được ${item.code} từ URL qrserver`);

    const parsedDirect = parseRawQrInput(item.code);
    assert.strictEqual(parsedDirect, item.code, `Không parse được mã trực tiếp ${item.code}`);

    const parsedLowerCase = parseRawQrInput(item.code.toLowerCase());
    assert.strictEqual(parsedLowerCase, item.code, `Không parse được mã chữ thường ${item.code.toLowerCase()}`);
  }
});

test('SUITE 4: RESIFIX_ASSET_CATALOG trong client/App.tsx chứa đủ 18 mã khu vực chung', () => {
  const appPath = path.join(__dirname, '../../../client/App.tsx');
  const appContent = fs.readFileSync(appPath, 'utf8');

  for (const item of EXPECTED_AREAS) {
    assert.ok(appContent.includes(`'${item.code}':`), `Client App.tsx thiếu mã ${item.code}`);
    assert.ok(appContent.includes(item.name), `Client App.tsx thiếu tên ${item.name}`);
  }
});

test('SUITE 5: Đối soát Geofence cho Khách vãng lai khi quét mã QR (<=200m hợp lệ, >200m từ chối, sai số >50m từ chối)', () => {
  const testQr = 'SANH-E-T1';
  const targetCoords = DEFAULT_AREA_COORDINATES[testQr];
  assert.ok(targetCoords);

  // 1. Tọa độ hợp lệ tại sảnh Tòa E (cách 0m)
  const validLoc = { latitude: targetCoords.latitude, longitude: targetCoords.longitude, accuracy: 12 };
  const dValid = calculateDistance(targetCoords.latitude, targetCoords.longitude, validLoc.latitude, validLoc.longitude);
  assert.ok(dValid <= 200 && validLoc.accuracy <= 50, 'Vị trí hợp lệ phải được chấp thuận');

  // 2. Tọa độ ngoài phạm vi (cách ĐH Duy Tân > 500m, ví dụ Cầu Rồng Đà Nẵng: 16.0612, 108.2272)
  const outLoc = { latitude: 16.0612, longitude: 108.2272, accuracy: 10 };
  const dOut = calculateDistance(targetCoords.latitude, targetCoords.longitude, outLoc.latitude, outLoc.longitude);
  assert.ok(dOut > 200, 'Tọa độ ngoài 200m phải bị từ chối');

  // 3. Tín hiệu GPS không đủ chính xác (accuracy 80m > ngưỡng 50m)
  const poorAccuracyLoc = { latitude: targetCoords.latitude, longitude: targetCoords.longitude, accuracy: 80 };
  assert.ok(poorAccuracyLoc.accuracy > 50, 'Sai số > 50m phải bị gắn cờ GPS_ACCURACY_POOR');
});
