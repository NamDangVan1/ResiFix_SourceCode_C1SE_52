import * as fs from 'fs';
import * as path from 'path';
import { prisma } from '../db';
import { IncidentCategory } from '@prisma/client';

export interface AreaRegistrationDef {
  qrCode: string;
  areaName: string;
  assetName: string;
  category: IncidentCategory;
  locationLabel: string;
  buildingBlock: string;
  floor: string;
}

export const OFFICIAL_18_COMMON_AREAS: AreaRegistrationDef[] = [
  // --- TÒA E (6 MÃ) ---
  {
    qrCode: 'SANH-E-T1',
    areaName: 'Sảnh tầng 1 – Tòa E',
    assetName: 'Sảnh tầng 1 – Tòa E',
    category: IncidentCategory.OTHER,
    locationLabel: 'Sảnh tầng 1 - Tòa E - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa E',
    floor: 'Tầng 1',
  },
  {
    qrCode: 'THUONG-E',
    areaName: 'Tầng thượng – Tòa E',
    assetName: 'Tầng thượng – Tòa E',
    category: IncidentCategory.OTHER,
    locationLabel: 'Tầng thượng - Tòa E - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa E',
    floor: 'Tầng thượng',
  },
  {
    qrCode: 'CT-E-01',
    areaName: 'Cầu thang số 1 – Tòa E',
    assetName: 'Cầu thang số 1 – Tòa E',
    category: IncidentCategory.OTHER,
    locationLabel: 'Cầu thang số 1 - Tòa E - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa E',
    floor: 'Khu vực cầu thang',
  },
  {
    qrCode: 'CT-E-02',
    areaName: 'Cầu thang số 2 – Tòa E',
    assetName: 'Cầu thang số 2 – Tòa E',
    category: IncidentCategory.OTHER,
    locationLabel: 'Cầu thang số 2 - Tòa E - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa E',
    floor: 'Khu vực cầu thang',
  },
  {
    qrCode: 'CT-E-03',
    areaName: 'Cầu thang số 3 – Tòa E',
    assetName: 'Cầu thang số 3 – Tòa E',
    category: IncidentCategory.OTHER,
    locationLabel: 'Cầu thang số 3 - Tòa E - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa E',
    floor: 'Khu vực cầu thang',
  },
  {
    qrCode: 'CT-E-04',
    areaName: 'Cầu thang số 4 – Tòa E',
    assetName: 'Cầu thang số 4 – Tòa E',
    category: IncidentCategory.OTHER,
    locationLabel: 'Cầu thang số 4 - Tòa E - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa E',
    floor: 'Khu vực cầu thang',
  },

  // --- TÒA F (6 MÃ) ---
  {
    qrCode: 'SANH-F-T1',
    areaName: 'Sảnh tầng 1 – Tòa F',
    assetName: 'Sảnh tầng 1 – Tòa F',
    category: IncidentCategory.OTHER,
    locationLabel: 'Sảnh tầng 1 - Tòa F - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa F',
    floor: 'Tầng 1',
  },
  {
    qrCode: 'THUONG-F',
    areaName: 'Tầng thượng – Tòa F',
    assetName: 'Tầng thượng – Tòa F',
    category: IncidentCategory.OTHER,
    locationLabel: 'Tầng thượng - Tòa F - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa F',
    floor: 'Tầng thượng',
  },
  {
    qrCode: 'CT-F-01',
    areaName: 'Cầu thang số 1 – Tòa F',
    assetName: 'Cầu thang số 1 – Tòa F',
    category: IncidentCategory.OTHER,
    locationLabel: 'Cầu thang số 1 - Tòa F - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa F',
    floor: 'Khu vực cầu thang',
  },
  {
    qrCode: 'CT-F-02',
    areaName: 'Cầu thang số 2 – Tòa F',
    assetName: 'Cầu thang số 2 – Tòa F',
    category: IncidentCategory.OTHER,
    locationLabel: 'Cầu thang số 2 - Tòa F - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa F',
    floor: 'Khu vực cầu thang',
  },
  {
    qrCode: 'CT-F-03',
    areaName: 'Cầu thang số 3 – Tòa F',
    assetName: 'Cầu thang số 3 – Tòa F',
    category: IncidentCategory.OTHER,
    locationLabel: 'Cầu thang số 3 - Tòa F - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa F',
    floor: 'Khu vực cầu thang',
  },
  {
    qrCode: 'CT-F-04',
    areaName: 'Cầu thang số 4 – Tòa F',
    assetName: 'Cầu thang số 4 – Tòa F',
    category: IncidentCategory.OTHER,
    locationLabel: 'Cầu thang số 4 - Tòa F - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa F',
    floor: 'Khu vực cầu thang',
  },

  // --- TÒA G (6 MÃ) ---
  {
    qrCode: 'SANH-G-T1',
    areaName: 'Sảnh tầng 1 – Tòa G',
    assetName: 'Sảnh tầng 1 – Tòa G',
    category: IncidentCategory.OTHER,
    locationLabel: 'Sảnh tầng 1 - Tòa G - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa G',
    floor: 'Tầng 1',
  },
  {
    qrCode: 'THUONG-G',
    areaName: 'Tầng thượng – Tòa G',
    assetName: 'Tầng thượng – Tòa G',
    category: IncidentCategory.OTHER,
    locationLabel: 'Tầng thượng - Tòa G - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa G',
    floor: 'Tầng thượng',
  },
  {
    qrCode: 'CT-G-01',
    areaName: 'Cầu thang số 1 – Tòa G',
    assetName: 'Cầu thang số 1 – Tòa G',
    category: IncidentCategory.OTHER,
    locationLabel: 'Cầu thang số 1 - Tòa G - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa G',
    floor: 'Khu vực cầu thang',
  },
  {
    qrCode: 'CT-G-02',
    areaName: 'Cầu thang số 2 – Tòa G',
    assetName: 'Cầu thang số 2 – Tòa G',
    category: IncidentCategory.OTHER,
    locationLabel: 'Cầu thang số 2 - Tòa G - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa G',
    floor: 'Khu vực cầu thang',
  },
  {
    qrCode: 'CT-G-03',
    areaName: 'Cầu thang số 3 – Tòa G',
    assetName: 'Cầu thang số 3 – Tòa G',
    category: IncidentCategory.OTHER,
    locationLabel: 'Cầu thang số 3 - Tòa G - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa G',
    floor: 'Khu vực cầu thang',
  },
  {
    qrCode: 'CT-G-04',
    areaName: 'Cầu thang số 4 – Tòa G',
    assetName: 'Cầu thang số 4 – Tòa G',
    category: IncidentCategory.OTHER,
    locationLabel: 'Cầu thang số 4 - Tòa G - Cơ sở 120 Hoàng Minh Thảo',
    buildingBlock: 'Tòa G',
    floor: 'Khu vực cầu thang',
  },
];

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function main() {
  const isExecute = process.argv.includes('--execute');

  console.log('================================================================');
  console.log('RESIFIX - PHƯƠNG ÁN ĐĂNG KÝ 18 MÃ QR KHU VỰC CHUNG (ĐẠI HỌC DUY TÂN)');
  console.log(`Chế độ: ${isExecute ? '🚨 EXECUTE (GHI DỮ LIỆU THẬT QUA TRANSACTION)' : '🔍 DRY-RUN (CHỈ ĐỐI SOÁT - READ-ONLY)'}`);
  console.log('================================================================\n');

  try {
    // 1. Đọc dữ liệu hiện tại từ bảng BuildingArea
    const existingAreas = await prisma.buildingArea.findMany({
      orderBy: { createdAt: 'asc' },
    });
    console.log(`[BƯỚC 1] Kiểm tra số lượng bản ghi hiện tại trong Neon DB: ${existingAreas.length} bản ghi.`);

    // 2. Sao lưu dữ liệu hiện tại ra file JSON an toàn
    const backupDir = path.resolve(__dirname, '../../prisma');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    const backupFilePath = path.join(backupDir, `backup_building_areas_${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    const latestBackupPath = path.join(backupDir, 'backup_building_areas_latest.json');
    const backupPayload = JSON.stringify(existingAreas, null, 2);
    fs.writeFileSync(backupFilePath, backupPayload, 'utf-8');
    fs.writeFileSync(latestBackupPath, backupPayload, 'utf-8');
    console.log(`[BƯỚC 2] Đã sao lưu an toàn ${existingAreas.length} bản ghi hiện tại vào:`);
    console.log(`         -> ${backupFilePath}`);

    // 3. Đối soát danh sách 18 mã cần thêm
    const existingMap = new Map(existingAreas.map((a) => [a.qrCode.toUpperCase(), a]));
    const toInsert: AreaRegistrationDef[] = [];
    const alreadyPresent: AreaRegistrationDef[] = [];

    for (const item of OFFICIAL_18_COMMON_AREAS) {
      const codeUpper = item.qrCode.toUpperCase();
      if (existingMap.has(codeUpper)) {
        alreadyPresent.push(item);
      } else {
        toInsert.push(item);
      }
    }

    console.log(`\n[BƯỚC 3] Kết quả đối soát 18 mã QR:`);
    console.log(`         - Đã có sẵn: ${alreadyPresent.length} mã.`);
    console.log(`         - Cần thêm mới: ${toInsert.length} mã.`);

    for (const item of toInsert) {
      console.log(`           * [CẦN THÊM] ${item.qrCode.padEnd(10)} | ${item.areaName.padEnd(25)} | ${item.buildingBlock} | ${item.floor}`);
    }

    if (toInsert.length === 0) {
      console.log('\n✅ Toàn bộ 18 mã QR đã tồn tại trong Neon Database. Không cần thêm bản ghi nào.');
      return;
    }

    // 4. Nếu là chế độ EXECUTE: Thực thi ghi dữ liệu qua Prisma Transaction
    if (isExecute) {
      console.log(`\n[BƯỚC 4] Bắt đầu thực thi Prisma $transaction để đăng ký ${toInsert.length} bản ghi...`);

      const result = await prisma.$transaction(async (tx) => {
        const createdList = [];
        for (const item of toInsert) {
          const created = await tx.buildingArea.create({
            data: {
              qrCode: item.qrCode,
              areaName: item.areaName,
              assetName: item.assetName,
              category: item.category,
              locationLabel: item.locationLabel,
              buildingBlock: item.buildingBlock,
              floor: item.floor,
              isActive: true,
            },
          });
          createdList.push(created);
        }
        return createdList;
      });

      console.log(`✅ Transaction hoàn tất thành công! Đã tạo ${result.length} bản ghi mới.`);

      // 5. Kiểm tra đối soát sau khi ghi
      console.log('\n[BƯỚC 5] Kiểm chứng đối soát sau khi ghi dữ liệu:');
      const allAfter = await prisma.buildingArea.findMany({
        orderBy: { createdAt: 'asc' },
      });
      console.log(`         - Tổng số bản ghi trước khi chạy: ${existingAreas.length}`);
      console.log(`         - Tổng số bản ghi sau khi chạy:   ${allAfter.length}`);
      console.log(`         - Số bản ghi tăng thêm:          ${allAfter.length - existingAreas.length}`);

      if (allAfter.length !== existingAreas.length + toInsert.length) {
        throw new Error(`Số lượng bản ghi không khớp! Kỳ vọng: ${existingAreas.length + toInsert.length}, Thực tế: ${allAfter.length}`);
      }

      // Kiểm tra tính hợp lệ của từng bản ghi mới
      console.log('\n[BƯỚC 6] Xác minh định dạng UUID và thuộc tính của 18 mã mới:');
      const afterMap = new Map(allAfter.map((a) => [a.qrCode.toUpperCase(), a]));
      let allValid = true;

      for (const item of OFFICIAL_18_COMMON_AREAS) {
        const row = afterMap.get(item.qrCode.toUpperCase());
        if (!row) {
          console.error(`❌ LỖI: Thiếu mã ${item.qrCode} sau khi insert!`);
          allValid = false;
          continue;
        }
        const isValidUuid = UUID_V4_REGEX.test(row.id);
        const isValidActive = row.isActive === true;
        const isValidBlock = row.buildingBlock === item.buildingBlock;
        if (!isValidUuid || !isValidActive || !isValidBlock) {
          console.error(`❌ LỖI: Bản ghi ${row.qrCode} không đạt chuẩn (UUID: ${isValidUuid}, Active: ${isValidActive}, Block: ${isValidBlock})`);
          allValid = false;
        } else {
          console.log(`  [OK] ${row.qrCode.padEnd(10)} | ID: ${row.id} | isActive: ${row.isActive} | ${row.buildingBlock}`);
        }
      }

      // Kiểm tra 8 bản ghi cũ không bị sửa đổi
      console.log('\n[BƯỚC 7] Xác minh 8 bản ghi cũ được bảo toàn nguyên vẹn:');
      for (const old of existingAreas) {
        const current = afterMap.get(old.qrCode.toUpperCase());
        if (!current || current.id !== old.id || current.areaName !== old.areaName) {
          console.error(`❌ CẢNH BÁO: Bản ghi cũ ${old.qrCode} có sự thay đổi!`);
          allValid = false;
        } else {
          console.log(`  [BẢO TOÀN] ${old.qrCode.padEnd(12)} | ID: ${old.id} (Không đổi)`);
        }
      }

      if (allValid) {
        console.log('\n🎉 KIỂM CHỨNG TOÀN DIỆN THÀNH CÔNG 100%! CƠ SỞ DỮ LIỆU NEON ĐÃ SẴN SÀNG.');
      } else {
        console.error('\n⚠️ PHÁT HIỆN LỖI TRONG QUÁ TRÌNH KIỂM CHỨNG!');
      }
    } else {
      console.log('\n📌 Lưu ý: Đây là chế độ DRY-RUN. Database Neon chưa bị thay đổi.');
      console.log('📌 Để thực thi ghi dữ liệu an toàn qua transaction, hãy chạy lệnh với tham số: --execute');
    }
  } catch (err: any) {
    console.error('\n❌ Lỗi khi thực hiện đăng ký khu vực:', err?.message || err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main();
}
