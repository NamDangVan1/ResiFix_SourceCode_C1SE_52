import React, {
  useEffect,
  useState,
  useRef,
  useCallback,
  useMemo,
} from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  Platform,
  useWindowDimensions,
  Keyboard,
  AccessibilityInfo,
  TouchableWithoutFeedback,
  BackHandler,
  Easing,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  UiActivityIndicator as ActivityIndicator,
  UiScrollView as ScrollView,
  UiText as Text,
  UiTextInput as TextInput,
  UiTouchableOpacity as TouchableOpacity,
  UiView as View,
} from './UiPreferences';

export type FloatingAiState =
  | 'COLLAPSED'
  | 'DRAGGING'
  | 'EXPANDING'
  | 'EXPANDED'
  | 'COLLAPSING';

export interface FloatingAiChatProps {
  user: {
    id: string;
    role: 'RESIDENT' | 'TECHNICIAN' | 'BMB' | string;
    name?: string;
  } | null;
  token: string | null;
  themeMode: 'light' | 'dark';
  locale: 'vi' | 'en';
  isCameraOrModalActive?: boolean;
  visible?: boolean;
  onVisibilityChange?: (visible: boolean) => void;
  aiMessages: Array<{
    id: string;
    sender: 'user' | 'assistant';
    text: string;
    timestamp: Date;
    isFallback?: boolean;
    isPersonalData?: boolean;
    isDenied?: boolean;
  }>;
  aiLoading: boolean;
  aiError: string | null;
  aiInput: string;
  setAiInput: (val: string) => void;
  onSendMessage: (text?: string) => Promise<void> | void;
  onClearChat: () => void;
  translate: (key: string) => string;
}

const STORAGE_KEY_POS = 'resifix.floating_ai.position';
const BUBBLE_SIZE = 58;
const DRAG_THRESHOLD = 8;

/**
 * Friendly Vector Robot Avatar
 * Thiết kế robot AI hiện đại, thân thiện, tinh tế và đồng bộ với ResiFix
 */
export const FriendlyRobotAvatar: React.FC<{
  size?: number;
  isDark?: boolean;
  animatedScale?: Animated.Value;
}> = ({ size = 38, isDark = false, animatedScale }) => {
  const headW = size;
  const headH = Math.round(size * 0.82);

  const content = (
    <View style={{ width: headW, height: headW, alignItems: 'center', justifyContent: 'center' }}>
      {/* 1. Ăng-ten với đèn phát tín hiệu */}
      <View style={{ alignItems: 'center', marginBottom: -1 }}>
        <View
          style={{
            width: Math.max(4, Math.round(size * 0.12)),
            height: Math.max(4, Math.round(size * 0.12)),
            borderRadius: Math.round(size * 0.06),
            backgroundColor: '#38BDF8',
            borderWidth: 1,
            borderColor: '#FFFFFF',
            shadowColor: '#38BDF8',
            shadowOpacity: 0.8,
            shadowRadius: 3,
            elevation: 3,
          }}
        />
        <View
          style={{
            width: 2,
            height: Math.round(size * 0.14),
            backgroundColor: isDark ? '#94A3B8' : '#CBD5E1',
          }}
        />
      </View>

      {/* 2. Phần đầu Robot và tai nghe 2 bên */}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {/* Tai nghe trái */}
        <View
          style={{
            width: 3,
            height: Math.round(headH * 0.45),
            borderTopLeftRadius: 3,
            borderBottomLeftRadius: 3,
            backgroundColor: isDark ? '#64748B' : '#94A3B8',
          }}
        />

        {/* Khung đầu Robot */}
        <View
          style={{
            width: Math.round(headW * 0.84),
            height: headH,
            borderRadius: Math.round(size * 0.24),
            backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
            borderWidth: 1.5,
            borderColor: isDark ? '#475569' : '#DBEAFE',
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 4,
            shadowColor: '#000000',
            shadowOpacity: 0.15,
            shadowRadius: 3,
            elevation: 2,
          }}
        >
          {/* Màn hình hiển thị gương mặt Robot */}
          <View
            style={{
              width: '90%',
              height: '75%',
              borderRadius: Math.round(size * 0.16),
              backgroundColor: '#0F172A',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-around',
              paddingHorizontal: 3,
            }}
          >
            {/* Mắt trái hình vòm thân thiện */}
            <View
              style={{
                width: Math.round(size * 0.18),
                height: Math.round(size * 0.22),
                borderRadius: Math.round(size * 0.09),
                backgroundColor: '#38BDF8',
                shadowColor: '#38BDF8',
                shadowOpacity: 0.9,
                shadowRadius: 4,
                elevation: 4,
              }}
            />
            {/* Mắt phải hình vòm thân thiện */}
            <View
              style={{
                width: Math.round(size * 0.18),
                height: Math.round(size * 0.22),
                borderRadius: Math.round(size * 0.09),
                backgroundColor: '#38BDF8',
                shadowColor: '#38BDF8',
                shadowOpacity: 0.9,
                shadowRadius: 4,
                elevation: 4,
              }}
            />
          </View>
        </View>

        {/* Tai nghe phải */}
        <View
          style={{
            width: 3,
            height: Math.round(headH * 0.45),
            borderTopRightRadius: 3,
            borderBottomRightRadius: 3,
            backgroundColor: isDark ? '#64748B' : '#94A3B8',
          }}
        />
      </View>
    </View>
  );

  if (animatedScale) {
    return <Animated.View style={{ transform: [{ scale: animatedScale }] }}>{content}</Animated.View>;
  }

  return content;
};

export const FloatingAiChat: React.FC<FloatingAiChatProps> = ({
  user,
  token,
  themeMode,
  locale,
  isCameraOrModalActive = false,
  visible = false,
  onVisibilityChange,
  aiMessages,
  aiLoading,
  aiError,
  aiInput,
  setAiInput,
  onSendMessage,
  onClearChat,
  translate,
}) => {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isMobileLayout = windowWidth < 768;
  const isDark = themeMode === 'dark';

  // State Machine: COLLAPSED, DRAGGING, EXPANDING, EXPANDED, COLLAPSING
  const [state, setState] = useState<FloatingAiState>('COLLAPSED');
  const [reduceMotion, setReduceMotion] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  // Position coordinates
  const sideMargin = 16;
  const topSafe = Platform.OS === 'ios' ? 56 : 36;
  const bottomSafe = Platform.OS === 'ios' ? 96 : 72;
  const minY = topSafe;
  const maxY = Math.max(minY, windowHeight - BUBBLE_SIZE - bottomSafe);
  const leftX = sideMargin;
  const rightX = Math.max(leftX, windowWidth - BUBBLE_SIZE - sideMargin);

  // Animated values
  const pan = useRef(new Animated.ValueXY({ x: rightX, y: windowHeight * 0.70 })).current;
  const animProgress = useRef(new Animated.Value(0)).current; // 0 = collapsed, 1 = expanded
  const bubbleScale = useRef(new Animated.Value(1)).current;
  const robotIdleAnim = useRef(new Animated.Value(1)).current;

  // Origin delta for smooth morphing animation from bubble to panel
  const [originDelta, setOriginDelta] = useState({ x: 0, y: 0 });

  // Refs for tracking drag coordinates without re-renders
  const currentPosRef = useRef({ x: rightX, y: windowHeight * 0.70 });
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: rightX, y: windowHeight * 0.70, touchX: 0, touchY: 0, time: 0 });
  const aiScrollViewRef = useRef<any>(null);

  // 1. Accessibility reduce motion detection
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);

  // 2. Robot Idle Breathing Animation (Làm trợ lý AI sinh động)
  useEffect(() => {
    if (reduceMotion) return;
    const idleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(robotIdleAnim, {
          toValue: 1.05,
          duration: 1600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(robotIdleAnim, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    idleLoop.start();
    return () => idleLoop.stop();
  }, [reduceMotion, robotIdleAnim]);

  // 3. iOS & Mobile Keyboard Height Listener (Sửa lỗi che ô nhập trên iPhone)
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      const h = e.endCoordinates.height;
      setKeyboardHeight(h);
      setTimeout(() => {
        aiScrollViewRef.current?.scrollToEnd?.({ animated: true });
      }, 100);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Update currentPosRef when pan changes
  useEffect(() => {
    const id = pan.addListener((value) => {
      currentPosRef.current = value;
    });
    return () => {
      pan.removeListener(id);
    };
  }, [pan]);

  // 4. Dimensioning & Position Calculation (Tránh che bàn phím & tối ưu responsive)
  const keyboardOffset = isMobileLayout && keyboardHeight > 0 ? keyboardHeight : 0;
  const panelWidth = isMobileLayout
    ? Math.min(windowWidth - 24, 440)
    : Math.min(420, windowWidth - 32);

  // Tính chiều cao tối đa khả dụng khi bàn phím mở
  const maxAvailableHeight = windowHeight - topSafe - (keyboardOffset > 0 ? keyboardOffset + 12 : bottomSafe + 16);
  const panelHeight = isMobileLayout
    ? Math.min(keyboardOffset > 0 ? maxAvailableHeight : windowHeight * 0.78, 640)
    : Math.min(620, windowHeight - 90);

  // Vị trí Top của panel: khi bàn phím mở, đáy panel tự động ghìm trên bàn phím đúng 8px
  const panelTop = isMobileLayout
    ? (keyboardOffset > 0
        ? Math.max(topSafe + 6, windowHeight - keyboardOffset - panelHeight - 8)
        : Math.max(topSafe + 10, (windowHeight - panelHeight) / 2))
    : Math.max(topSafe + 10, Math.min(windowHeight - panelHeight - bottomSafe, currentPosRef.current.y - panelHeight + 60));

  const isBubbleOnRight = currentPosRef.current.x + BUBBLE_SIZE / 2 >= windowWidth / 2;
  const panelLeft = isMobileLayout
    ? (windowWidth - panelWidth) / 2
    : isBubbleOnRight
    ? Math.max(sideMargin, windowWidth - panelWidth - sideMargin)
    : sideMargin;

  // Restore saved position on mount
  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY_POS)
      .then((raw) => {
        if (!mounted || !raw) return;
        try {
          const parsed = JSON.parse(raw);
          const snapX = parsed.side === 'left' ? leftX : rightX;
          const yRatio = typeof parsed.yRatio === 'number' ? parsed.yRatio : 0.70;
          const snapY = Math.max(minY, Math.min(maxY, windowHeight * yRatio));
          pan.setValue({ x: snapX, y: snapY });
          currentPosRef.current = { x: snapX, y: snapY };
        } catch {}
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [leftX, rightX, minY, maxY, windowHeight]);

  // Expand Chat Animation
  const expandChat = useCallback(() => {
    if (state === 'EXPANDED' || state === 'EXPANDING') return;

    const pCenterX = panelLeft + panelWidth / 2;
    const pCenterY = panelTop + panelHeight / 2;
    const bCenterX = currentPosRef.current.x + BUBBLE_SIZE / 2;
    const bCenterY = currentPosRef.current.y + BUBBLE_SIZE / 2;
    setOriginDelta({ x: bCenterX - pCenterX, y: bCenterY - pCenterY });

    setState('EXPANDING');
    onVisibilityChange?.(true);

    if (reduceMotion) {
      animProgress.setValue(1);
      setState('EXPANDED');
      return;
    }

    Animated.parallel([
      Animated.spring(animProgress, {
        toValue: 1,
        damping: 18,
        mass: 0.85,
        stiffness: 240,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(bubbleScale, {
        toValue: 0.5,
        duration: 160,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start(() => {
      setState('EXPANDED');
    });
  }, [
    state,
    reduceMotion,
    animProgress,
    bubbleScale,
    onVisibilityChange,
    panelLeft,
    panelWidth,
    panelTop,
    panelHeight,
  ]);

  // Collapse Chat Animation
  const collapseChat = useCallback(() => {
    if (state === 'COLLAPSED' || state === 'COLLAPSING') return;

    const pCenterX = panelLeft + panelWidth / 2;
    const pCenterY = panelTop + panelHeight / 2;
    const bCenterX = currentPosRef.current.x + BUBBLE_SIZE / 2;
    const bCenterY = currentPosRef.current.y + BUBBLE_SIZE / 2;
    setOriginDelta({ x: bCenterX - pCenterX, y: bCenterY - pCenterY });

    setState('COLLAPSING');
    Keyboard.dismiss();

    if (reduceMotion) {
      animProgress.setValue(0);
      bubbleScale.setValue(1);
      setState('COLLAPSED');
      onVisibilityChange?.(false);
      return;
    }

    Animated.parallel([
      Animated.timing(animProgress, {
        toValue: 0,
        duration: 210,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.spring(bubbleScale, {
        toValue: 1,
        damping: 16,
        stiffness: 220,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start(() => {
      setState('COLLAPSED');
      onVisibilityChange?.(false);
    });
  }, [
    state,
    reduceMotion,
    animProgress,
    bubbleScale,
    onVisibilityChange,
    panelLeft,
    panelWidth,
    panelTop,
    panelHeight,
  ]);

  // Android hardware back button
  useEffect(() => {
    if (Platform.OS === 'android' && (state === 'EXPANDED' || state === 'EXPANDING')) {
      const onBackPress = () => {
        collapseChat();
        return true;
      };
      const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => sub.remove();
    }
  }, [state, collapseChat]);

  // Sync external visible prop
  useEffect(() => {
    if (visible && (state === 'COLLAPSED' || state === 'COLLAPSING')) {
      expandChat();
    } else if (!visible && (state === 'EXPANDED' || state === 'EXPANDING')) {
      collapseChat();
    }
  }, [visible, state, expandChat, collapseChat]);

  // PanResponder for drag and snap
  const panResponder = useMemo(() => {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.hypot(gestureState.dx, gestureState.dy) > DRAG_THRESHOLD;
      },
      onPanResponderGrant: (_, gestureState) => {
        isDraggingRef.current = false;
        pan.stopAnimation((value) => {
          if (value) currentPosRef.current = value;
        });
        dragStartRef.current = {
          x: currentPosRef.current.x,
          y: currentPosRef.current.y,
          touchX: gestureState.x0,
          touchY: gestureState.y0,
          time: Date.now(),
        };
        Animated.spring(bubbleScale, {
          toValue: 1.08,
          damping: 14,
          stiffness: 260,
          useNativeDriver: Platform.OS !== 'web',
        }).start();
      },
      onPanResponderMove: (_, gestureState) => {
        const dist = Math.hypot(gestureState.dx, gestureState.dy);
        if (dist > DRAG_THRESHOLD) {
          if (!isDraggingRef.current) {
            isDraggingRef.current = true;
            setState('DRAGGING');
          }
          const nextX = Math.max(leftX, Math.min(rightX, dragStartRef.current.x + gestureState.dx));
          const nextY = Math.max(minY, Math.min(maxY, dragStartRef.current.y + gestureState.dy));
          pan.setValue({ x: nextX, y: nextY });
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        const dist = Math.hypot(gestureState.dx, gestureState.dy);
        const duration = Date.now() - dragStartRef.current.time;

        Animated.spring(bubbleScale, {
          toValue: 1,
          damping: 14,
          stiffness: 260,
          useNativeDriver: Platform.OS !== 'web',
        }).start();

        if (!isDraggingRef.current && dist <= DRAG_THRESHOLD && duration < 350) {
          // TAP: Mở rộng Chatbot
          expandChat();
          return;
        }

        // DRAG: Snap vào cạnh gần nhất
        const curX = currentPosRef.current.x;
        const curY = currentPosRef.current.y;
        const midScreen = windowWidth / 2;
        const snapToLeft = curX + BUBBLE_SIZE / 2 < midScreen;
        const targetX = snapToLeft ? leftX : rightX;
        const targetY = Math.max(minY, Math.min(maxY, curY));

        Animated.spring(pan, {
          toValue: { x: targetX, y: targetY },
          damping: 18,
          mass: 0.9,
          stiffness: 220,
          useNativeDriver: Platform.OS !== 'web',
        }).start(() => {
          setState('COLLAPSED');
          void AsyncStorage.setItem(
            STORAGE_KEY_POS,
            JSON.stringify({
              side: snapToLeft ? 'left' : 'right',
              yRatio: targetY / windowHeight,
            })
          ).catch(() => {});
        });
      },
    });
  }, [
    leftX,
    rightX,
    minY,
    maxY,
    windowWidth,
    windowHeight,
    bubbleScale,
    pan,
    expandChat,
  ]);

  // Role-based suggestions
  const suggestionChips = useMemo(() => {
    const role = user?.role;
    if (role === 'RESIDENT') {
      return [
        translate('Kiểm tra sự cố của tôi'),
        translate('Tôi có bao nhiêu sự cố đang xử lý?'),
        translate('Sự cố nào đang chờ tôi nghiệm thu?'),
        translate('Sự cố gần nhất của tôi là gì?'),
      ];
    }
    if (role === 'TECHNICIAN') {
      return [
        translate('Xem công việc hôm nay'),
        translate('Nhiệm vụ tiếp theo của tôi là gì?'),
        translate('Xem chấm công của tôi'),
        translate('Xem bảng lương cá nhân'),
      ];
    }
    return [
      translate('Xem công việc tôi phụ trách'),
      translate('Hồ sơ của tôi'),
      translate('Cách duyệt giải trình chấm công?'),
      translate('Cách khóa bảng lương hàng tháng?'),
    ];
  }, [user?.role, translate]);

  // Parse markdown bold **text**
  const renderFormattedText = useCallback((rawText: string, textColor: string) => {
    if (!rawText) return null;
    const lines = rawText.split('\n');
    return (
      <View style={{ gap: 4 }}>
        {lines.map((line, lIdx) => {
          if (!line.trim()) {
            return <View key={lIdx} style={{ height: 6 }} />;
          }
          const parts = line.split(/(\*\*[^*]+\*\*)/g);
          return (
            <Text key={lIdx} style={{ fontSize: 13.5, lineHeight: 20, color: textColor }}>
              {parts.map((part, pIdx) => {
                if (part.startsWith('**') && part.endsWith('**')) {
                  return (
                    <Text key={pIdx} style={{ fontWeight: '700', color: textColor }}>
                      {part.slice(2, -2)}
                    </Text>
                  );
                }
                return part;
              })}
            </Text>
          );
        })}
      </View>
    );
  }, []);

  // Don't render for Guest or if camera/modal is active
  if (!user || user.role === 'GUEST' || isCameraOrModalActive) {
    return null;
  }

  // Animation transforms
  const isExpandedOrExpanding = state === 'EXPANDED' || state === 'EXPANDING';

  // Morphing translate
  const panelTranslateX = animProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [originDelta.x, 0],
  });

  const panelTranslateY = animProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [originDelta.y, 0],
  });

  const panelScale = animProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.15, 1],
  });

  const panelOpacity = animProgress.interpolate({
    inputRange: [0, 0.2, 1],
    outputRange: [0, 0.85, 1],
  });

  const backdropOpacity = animProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0.45],
  });

  const bubbleOpacity = animProgress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 0.2, 0],
  });

  const contentOpacity = animProgress.interpolate({
    inputRange: [0, 0.45, 1],
    outputRange: [0, 0.35, 1],
  });

  const bgColor = isDark ? '#111111' : '#FFFFFF';
  const borderColor = isDark ? '#292929' : '#E5E7EB';
  const textColor = isDark ? '#F8FAFC' : '#0F172A';
  const mutedColor = isDark ? '#94A3B8' : '#64748B';

  return (
    <View
      pointerEvents="box-none"
      style={[
        StyleSheet.absoluteFill,
        styles.rootContainer,
        Platform.OS === 'web' && ({ pointerEvents: 'none' } as any),
      ]}
    >
      {/* 1. Backdrop CHỈ DÀNH CHO MOBILE để không chặn thao tác trên Web */}
      {Platform.OS !== 'web' && isExpandedOrExpanding && (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.backdrop,
            {
              opacity: backdropOpacity,
            },
          ]}
        >
          <TouchableWithoutFeedback onPress={collapseChat}>
            <View style={StyleSheet.absoluteFill} />
          </TouchableWithoutFeedback>
        </Animated.View>
      )}

      {/* 2. Cửa sổ Chat nổi (Expanded Panel) - Nở ra từ tọa độ bong bóng */}
      <Animated.View
        pointerEvents={isExpandedOrExpanding ? 'auto' : 'none'}
        style={[
          styles.panelContainer,
          {
            width: panelWidth,
            height: panelHeight,
            top: panelTop,
            left: panelLeft,
            backgroundColor: bgColor,
            borderColor,
            opacity: panelOpacity,
            transform: [
              { translateX: panelTranslateX },
              { translateY: panelTranslateY },
              { scale: panelScale },
            ],
          },
          Platform.OS === 'web' && ({
            pointerEvents: isExpandedOrExpanding ? 'auto' : 'none',
            display: isExpandedOrExpanding ? 'flex' : 'none',
          } as any),
        ]}
      >
        <View style={{ flex: 1, flexDirection: 'column' }}>
          {/* Header Panel */}
          <View
            style={[
              styles.panelHeader,
              {
                backgroundColor: isDark ? '#0A0A0A' : '#FAFAFA',
                borderBottomColor: borderColor,
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              {/* Robot Avatar trong Header */}
              <View
                style={[
                  styles.headerIconBadge,
                  {
                    backgroundColor: isDark ? '#1E293B' : '#EFF6FF',
                    borderColor: isDark ? '#334155' : '#DBEAFE',
                  },
                ]}
              >
                <FriendlyRobotAvatar size={24} isDark={isDark} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: textColor }} numberOfLines={1}>
                    {translate('Trợ lý ResiFix AI')}
                  </Text>
                  <View style={styles.onlineDot} />
                </View>
                {!isMobileLayout && (
                  <Text style={{ fontSize: 11, color: mutedColor }} numberOfLines={1}>
                    {translate('Hỏi đáp vận hành và hướng dẫn kỹ thuật')}
                  </Text>
                )}
              </View>
            </View>

            {/* Header Action Buttons */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity
                onPress={onClearChat}
                style={[styles.clearBtn, { backgroundColor: isDark ? '#1E1E1E' : '#F1F5F9', borderColor }]}
                activeOpacity={0.7}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '600', color: mutedColor }}>
                  {isMobileLayout ? translate('Xóa') : translate('Xóa cuộc trò chuyện')}
                </Text>
              </TouchableOpacity>

              {/* Nút Thu Nhỏ (Collapse) */}
              <TouchableOpacity
                onPress={collapseChat}
                style={[styles.collapseBtn, { backgroundColor: isDark ? '#262626' : '#E2E8F0' }]}
                activeOpacity={0.7}
                accessibilityLabel={translate('Thu nhỏ')}
              >
                <Text style={{ fontSize: 15, fontWeight: '700', color: textColor, lineHeight: 18 }}>
                  ✕
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Danh sách tin nhắn */}
          <Animated.View style={{ flex: 1, opacity: contentOpacity }}>
            <ScrollView
              ref={aiScrollViewRef}
              style={{ flex: 1, paddingHorizontal: 14, paddingVertical: 10 }}
              contentContainerStyle={{ gap: 12, paddingBottom: 16 }}
              showsVerticalScrollIndicator={true}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
              onContentSizeChange={() => aiScrollViewRef.current?.scrollToEnd?.({ animated: true })}
            >
              {aiMessages.map((msg) => {
                const isUser = msg.sender === 'user';
                return (
                  <View
                    key={msg.id}
                    style={{
                      alignSelf: isUser ? 'flex-end' : 'flex-start',
                      maxWidth: '86%',
                      alignItems: isUser ? 'flex-end' : 'flex-start',
                    }}
                  >
                    {!isUser && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                        <FriendlyRobotAvatar size={16} isDark={isDark} />
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#2563EB' }}>
                          {translate('Trợ lý AI')}
                        </Text>
                        <Text style={{ fontSize: 10, color: mutedColor }}>
                          {new Date(msg.timestamp).toLocaleTimeString(locale === 'en' ? 'en-US' : 'vi-VN', { hour: '2-digit', minute: '2-digit' })}
                        </Text>
                      </View>
                    )}

                    <View
                      style={[
                        styles.msgBubble,
                        isUser
                          ? { backgroundColor: '#2563EB', borderBottomRightRadius: 2 }
                          : {
                              backgroundColor: isDark ? '#18181B' : '#F8FAFC',
                              borderColor,
                              borderWidth: 1,
                              borderBottomLeftRadius: 2,
                            },
                      ]}
                    >
                      {!isUser && msg.isPersonalData && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 5 }}>
                          <Text style={{ fontSize: 10, fontWeight: '700', color: '#10B981' }}>
                            {user?.role === 'BMB'
                              ? `${translate('Dữ liệu vận hành thời gian thực')}`
                              : `${translate('Dữ liệu cá nhân đã xác thực')}`}
                          </Text>
                        </View>
                      )}
                      {!isUser && msg.isDenied && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 5 }}>
                          <Text style={{ fontSize: 10, fontWeight: '700', color: '#F59E0B' }}>
                            {translate('Quyền hạn bị giới hạn')}
                          </Text>
                        </View>
                      )}
                      {!isUser && !msg.isPersonalData && !msg.isDenied && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 5 }}>
                          <Text style={{ fontSize: 10, fontWeight: '600', color: mutedColor }}>
                            {translate('Kiến thức & Hướng dẫn')}
                          </Text>
                        </View>
                      )}

                      {renderFormattedText(msg.text, isUser ? '#FFFFFF' : textColor)}
                    </View>

                    {isUser && (
                      <Text style={{ fontSize: 10, color: mutedColor, marginTop: 2, marginRight: 2 }}>
                        {new Date(msg.timestamp).toLocaleTimeString(locale === 'en' ? 'en-US' : 'vi-VN', { hour: '2-digit', minute: '2-digit' })}
                      </Text>
                    )}
                  </View>
                );
              })}

              {aiLoading && (
                <View
                  style={[
                    styles.msgBubble,
                    {
                      alignSelf: 'flex-start',
                      backgroundColor: isDark ? '#18181B' : '#F8FAFC',
                      borderColor,
                      borderWidth: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                    },
                  ]}
                >
                  <ActivityIndicator size="small" color="#2563EB" />
                  <Text style={{ fontSize: 12.5, color: mutedColor }}>
                    {translate('Đang tra cứu thông tin của bạn...')}
                  </Text>
                </View>
              )}

              {aiError && (
                <View style={[styles.errorBox, { backgroundColor: isDark ? '#2D1515' : '#FEF2F2' }]}>
                  <Text style={{ fontSize: 12, color: '#EF4444' }}>{aiError}</Text>
                </View>
              )}
            </ScrollView>

            {/* Quick Suggestions */}
            <View
              style={[
                styles.suggestionRow,
                {
                  backgroundColor: isDark ? '#0A0A0A' : '#FAFAFA',
                  borderTopColor: borderColor,
                },
              ]}
            >
              <Text style={{ fontSize: 10.5, fontWeight: '600', color: mutedColor, marginBottom: 4 }}>
                {translate('Câu hỏi gợi ý:')}
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 6, paddingRight: 8 }}
              >
                {suggestionChips.map((chip, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={[
                      styles.chipItem,
                      {
                        backgroundColor: isDark ? '#1E1E1E' : '#FFFFFF',
                        borderColor,
                      },
                    ]}
                    onPress={() => onSendMessage(chip)}
                    disabled={aiLoading}
                    activeOpacity={0.7}
                  >
                    <Text style={{ fontSize: 11.5, color: textColor }} numberOfLines={1}>
                      {chip}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Input Composer (Luôn hiển thị trên bàn phím iOS & không che chữ) */}
            <View
              style={[
                styles.inputBar,
                {
                  backgroundColor: isDark ? '#0A0A0A' : '#FAFAFA',
                  borderTopColor: borderColor,
                },
              ]}
            >
              <TextInput
                style={[
                  styles.inputField,
                  {
                    backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                    borderColor: isDark ? '#334155' : '#CBD5E1',
                    color: textColor,
                  },
                ]}
                value={aiInput}
                onChangeText={setAiInput}
                placeholder={translate('Nhập câu hỏi cho Trợ lý AI...')}
                placeholderTextColor={mutedColor}
                multiline={true}
                onFocus={() => {
                  setTimeout(() => {
                    aiScrollViewRef.current?.scrollToEnd?.({ animated: true });
                  }, 120);
                }}
                onSubmitEditing={() => onSendMessage()}
                returnKeyType="send"
                editable={!aiLoading}
              />
              <TouchableOpacity
                style={[
                  styles.sendBtn,
                  {
                    backgroundColor:
                      aiInput.trim().length >= 2 && !aiLoading
                        ? '#2563EB'
                        : isDark
                        ? '#27272A'
                        : '#E2E8F0',
                  },
                ]}
                onPress={() => onSendMessage()}
                disabled={aiInput.trim().length < 2 || aiLoading}
                activeOpacity={0.7}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '700',
                    color: aiInput.trim().length >= 2 && !aiLoading ? '#FFFFFF' : mutedColor,
                  }}
                >
                  {translate('Gửi')}
                </Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </Animated.View>

      {/* 3. Bong bóng nổi Robot thân thiện (Floating AI Robot Bubble) */}
      <Animated.View
        {...panResponder.panHandlers}
        accessibilityRole="button"
        accessibilityLabel={translate('Hỏi Trợ lý AI')}
        pointerEvents={state === 'COLLAPSED' || state === 'DRAGGING' ? 'auto' : 'none'}
        style={[
          styles.bubbleWrapper,
          {
            transform: [
              { translateX: pan.x },
              { translateY: pan.y },
            ],
          },
          Platform.OS === 'web' && ({
            pointerEvents: state === 'COLLAPSED' || state === 'DRAGGING' ? 'auto' : 'none',
            cursor: 'pointer',
            tabIndex: 0,
            role: 'button',
            'aria-label': translate('Hỏi Trợ lý AI'),
          } as any),
        ]}
      >
        <Animated.View
          style={{
            width: BUBBLE_SIZE,
            height: BUBBLE_SIZE,
            transform: [{ scale: bubbleScale }],
            opacity: bubbleOpacity,
          }}
        >
          <View
            style={[
              styles.bubbleCircle,
              {
                backgroundColor: isDark ? '#1E293B' : '#2563EB',
                borderColor: isDark ? '#3B82F6' : '#60A5FA',
              },
            ]}
          >
            {/* Robot Avatar sinh động với hiệu ứng nhịp thở nhẹ nhàng */}
            <FriendlyRobotAvatar size={34} isDark={isDark} animatedScale={robotIdleAnim} />

            {/* Chấm xanh trạng thái online */}
            <View style={styles.bubbleStatusDot} />
          </View>
        </Animated.View>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  rootContainer: {
    zIndex: 99999,
  },
  backdrop: {
    backgroundColor: '#000000',
  },
  panelContainer: {
    position: 'absolute',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 16,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  headerIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    flexShrink: 0,
  },
  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#16A34A',
  },
  clearBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  collapseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  msgBubble: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 12,
  },
  errorBox: {
    borderWidth: 1,
    borderColor: '#EF4444',
    padding: 10,
    borderRadius: 8,
  },
  suggestionRow: {
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 6,
    borderTopWidth: 1,
  },
  chipItem: {
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: 14,
    borderWidth: 1,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 12 : 8,
    borderTopWidth: 1,
    gap: 8,
  },
  inputField: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 8 : 6,
    fontSize: 14,
    minHeight: 40,
    maxHeight: 100,
  },
  sendBtn: {
    paddingHorizontal: 16,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 52,
    marginBottom: Platform.OS === 'ios' ? 0 : 1,
  },
  bubbleWrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: BUBBLE_SIZE,
    height: BUBBLE_SIZE,
  },
  bubbleCircle: {
    width: BUBBLE_SIZE,
    height: BUBBLE_SIZE,
    borderRadius: BUBBLE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 10,
  },
  bubbleStatusDot: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#22C55E',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
});

export default FloatingAiChat;
