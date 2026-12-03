import React, { useState, useEffect } from 'react';
import {
  Modal,
  StyleSheet,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import {
  UiActivityIndicator as ActivityIndicator,
  UiText as Text,
  UiTextInput as TextInput,
  UiTouchableOpacity as TouchableOpacity,
  UiView as View,
  useUiPreferences,
} from './UiPreferences';
import { formatFriendlyLocationName } from './friendlyFormatters';

interface QrScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onScannedCode: (qrCode: string) => void;
  roleTitle?: string;
}

const SAMPLE_QR_CODES = [
  // Tòa E (6 mã)
  { code: 'SANH-E-T1', name: 'Sảnh T1 (Tòa E)' },
  { code: 'THUONG-E', name: 'Tầng thượng (Tòa E)' },
  { code: 'CT-E-01', name: 'Cầu thang 1 (Tòa E)' },
  { code: 'CT-E-02', name: 'Cầu thang 2 (Tòa E)' },
  { code: 'CT-E-03', name: 'Cầu thang 3 (Tòa E)' },
  { code: 'CT-E-04', name: 'Cầu thang 4 (Tòa E)' },

  // Tòa F (6 mã)
  { code: 'SANH-F-T1', name: 'Sảnh T1 (Tòa F)' },
  { code: 'THUONG-F', name: 'Tầng thượng (Tòa F)' },
  { code: 'CT-F-01', name: 'Cầu thang 1 (Tòa F)' },
  { code: 'CT-F-02', name: 'Cầu thang 2 (Tòa F)' },
  { code: 'CT-F-03', name: 'Cầu thang 3 (Tòa F)' },
  { code: 'CT-F-04', name: 'Cầu thang 4 (Tòa F)' },

  // Tòa G (6 mã)
  { code: 'SANH-G-T1', name: 'Sảnh T1 (Tòa G)' },
  { code: 'THUONG-G', name: 'Tầng thượng (Tòa G)' },
  { code: 'CT-G-01', name: 'Cầu thang 1 (Tòa G)' },
  { code: 'CT-G-02', name: 'Cầu thang 2 (Tòa G)' },
  { code: 'CT-G-03', name: 'Cầu thang 3 (Tòa G)' },
  { code: 'CT-G-04', name: 'Cầu thang 4 (Tòa G)' },

  // Căn hộ hợp lệ
  { code: 'ROOM:E101', name: 'Căn hộ E101 (Tòa E)' },
  { code: 'ROOM:F203', name: 'Căn hộ F203 (Tòa F)' },
  { code: 'ROOM:G505', name: 'Căn hộ G505 (Tòa G)' },
];

export default function QrScannerModal({
  visible,
  onClose,
  onScannedCode,
  roleTitle = 'Quét mã QR Khu vực / Vị trí (FR05)',
}: QrScannerModalProps) {
  const { t, locale } = useUiPreferences();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [cameraKey, setCameraKey] = useState(1);
  const shouldRequestPermission = Boolean(
    permission && !permission.granted && permission.canAskAgain
  );

  // Tự động xin quyền và tạo độ trễ 250ms khi mở Modal để Android kịp khởi tạo SurfaceView
  useEffect(() => {
    if (!visible) return;

    if (shouldRequestPermission) requestPermission();

    const timer = setTimeout(() => {
      setCameraReady(true);
      setCameraKey((prev) => prev + 1);
    }, 250);

    return () => clearTimeout(timer);
  }, [visible, shouldRequestPermission, requestPermission]);

  const handleRequestPermission = async () => {
    setCameraReady(false);
    const res = await requestPermission();
    if (res.granted) {
      setTimeout(() => {
        setCameraReady(true);
        setCameraKey((prev) => prev + 1);
      }, 300);
    }
  };

  const handleBarcodeScanned = ({ data }: { type: string; data: string }) => {
    if (scanned || !data) return;
    setScanned(true);

    let cleanCode = data.replace(/[\u200B-\u200D\uFEFF]/g, '').trim().toUpperCase();
    try {
      if (cleanCode.startsWith('{')) {
        const parsed = JSON.parse(data);
        if (parsed.qrCode) cleanCode = String(parsed.qrCode).trim().toUpperCase();
      } else {
        const queryMatch = data.match(/[?&](?:data|qrcode|code)=([^&#]+)/i);
        if (queryMatch?.[1]) {
          cleanCode = decodeURIComponent(queryMatch[1]).trim().toUpperCase();
        } else if (/^https?:\/\//i.test(data)) {
          const parsedUrl = new URL(data);
          const fromParam =
            parsedUrl.searchParams.get('data') ||
            parsedUrl.searchParams.get('qrCode') ||
            parsedUrl.searchParams.get('code');
          if (fromParam) {
            cleanCode = fromParam.trim().toUpperCase();
          } else {
            const parts = parsedUrl.pathname.split('/').filter(Boolean);
            cleanCode = (parts[parts.length - 1] || cleanCode).trim().toUpperCase();
          }
        } else if (cleanCode.includes('/')) {
          const parts = cleanCode.split('/').filter(Boolean);
          cleanCode = (parts[parts.length - 1] || cleanCode).trim().toUpperCase();
        }
      }
    } catch {
      // Giữ nguyên chuỗi gốc
    }

    onScannedCode(cleanCode);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          {/* Header Modal */}
          <View style={styles.headerRow}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.headerTitle}>{t(roleTitle)}</Text>
              <Text style={styles.headerSub}>
                {t("Hướng camera vào tem QR dán tại khu vực để tự động điền vị trí")}</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Khung ngắm Camera thực tế đã fix lỗi màn hình đen trên Android */}
          <View style={styles.cameraContainer}>
            {!permission ? (
              <View style={styles.centerBox}>
                <ActivityIndicator color="#38BDF8" size="large" />
                <Text style={styles.permissionText}>{t("Đang kiểm tra quyền Camera...")}</Text>
              </View>
            ) : !permission.granted ? (
              <View style={styles.centerBox}>
                
                <Text style={styles.permissionText}>
                  {t("Ứng dụng cần quyền truy cập Camera để quét mã QR khu vực (FR05).")}</Text>
                <TouchableOpacity
                  style={styles.grantBtn}
                  onPress={handleRequestPermission}
                >
                  <Text style={styles.grantBtnText}>{t("Cấp quyền Camera ngay")}</Text>
                </TouchableOpacity>
              </View>
            ) : !cameraReady ? (
              <View style={styles.centerBox}>
                <ActivityIndicator color="#38BDF8" size="large" />
                <Text style={styles.permissionText}>{t("Đang khởi động ống kính...")}</Text>
              </View>
            ) : (
              <View style={styles.cameraActiveWrapper}>
                <CameraView
                  key={`cam-${cameraKey}-${facing}`}
                  style={styles.cameraPreview}
                  facing={facing}
                  barcodeScannerSettings={{
                    barcodeTypes: ['qr'],
                  }}
                  onBarcodeScanned={scanned ? undefined : handleBarcodeScanned}
                />

                {/* Lớp phủ khung ngắm dùng pointerEvents="none" để không chặn SurfaceView của Android */}
                <View pointerEvents="none" style={styles.viewfinderWrapper}>
                  <View style={styles.viewfinderBox}>
                    <View style={[styles.corner, styles.topLeft]} />
                    <View style={[styles.corner, styles.topRight]} />
                    <View style={[styles.corner, styles.bottomLeft]} />
                    <View style={[styles.corner, styles.bottomRight]} />
                  </View>
                  <Text style={styles.scanHintText}>
                    {t("Đặt mã QR khu vực vào giữa khung ngắm")}</Text>
                </View>

                {/* Nút làm mới ống kính hoặc đổi Camera Trước/Sau nếu máy Android bị kẹt phần cứng */}
                <View style={styles.cameraControlBar}>
                  <TouchableOpacity
                    style={styles.camSmallBtn}
                    onPress={() => setCameraKey((prev) => prev + 1)}
                  >
                    <Text style={styles.camSmallBtnText}>{t("Làm mới Camera")}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.camSmallBtn}
                    onPress={() =>
                      setFacing((prev) => (prev === 'back' ? 'front' : 'back'))
                    }
                  >
                    <Text style={styles.camSmallBtnText}>{t("Đổi Camera")}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          {/* Ô nhập mã thủ công nếu tem QR bị mờ rách */}
          <Text style={styles.sectionLabel}>{t("Hoặc nhập vị trí nếu tem QR bị mờ:")}</Text>
          <View style={styles.manualRow}>
            <TextInput
              style={styles.manualInput}
              placeholder={t("VD: Sảnh tầng 1, Cầu thang số 4, Căn hộ F203...")}
              placeholderTextColor="#94A3B8"
              value={manualCode}
              onChangeText={setManualCode}
              autoCapitalize="characters"
            />
            <TouchableOpacity
              style={styles.manualConfirmBtn}
              onPress={() => {
                if (manualCode.trim()) {
                  onScannedCode(manualCode.trim().toUpperCase());
                  onClose();
                }
              }}
            >
              <Text style={styles.manualConfirmText}>{t("Tra cứu")}</Text>
            </TouchableOpacity>
          </View>

          {/* Danh sách mã QR mẫu trong Database để bấm test nhanh khi thuyết trình */}
          <Text style={styles.sectionLabel}>
            {t("Chọn nhanh khu vực mẫu (Dùng khi Demo):")}</Text>
          <View style={styles.quickChipsWrap}>
            {SAMPLE_QR_CODES.map((item) => (
              <TouchableOpacity
                key={item.code}
                style={styles.quickQrChip}
                onPress={() => {
                  onScannedCode(item.code);
                  onClose();
                }}
              >
                <Text style={styles.quickQrName}>{formatFriendlyLocationName(item.name, locale)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  headerTitle: { fontSize: 16.5, fontWeight: '800', color: '#0F172A' },
  headerSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeBtnText: { fontSize: 15, fontWeight: '800', color: '#334155' },
  cameraContainer: {
    width: '100%',
    height: 260,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    marginBottom: 12,
  },
  cameraActiveWrapper: {
    width: '100%',
    height: 260,
    position: 'relative',
  },
  cameraPreview: {
    width: '100%',
    height: 260,
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  permissionText: {
    color: '#E2E8F0',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 12,
    lineHeight: 19,
  },
  grantBtn: {
    backgroundColor: '#1D61E7',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  grantBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13.5 },
  viewfinderWrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewfinderBox: {
    width: 160,
    height: 160,
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 26,
    height: 26,
    borderColor: '#38BDF8',
  },
  topLeft: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 10 },
  topRight: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 10 },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 10,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 10,
  },
  scanHintText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  cameraControlBar: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    gap: 6,
  },
  camSmallBtn: {
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  camSmallBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
    marginTop: 2,
  },
  manualRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  manualInput: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13.5,
    backgroundColor: '#F8FAFC',
    color: '#0F172A',
  },
  manualConfirmBtn: {
    backgroundColor: '#1D61E7',
    paddingHorizontal: 16,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  manualConfirmText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  quickChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  quickQrChip: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  quickQrCode: { fontSize: 12, fontWeight: '800', color: '#1D4ED8' },
  quickQrName: { fontSize: 10.5, color: '#475569' },
});
