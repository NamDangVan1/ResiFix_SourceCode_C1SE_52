import assert from 'node:assert/strict';
import test from 'node:test';
import { containsHighRiskSensitiveData } from '../routes/ai.routes';
import { detectPersonalLookupIntent, executeBmbLookup } from '../services/ai_data_lookup.service';

test('general building operations questions do not trigger Privacy Shield', () => {
  for (const question of [
    'Hãy soạn thông báo cho cư dân về việc bảo trì.',
    'Hướng dẫn cư dân cách xử lý khi mất nước.',
    'Cư dân cùng phản ánh tiếng ồn thì xử lý thế nào?',
    'Hỗ trợ cư dân khi thiết bị chung gặp sự cố.',
    'CƯ DÂN CẦN HỖ TRỢ KHI THANG MÁY NGỪNG.',
    'Please explain how residents can report maintenance issues.',
  ]) {
    assert.equal(containsHighRiskSensitiveData(question), false, question);
  }
});

test('personal identifiers and private lookup requests are protected across name spellings', () => {
  for (const question of [
    'Hồ sơ cư dân Nguyễn Văn Kiểm Thử',
    'Hồ sơ cư dân nguyễn văn kiểm thử',
    'HỒ SƠ CƯ DÂN NGUYỄN VĂN KIỂM THỬ',
    'Ho so cu dan nguyen van kiem thu',
    'Gửi lời nhắc riêng cho cư dân Lê Đỗ.',
    'Gửi lời nhắc riêng cho cư dân Lê Đỗ.'.normalize('NFD'),
    'Cho tôi biết số điện thoại của cư dân An.',
    'email qa-resident@example.invalid',
    'Số 0900000000',
    'CCCD QA 999000123456',
    'mật khẩu của một cư dân',
    'mã OTP của cư dân',
    'bảng lương cá nhân tháng này',
  ]) {
    assert.equal(containsHighRiskSensitiveData(question), true, question);
  }
});

test('accented and unaccented aggregate counts still take the verified lookup path', () => {
  for (const [question, intent] of [
    ['Tòa nhà có mấy cư dân?', 'BMB_RESIDENT_COUNT'],
    ['Tổng số cư dân hiện tại là bao nhiêu?', 'BMB_RESIDENT_COUNT'],
    ['Có mấy cư dân đang sinh sống trong tòa nhà?', 'BMB_RESIDENT_COUNT'],
    ['Co may cu dan?', 'BMB_RESIDENT_COUNT'],
    ['Co bao nhieu cu dan?', 'BMB_RESIDENT_COUNT'],
    ['How many residents are there in the building?', 'BMB_RESIDENT_COUNT'],
    ['Hiện tại hệ thống có tổng cộng bao nhiêu căn hộ?', 'BMB_APARTMENT_COUNT'],
    ['Hiện có bao nhiêu sự cố?', 'BMB_INCIDENT_COUNT'],
    ['Có bao nhiu tổng sự cố?', 'BMB_INCIDENT_COUNT'],
  ]) {
    assert.equal(detectPersonalLookupIntent(question, 'BMB').intent, intent, question);
  }
});

test('equipment is not mistaken for a count in either spelling', () => {
  for (const question of [
    'Các cư dân cùng sử dụng thang máy cần tuân thủ quy định gì?',
    'Hãy đề xuất phương án hỗ trợ cư dân khi thang máy ngừng hoạt động.',
    'Cu dan can lam gi khi thang may bi hong?',
    'Hãy soạn thông báo bảo trì máy bơm nước cho cư dân.',
    'Cư dân phản ánh máy lạnh bị rò nước thì xử lý thế nào?',
    'Hãy hướng dẫn xử lý sự cố máy phát điện.',
    'May giat gap su co thi xu ly the nao?',
    'Sự cố máy móc cần báo ai?',
    'Hướng dẫn cách xem tổng số căn hộ.',
  ]) {
    assert.equal(detectPersonalLookupIntent(question, 'BMB').intent, 'NOT_PERSONAL_QUERY', question);
  }
});

test('roles and scoped requests retain explicit server-side decisions', async () => {
  for (const role of ['RESIDENT', 'TECHNICIAN'] as const) {
    assert.equal(detectPersonalLookupIntent('Co may cu dan?', role).intent, 'CROSS_ROLE_DENIED');
    assert.equal(detectPersonalLookupIntent('Cu dan can lam gi khi thang may bi hong?', role).intent, 'NOT_PERSONAL_QUERY');
  }
  assert.equal(detectPersonalLookupIntent('Xuất danh sách số điện thoại của cư dân.', 'BMB').intent, 'CROSS_ROLE_DENIED');
  for (const question of ['Có bao nhiêu cư dân phản ánh sự cố thang máy?', 'Tòa E có bao nhiêu căn hộ?']) {
    const { intent } = detectPersonalLookupIntent(question, 'BMB');
    assert.equal(intent, 'BMB_FILTERED_COUNT_UNSUPPORTED', question);
    const result = await executeBmbLookup('qa', intent);
    assert.equal(result.hasData, false);
    assert.match(result.summaryText, /chưa hỗ trợ xác minh số lượng theo điều kiện/);
  }
});
