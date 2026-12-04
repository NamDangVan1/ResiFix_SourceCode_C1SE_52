import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import bcrypt from 'bcrypt';
import { IncidentCategory, PrismaClient, Role } from '@prisma/client';
import { DEFAULT_BUILDING_LOCATION } from '../src/config/building.config';

const BLOCKED_PRODUCTION_HINTS = ['ao4yq1h0', 'calm-block'];

interface StagingApartmentDef {
  id: string;
  apartmentCode: string;
  buildingBlock: string;
  floorNumber: number;
  roomQrCode: string;
  status: string;
}

interface StagingAreaDef {
  qrCode: string;
  areaName: string;
  assetName: string;
  category: IncidentCategory;
  locationLabel: string;
  buildingBlock: string;
  floor: string;
}

function buildOfficial75Apartments(): StagingApartmentDef[] {
  const blocks = [
    { code: 'G', name: 'Tòa G' },
    { code: 'F', name: 'Tòa F' },
    { code: 'E', name: 'Tòa E' },
  ];
  const result: StagingApartmentDef[] = [];
  for (const block of blocks) {
    for (let floor = 1; floor <= 5; floor++) {
      for (let room = 1; room <= 5; room++) {
        const apartmentCode = `${block.code}${floor}${String(room).padStart(2, '0')}`;
        result.push({
          id: `apt-${apartmentCode.toLowerCase()}`,
          apartmentCode,
          buildingBlock: block.name,
          floorNumber: floor,
          roomQrCode: `ROOM:${apartmentCode}`,
          status: 'VACANT',
        });
      }
    }
  }
  return result;
}

function build18CommonAreas(): StagingAreaDef[] {
  const blocks = ['E', 'F', 'G'];
  const list: StagingAreaDef[] = [];
  for (const b of blocks) {
    list.push(
      {
        qrCode: `SANH-${b}-T1`,
        areaName: `Sảnh tầng 1 – Tòa ${b}`,
        assetName: `Sảnh tầng 1 – Tòa ${b}`,
        category: IncidentCategory.OTHER,
        locationLabel: `Sảnh tầng 1 - Tòa ${b} - Cơ sở 120 Hoàng Minh Thảo`,
        buildingBlock: `Tòa ${b}`,
        floor: 'Tầng 1',
      },
      {
        qrCode: `THUONG-${b}`,
        areaName: `Tầng thượng – Tòa ${b}`,
        assetName: `Tầng thượng – Tòa ${b}`,
        category: IncidentCategory.OTHER,
        locationLabel: `Tầng thượng - Tòa ${b} - Cơ sở 120 Hoàng Minh Thảo`,
        buildingBlock: `Tòa ${b}`,
        floor: 'Tầng thượng',
      }
    );
    for (let i = 1; i <= 4; i++) {
      const num = String(i).padStart(2, '0');
      list.push({
        qrCode: `CT-${b}-${num}`,
        areaName: `Cầu thang số ${i} – Tòa ${b}`,
        assetName: `Cầu thang số ${i} – Tòa ${b}`,
        category: IncidentCategory.OTHER,
        locationLabel: `Cầu thang số ${i} - Tòa ${b} - Cơ sở 120 Hoàng Minh Thảo`,
        buildingBlock: `Tòa ${b}`,
        floor: 'Khu vực cầu thang',
      });
    }
  }
  return list;
}

function validateStagingDatabaseUrl(): { databaseUrl: string; hostname: string; databaseName: string } {
  const rawUrl = (process.env.STAGING_DATABASE_URL || process.env.DATABASE_URL || '').trim();
  if (!rawUrl) {
    throw new Error(
      'Thiếu biến môi trường DATABASE_URL (hoặc STAGING_DATABASE_URL) cho staging. Truyền trực tiếp chuỗi kết nối staging vào shell/CI; script này không tự đọc backend/.env.'
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch (err: any) {
    throw new Error(`DATABASE_URL không hợp lệ: ${err?.message || err}`);
  }

  const hostname = parsedUrl.hostname.toLowerCase();
  const databaseName = parsedUrl.pathname.replace(/^\//, '') || 'postgres';

  if (BLOCKED_PRODUCTION_HINTS.some((hint) => hostname.includes(hint))) {
    throw new Error(`TỪ CHỐI THỰC THI: Hostname "${hostname}" khớp với Neon Production.`);
  }

  // Cross-check against backend/.env so staging seed never accidentally hits the configured production DB
  const prodEnvPath = path.resolve(__dirname, '../.env');
  if (fs.existsSync(prodEnvPath)) {
    const parsedEnv = dotenv.parse(fs.readFileSync(prodEnvPath, 'utf8'));
    const envUrl = (parsedEnv.DATABASE_URL || '').trim();
    if (envUrl) {
      try {
        const prodParsed = new URL(envUrl);
        if (
          prodParsed.hostname.toLowerCase() === hostname &&
          prodParsed.pathname === parsedUrl.pathname
        ) {
          throw new Error(
            `TỪ CHỐI THỰC THI: DATABASE_URL trùng với DB trong backend/.env (${hostname}/${databaseName}).`
          );
        }
      } catch (err: any) {
        if (err?.message?.startsWith('TỪ CHỐI THỰC THI')) throw err;
      }
    }
  }

  return { databaseUrl: rawUrl, hostname, databaseName };
}

function validateStagingPassword(): string {
  const pwd = (process.env.STAGING_TEST_PASSWORD || '').trim();
  if (pwd.length < 8 || pwd === '123456') {
    throw new Error(
      'Thiếu STAGING_TEST_PASSWORD hợp lệ (>= 8 ký tự, khác "123456") để tạo tài khoản thử trên staging.'
    );
  }
  return pwd;
}

async function main() {
  const { databaseUrl, hostname, databaseName } = validateStagingDatabaseUrl();
  const stagingPassword = validateStagingPassword();

  const prisma = new PrismaClient({
    datasources: { db: { url: databaseUrl } },
  });

  try {
    const dbMeta = await prisma.$queryRawUnsafe<{ db: string; schema: string }[]>(
      'SELECT current_database() AS db, current_schema() AS schema;'
    );
    console.log(
      `✓ Đã xác minh DB staging: host=${hostname}, database=${dbMeta[0]?.db || databaseName}, schema=${dbMeta[0]?.schema || 'public'}`
    );

    const existingTables = await prisma.$queryRawUnsafe<{ table_name: string }[]>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('Apartment', 'BuildingArea', 'SystemSetting', 'User');`
    );
    if (existingTables.length < 4) {
      throw new Error(
        'Schema staging chưa đầy đủ. Hãy chạy "npx prisma migrate deploy" trước khi chạy seed:staging.'
      );
    }

    const apartments = buildOfficial75Apartments();
    const areas = build18CommonAreas();
    const systemSettings = [
      {
        key: 'emergency_contact',
        value: {
          managerName: 'Ban Quản Lý Staging ResiFix',
          managerPhone: '0901000001',
          fireHotline: '114',
          policeHotline: '113',
          ambulanceHotline: '115',
        },
      },
      {
        key: 'payroll_config',
        value: {
          hourlyRateDefault: 50000,
          baseSalaryDefault: 10400000,
          standardMonthlyHours: 208,
          otMultiplierNormal: 1.5,
          otMultiplierNight: 1.3,
          otMultiplierWeekend: 2.0,
          standardAllowance: 730000,
          holidays: ['2026-01-01', '2026-04-30', '2026-05-01', '2026-09-02', '2026-09-03'],
          buildingLocation: {
            buildingName: DEFAULT_BUILDING_LOCATION.buildingName,
            buildingAddress: DEFAULT_BUILDING_LOCATION.buildingAddress,
            latitude: DEFAULT_BUILDING_LOCATION.latitude,
            longitude: DEFAULT_BUILDING_LOCATION.longitude,
            allowedRadiusMeters: DEFAULT_BUILDING_LOCATION.allowedRadiusMeters,
            isConfirmed: true,
            configAuditLogs: [],
          },
        },
      },
      {
        key: 'cost_config',
        value: {
          anomalyThresholdVnd: 5000000,
          requireReceiptThresholdVnd: 500000,
        },
      },
      {
        key: 'sla_config',
        value: {
          highPriority: { responseMinutes: 15, assignmentMinutes: 30, resolutionHours: 4 },
          mediumPriority: { responseMinutes: 30, assignmentMinutes: 120, resolutionHours: 24 },
          lowPriority: { responseMinutes: 60, assignmentMinutes: 240, resolutionHours: 48 },
          warningThresholdPercent: 80,
          autoEscalationHours: 2,
          alertDebounceMinutes: 15,
        },
      },
    ];

    const passwordHash = await bcrypt.hash(stagingPassword, 10);
    const bmbEmail = (process.env.STAGING_BMB_EMAIL || 'bmb.staging@resifix.test').trim().toLowerCase();
    const techEmail = (process.env.STAGING_TECH_EMAIL || 'tech.staging@resifix.test').trim().toLowerCase();
    const residentEmail = (process.env.STAGING_RESIDENT_EMAIL || 'resident.staging@resifix.test').trim().toLowerCase();

    await prisma.$transaction(async (tx) => {
      for (const apt of apartments) {
        await tx.apartment.upsert({
          where: { apartmentCode: apt.apartmentCode },
          update: {
            buildingBlock: apt.buildingBlock,
            floorNumber: apt.floorNumber,
            roomQrCode: apt.roomQrCode,
          },
          create: apt,
        });
      }

      for (const area of areas) {
        await tx.buildingArea.upsert({
          where: { qrCode: area.qrCode },
          update: {
            areaName: area.areaName,
            assetName: area.assetName,
            category: area.category,
            locationLabel: area.locationLabel,
            buildingBlock: area.buildingBlock,
            floor: area.floor,
            isActive: true,
          },
          create: {
            ...area,
            isActive: true,
          },
        });
      }

      for (const setting of systemSettings) {
        await tx.systemSetting.upsert({
          where: { key: setting.key },
          update: { value: setting.value },
          create: { key: setting.key, value: setting.value },
        });
      }

      await tx.user.upsert({
        where: { phone: '0901000001' },
        update: {
          email: bmbEmail,
          passwordHash,
          fullName: 'BMB Staging Test',
          role: Role.BMB,
          isActive: true,
          isActivated: true,
          mustChangePassword: false,
        },
        create: {
          phone: '0901000001',
          email: bmbEmail,
          passwordHash,
          fullName: 'BMB Staging Test',
          role: Role.BMB,
          isActive: true,
          isActivated: true,
          mustChangePassword: false,
        },
      });

      await tx.user.upsert({
        where: { phone: '0901000002' },
        update: {
          email: techEmail,
          passwordHash,
          fullName: 'Technician Staging Test',
          role: Role.TECHNICIAN,
          specialty: IncidentCategory.PLUMBING,
          specialtyLabel: 'Kỹ thuật viên Điện - Nước',
          shiftName: 'Ca trực Staging 24/7 (00:00 - 23:59)',
          isOnDuty: true,
          isActive: true,
          isActivated: true,
          mustChangePassword: false,
        },
        create: {
          phone: '0901000002',
          email: techEmail,
          passwordHash,
          fullName: 'Technician Staging Test',
          role: Role.TECHNICIAN,
          specialty: IncidentCategory.PLUMBING,
          specialtyLabel: 'Kỹ thuật viên Điện - Nước',
          shiftName: 'Ca trực Staging 24/7 (00:00 - 23:59)',
          isOnDuty: true,
          isActive: true,
          isActivated: true,
          mustChangePassword: false,
        },
      });

      await tx.user.upsert({
        where: { phone: '0901000003' },
        update: {
          email: residentEmail,
          passwordHash,
          fullName: 'Resident Staging Test',
          role: Role.RESIDENT,
          apartmentCode: 'G101',
          buildingBlock: 'Tòa G',
          floorNumber: 1,
          isActive: true,
          isActivated: true,
          mustChangePassword: false,
        },
        create: {
          phone: '0901000003',
          email: residentEmail,
          passwordHash,
          fullName: 'Resident Staging Test',
          role: Role.RESIDENT,
          apartmentCode: 'G101',
          buildingBlock: 'Tòa G',
          floorNumber: 1,
          isActive: true,
          isActivated: true,
          mustChangePassword: false,
        },
      });
    }, { timeout: 60000 });

    console.log('✅ Hoàn tất nạp dữ liệu nền staging (idempotent):');
    console.log(`   - Căn hộ       : ${apartments.length} (G101..G505, F101..F505, E101..E505)`);
    console.log(`   - Khu vực QR   : ${areas.length} (18 khu vực chung tòa E, F, G)`);
    console.log(`   - SystemSetting: ${systemSettings.length} (emergency_contact, payroll_config, cost_config, sla_config)`);
    console.log(`   - Tài khoản thử: BMB (0901000001 / ${bmbEmail}), TECHNICIAN (0901000002 / ${techEmail}), RESIDENT (0901000003 / ${residentEmail})`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('❌ Lỗi seed staging:', err?.message || err);
  process.exit(1);
});
