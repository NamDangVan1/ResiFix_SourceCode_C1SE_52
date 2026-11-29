/**
 * Cấu hình điểm GPS chuẩn cho tòa nhà mẫu ResiFix
 * Cơ sở: Đại học Duy Tân, Hòa Khánh Nam, 120 Hoàng Minh Thảo, Đà Nẵng
 * Google Maps: https://maps.app.goo.gl/ALhEFADGiyKyFdEB6
 */

export interface BuildingLocationConfig {
  buildingName: string;
  campusName: string;
  buildingAddress: string;
  latitude: number;
  longitude: number;
  allowedRadiusMeters: number;
  googleMapsUrl: string;
  isConfirmed: boolean;
}

export const DEFAULT_BUILDING_LOCATION: BuildingLocationConfig = {
  buildingName: 'Đại học Duy Tân',
  campusName: 'Hòa Khánh Nam',
  buildingAddress: '120 Hoàng Minh Thảo, Đà Nẵng',
  latitude: 16.0494,
  longitude: 108.15923,
  allowedRadiusMeters: 200,
  googleMapsUrl: 'https://maps.app.goo.gl/ALhEFADGiyKyFdEB6',
  isConfirmed: true,
};
