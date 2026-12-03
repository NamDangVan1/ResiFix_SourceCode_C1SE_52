-- ============================================================================
-- RESIFIX (C1SE.52) - SQL ĐĂNG KÝ 18 MÃ QR KHU VỰC CHUNG TÒA NHÀ E, F, G
-- ĐỊA ĐIỂM: ĐẠI HỌC DUY TÂN - 120 HOÀNG MINH THẢO, ĐÀ NẴNG
-- GHI CHÚ: Bản ghi chỉ được thực thi khi có sự phê duyệt từ quản trị viên.
--          Có kiểm tra trùng ("ON CONFLICT (qrCode) DO NOTHING") bảo đảm an toàn 100%.
-- ============================================================================

INSERT INTO "BuildingArea" (
  "id",
  "qrCode",
  "areaName",
  "assetName",
  "category",
  "locationLabel",
  "buildingBlock",
  "floor",
  "isActive",
  "createdAt"
) VALUES
  -- --------------------------------------------------------------------------
  -- TÒA E (6 MÃ)
  -- --------------------------------------------------------------------------
  (
    'e0010001-0000-4000-8000-000000000001',
    'SANH-E-T1',
    'Sảnh tầng 1 – Tòa E',
    'Sảnh tầng 1 – Tòa E',
    'OTHER',
    'Sảnh tầng 1 - Tòa E - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa E',
    'Tầng 1',
    true,
    NOW()
  ),
  (
    'e0010002-0000-4000-8000-000000000002',
    'THUONG-E',
    'Tầng thượng – Tòa E',
    'Tầng thượng – Tòa E',
    'OTHER',
    'Tầng thượng - Tòa E - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa E',
    'Tầng thượng',
    true,
    NOW()
  ),
  (
    'e0010003-0000-4000-8000-000000000003',
    'CT-E-01',
    'Cầu thang số 1 – Tòa E',
    'Cầu thang số 1 – Tòa E',
    'OTHER',
    'Cầu thang số 1 - Tòa E - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa E',
    'Khu vực cầu thang',
    true,
    NOW()
  ),
  (
    'e0010004-0000-4000-8000-000000000004',
    'CT-E-02',
    'Cầu thang số 2 – Tòa E',
    'Cầu thang số 2 – Tòa E',
    'OTHER',
    'Cầu thang số 2 - Tòa E - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa E',
    'Khu vực cầu thang',
    true,
    NOW()
  ),
  (
    'e0010005-0000-4000-8000-000000000005',
    'CT-E-03',
    'Cầu thang số 3 – Tòa E',
    'Cầu thang số 3 – Tòa E',
    'OTHER',
    'Cầu thang số 3 - Tòa E - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa E',
    'Khu vực cầu thang',
    true,
    NOW()
  ),
  (
    'e0010006-0000-4000-8000-000000000006',
    'CT-E-04',
    'Cầu thang số 4 – Tòa E',
    'Cầu thang số 4 – Tòa E',
    'OTHER',
    'Cầu thang số 4 - Tòa E - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa E',
    'Khu vực cầu thang',
    true,
    NOW()
  ),

  -- --------------------------------------------------------------------------
  -- TÒA F (6 MÃ)
  -- --------------------------------------------------------------------------
  (
    'f0010001-0000-4000-8000-000000000001',
    'SANH-F-T1',
    'Sảnh tầng 1 – Tòa F',
    'Sảnh tầng 1 – Tòa F',
    'OTHER',
    'Sảnh tầng 1 - Tòa F - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa F',
    'Tầng 1',
    true,
    NOW()
  ),
  (
    'f0010002-0000-4000-8000-000000000002',
    'THUONG-F',
    'Tầng thượng – Tòa F',
    'Tầng thượng – Tòa F',
    'OTHER',
    'Tầng thượng - Tòa F - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa F',
    'Tầng thượng',
    true,
    NOW()
  ),
  (
    'f0010003-0000-4000-8000-000000000003',
    'CT-F-01',
    'Cầu thang số 1 – Tòa F',
    'Cầu thang số 1 – Tòa F',
    'OTHER',
    'Cầu thang số 1 - Tòa F - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa F',
    'Khu vực cầu thang',
    true,
    NOW()
  ),
  (
    'f0010004-0000-4000-8000-000000000004',
    'CT-F-02',
    'Cầu thang số 2 – Tòa F',
    'Cầu thang số 2 – Tòa F',
    'OTHER',
    'Cầu thang số 2 - Tòa F - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa F',
    'Khu vực cầu thang',
    true,
    NOW()
  ),
  (
    'f0010005-0000-4000-8000-000000000005',
    'CT-F-03',
    'Cầu thang số 3 – Tòa F',
    'Cầu thang số 3 – Tòa F',
    'OTHER',
    'Cầu thang số 3 - Tòa F - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa F',
    'Khu vực cầu thang',
    true,
    NOW()
  ),
  (
    'f0010006-0000-4000-8000-000000000006',
    'CT-F-04',
    'Cầu thang số 4 – Tòa F',
    'Cầu thang số 4 – Tòa F',
    'OTHER',
    'Cầu thang số 4 - Tòa F - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa F',
    'Khu vực cầu thang',
    true,
    NOW()
  ),

  -- --------------------------------------------------------------------------
  -- TÒA G (6 MÃ)
  -- --------------------------------------------------------------------------
  (
    'a0010001-0000-4000-8000-000000000001',
    'SANH-G-T1',
    'Sảnh tầng 1 – Tòa G',
    'Sảnh tầng 1 – Tòa G',
    'OTHER',
    'Sảnh tầng 1 - Tòa G - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa G',
    'Tầng 1',
    true,
    NOW()
  ),
  (
    'a0010002-0000-4000-8000-000000000002',
    'THUONG-G',
    'Tầng thượng – Tòa G',
    'Tầng thượng – Tòa G',
    'OTHER',
    'Tầng thượng - Tòa G - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa G',
    'Tầng thượng',
    true,
    NOW()
  ),
  (
    'a0010003-0000-4000-8000-000000000003',
    'CT-G-01',
    'Cầu thang số 1 – Tòa G',
    'Cầu thang số 1 – Tòa G',
    'OTHER',
    'Cầu thang số 1 - Tòa G - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa G',
    'Khu vực cầu thang',
    true,
    NOW()
  ),
  (
    'a0010004-0000-4000-8000-000000000004',
    'CT-G-02',
    'Cầu thang số 2 – Tòa G',
    'Cầu thang số 2 – Tòa G',
    'OTHER',
    'Cầu thang số 2 - Tòa G - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa G',
    'Khu vực cầu thang',
    true,
    NOW()
  ),
  (
    'a0010005-0000-4000-8000-000000000005',
    'CT-G-03',
    'Cầu thang số 3 – Tòa G',
    'Cầu thang số 3 – Tòa G',
    'OTHER',
    'Cầu thang số 3 - Tòa G - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa G',
    'Khu vực cầu thang',
    true,
    NOW()
  ),
  (
    'a0010006-0000-4000-8000-000000000006',
    'CT-G-04',
    'Cầu thang số 4 – Tòa G',
    'Cầu thang số 4 – Tòa G',
    'OTHER',
    'Cầu thang số 4 - Tòa G - Cơ sở 120 Hoàng Minh Thảo',
    'Tòa G',
    'Khu vực cầu thang',
    true,
    NOW()
  )
ON CONFLICT ("qrCode") DO NOTHING;
