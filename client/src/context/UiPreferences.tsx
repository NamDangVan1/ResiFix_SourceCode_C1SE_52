import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ComponentProps, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Font from 'expo-font';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  SafeAreaProvider,
  SafeAreaView as NativeSafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import {
  ActivityIndicator as NativeActivityIndicator,
  Animated,
  Easing,
  Platform,
  ScrollView as NativeScrollView,
  StatusBar as NativeStatusBar,
  StyleSheet,
  Text as NativeText,
  TextInput as NativeTextInput,
  TouchableOpacity as NativeTouchableOpacity,
  View as NativeView,
} from 'react-native';
import { AppLocale, translateUiText } from '../i18n/translations';

export type ThemeMode = 'light' | 'dark';

interface UiPreferencesValue {
  themeMode: ThemeMode;
  locale: AppLocale;
  fontsLoaded: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  setLocale: (locale: AppLocale) => void;
  t: (value: string) => string;
}

const THEME_STORAGE_KEY = 'resifix.ui.theme';
const LOCALE_STORAGE_KEY = 'resifix.ui.locale';

const UiPreferencesContext = createContext<UiPreferencesValue | null>(null);

export function UiPreferencesProvider({ children }: { children: ReactNode }) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>('light');
  const [locale, setLocaleState] = useState<AppLocale>('vi');
  const [fontsLoaded, setFontsLoaded] = useState(() => {
    if (Platform.OS === 'web') return true;
    try {
      return Font.isLoaded('Inter_400Regular');
    } catch {
      return false;
    }
  });
  const themeWasChanged = useRef(false);
  const localeWasChanged = useRef(false);

  useEffect(() => {
    let mounted = true;
    Font.loadAsync({
      Inter_400Regular,
      Inter_500Medium,
      Inter_600SemiBold,
      Inter_700Bold,
      Inter: Inter_400Regular,
      'Inter-Regular': Inter_400Regular,
      'Inter-Medium': Inter_500Medium,
      'Inter-SemiBold': Inter_600SemiBold,
      'Inter-Bold': Inter_700Bold,
    })
      .then(() => {
        if (mounted) setFontsLoaded(true);
      })
      .catch((err) => {
        console.warn('Inter font load warning:', err);
      });
    return () => {
      mounted = false;
    };
  }, []);
  useEffect(() => {
    let mounted = true;
    AsyncStorage.multiGet([THEME_STORAGE_KEY, LOCALE_STORAGE_KEY])
      .then((entries) => {
        if (!mounted) return;
        const storedTheme = entries[0]?.[1];
        const storedLocale = entries[1]?.[1];
        if (!themeWasChanged.current && (storedTheme === 'light' || storedTheme === 'dark')) {
          setThemeModeState(storedTheme);
        }
        if (!localeWasChanged.current && (storedLocale === 'vi' || storedLocale === 'en')) {
          setLocaleState(storedLocale);
        }
      })
      .catch(() => undefined);

    return () => {
      mounted = false;
    };
  }, []);

  const setThemeMode = useCallback((nextMode: ThemeMode) => {
    themeWasChanged.current = true;
    setThemeModeState(nextMode);
    void AsyncStorage.setItem(THEME_STORAGE_KEY, nextMode).catch(() => undefined);
  }, []);

  const setLocale = useCallback((nextLocale: AppLocale) => {
    localeWasChanged.current = true;
    setLocaleState(nextLocale);
    void AsyncStorage.setItem(LOCALE_STORAGE_KEY, nextLocale).catch(() => undefined);
  }, []);

  const t = useCallback((value: string) => translateUiText(value, locale), [locale]);

  const value = useMemo(
    () => ({ themeMode, locale, fontsLoaded, setThemeMode, setLocale, t }),
    [themeMode, locale, fontsLoaded, setThemeMode, setLocale, t]
  );

  return (
    <SafeAreaProvider>
      <UiPreferencesContext.Provider value={value}>{children}</UiPreferencesContext.Provider>
    </SafeAreaProvider>
  );
}

export { SafeAreaProvider, useSafeAreaInsets };

export function useUiPreferences(): UiPreferencesValue {
  const value = useContext(UiPreferencesContext);
  if (!value) throw new Error('useUiPreferences must be used within UiPreferencesProvider');
  return value;
}

// ============================================================================
// RESIFIX EDITORIAL DESIGN SYSTEM TOKENS (ALIGNED WITH DESIGN.MD)
// ============================================================================
export const RADIUS = {
  xs: 2,
  sm: 6,
  md: 10,
  lg: 12,
  full: 9999,
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const DESIGN_TOKENS = {
  dark: {
    bg: '#0E1117',
    sidebar: '#131720',
    surface: '#161B24',
    secondarySurface: '#1D2330',
    surfaceStrong: '#252C3A',
    border: '#2C3340',
    borderStrong: '#475166',
    textPrimary: '#F5F7FA',
    textBody: '#D5DAE2',
    textSecondary: '#A3ACBC',
    textMuted: '#8892A4',
    primary: '#1D64D4',
    primaryActive: '#1550B0',
    link: '#60A5FA',
    focusBorder: '#60A5FA',
    accent: '#1D64D4',
    signatureCoral: '#FB923C',
    signatureForest: '#4CC38A',
    signatureCream: '#1E2430',
    signatureMint: '#132920',
    success: '#4CC38A',
    warning: '#E5A84B',
    danger: '#F87171',
  },
  light: {
    bg: '#FFFFFF',
    sidebar: '#F8FAFC',
    surface: '#FFFFFF',
    secondarySurface: '#F8FAFC',
    surfaceStrong: '#E0E2E6',
    border: '#DDDDDD',
    borderStrong: '#9297A0',
    textPrimary: '#181D26',
    textBody: '#333840',
    textSecondary: '#41454D',
    textMuted: '#64748B',
    primary: '#181D26',
    primaryActive: '#0D1218',
    link: '#1B61C9',
    focusBorder: '#458FFF',
    accent: '#181D26',
    signatureCoral: '#AA2D00',
    signatureForest: '#0A2E0E',
    signatureCream: '#F5E9D4',
    signatureMint: '#A8D8C4',
    success: '#006400',
    warning: '#B45309',
    danger: '#B91C1C',
  },
} as const;

const darkBackgrounds: Record<string, string> = {
  '#FFFFFF': '#161B24',
  '#F8FAFC': '#0E1117',
  '#FAFAF8': '#0E1117',
  '#FAFAFA': '#0E1117',
  '#F7F7F5': '#0E1117',
  '#F9FAFB': '#0E1117',
  '#F1F5F9': '#1D2330',
  '#F3F4F6': '#1D2330',
  '#F8F9FA': '#1D2330',
  '#E0E2E6': '#252C3A',
  '#E2E8F0': '#1D2330',
  '#E7E5E4': '#1D2330',
  '#E5E7EB': '#1D2330',
  '#CBD5E1': '#252C3A',
  '#DDDDDD': '#252C3A',
  '#181D26': '#1D64D4',
  '#0D1218': '#1550B0',
  '#EFF6FF': '#172236',
  '#DBEAFE': '#172236',
  '#E0E7FF': '#1B2238',
  '#E9D5FF': '#221E33',
  '#EEF2FF': '#1B2238',
  '#BFDBFE': '#1D2E4C',
  '#FAF5EB': '#1E2430',
  '#F5E9D4': '#242A36',
  '#E6F4EC': '#132920',
  '#A8D8C4': '#183529',
  '#ECFDF5': '#132920',
  '#D1FAE5': '#132920',
  '#DCFCE7': '#132920',
  '#CCFBF1': '#132920',
  '#FEF2F2': '#2B1518',
  '#FEE2E2': '#2B1518',
  '#FEF3C7': '#2A2012',
  '#FFFBEB': '#2A2012',
  '#FFEDD5': '#2A2012',
  '#FAF5FF': '#1E2430',
  '#0F172A': '#0E1117',
  '#1E293B': '#161B24',
};

const darkTextColors: Record<string, string> = {
  '#181D26': '#F5F7FA',
  '#0D1218': '#F5F7FA',
  '#333840': '#D5DAE2',
  '#41454D': '#A3ACBC',
  '#0F172A': '#F5F7FA',
  '#111827': '#F5F7FA',
  '#1E293B': '#F5F7FA',
  '#334155': '#D5DAE2',
  '#475569': '#A3ACBC',
  '#525252': '#A3ACBC',
  '#64748B': '#9CA6B8',
  '#94A3B8': '#8892A4',
  '#9297A0': '#8892A4',
  '#8A8A8A': '#8892A4',
  '#737373': '#8892A4',
  '#6B7280': '#8892A4',
  '#0A2E0E': '#4CC38A',
  '#006400': '#4CC38A',
  '#047857': '#4CC38A',
  '#059669': '#4CC38A',
  '#15803D': '#4CC38A',
  '#16A34A': '#4CC38A',
  '#10B981': '#4CC38A',
  '#1B61C9': '#60A5FA',
  '#1A3866': '#93C5FD',
  '#254FAD': '#60A5FA',
  '#1D4ED8': '#60A5FA',
  '#1D61E7': '#60A5FA',
  '#2563EB': '#60A5FA',
  '#3B82F6': '#60A5FA',
  '#0284C7': '#60A5FA',
  '#4338CA': '#A5B4FC',
  '#4F46E5': '#A5B4FC',
  '#7C3AED': '#C4B5FD',
  '#7E22CE': '#C4B5FD',
  '#AA2D00': '#FB923C',
  '#B45309': '#E5A84B',
  '#C2410C': '#FB923C',
  '#D97706': '#E5A84B',
  '#F59E0B': '#E5A84B',
  '#B91C1C': '#F87171',
  '#DC2626': '#F87171',
  '#EA580C': '#FB923C',
  '#EF4444': '#F87171',
};

const darkBorders: Record<string, string> = {
  ...darkBackgrounds,
  '#DDDDDD': '#2C3340',
  '#9297A0': '#475166',
  '#E0E2E6': '#2C3340',
  '#E2D5BE': '#343D4F',
  '#E2E8F0': '#2C3340',
  '#E7E5E4': '#2C3340',
  '#E5E7EB': '#2C3340',
  '#CBD5E1': '#333C4D',
  '#D1D5DB': '#333C4D',
  '#94A3B8': '#475166',
  '#181D26': '#458FFF',
  '#458FFF': '#60A5FA',
  '#DBEAFE': '#2C3B54',
  '#E0E7FF': '#2C3B54',
  '#E9D5FF': '#362D4D',
  '#BFDBFE': '#2C3B54',
  '#A8D8C4': '#245240',
  '#D1FAE5': '#1E4232',
  '#FDE68A': '#4D3A1A',
  '#FECACA': '#52252A',
  '#FCA5A5': '#5C292F',
  '#BBF7D0': '#1E4232',
  '#A7F3D0': '#1E4232',
};

function darkColor(value: unknown, property: string): unknown {
  if (typeof value !== 'string') return value;
  const color = value.toUpperCase();
  if (property === 'backgroundColor' && darkBackgrounds[color]) return darkBackgrounds[color];
  if (property.toLowerCase().includes('border') && property.toLowerCase().includes('color')) {
    if (darkBorders[color]) return darkBorders[color];
  }
  if (property === 'color' && darkTextColors[color]) return darkTextColors[color];
  if (property === 'shadowColor') return '#000000';

  const match = color.match(/^#([0-9A-F]{3}|[0-9A-F]{6})$/);
  if (!match) return value;

  const hex = match[1].length === 3 ? [...match[1]].map((part) => part + part).join('') : match[1];
  const channels = [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16));
  const [red, green, blue] = channels;
  const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;

  if (property === 'color' && luminance < 0.48) {
    return '#F5F5F5';
  }
  if (
    property === 'backgroundColor' &&
    luminance > 0.64 &&
    Math.max(...channels) - Math.min(...channels) < 18
  ) {
    return '#111111';
  }
  if (property.toLowerCase().includes('border') && property.toLowerCase().includes('color')) {
    if (luminance > 0.64) return '#292929';
  }

  return value;
}

export function themedStyle<T>(style: T, themeMode: ThemeMode): T {
  if (themeMode === 'light' || style == null) return style;

  const flattened = StyleSheet.flatten(style as never) as Record<string, unknown> | undefined;
  if (!flattened) return style;

  const next = { ...flattened };
  for (const [property, value] of Object.entries(next)) {
    next[property] = darkColor(value, property);
  }
  return next as T;
}

/**
 * RESIFIX TYPOGRAPHY DESIGN SYSTEM
 * Kiểu chữ Sans-serif hiện đại, tối giản, sắc nét (Inter & System Sans-serif).
 * Hỗ trợ hiển thị chính xác 100% dấu Tiếng Việt trên Web, Android và iOS.
 */
export const Typography = {
  family: {
    base: Platform.select({
      web: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
      ios: 'Inter_400Regular',
      android: 'Inter_400Regular',
      default: 'sans-serif',
    }),
    regular: Platform.select({
      web: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
      ios: 'Inter_400Regular',
      android: 'Inter_400Regular',
      default: 'sans-serif',
    }),
    medium: Platform.select({
      web: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
      ios: 'Inter_500Medium',
      android: 'Inter_500Medium',
      default: 'sans-serif',
    }),
    semiBold: Platform.select({
      web: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
      ios: 'Inter_600SemiBold',
      android: 'Inter_600SemiBold',
      default: 'sans-serif',
    }),
    bold: Platform.select({
      web: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
      ios: 'Inter_700Bold',
      android: 'Inter_700Bold',
      default: 'sans-serif',
    }),
  },
  weights: {
    regular: '400' as const,
    medium: '500' as const,
    semiBold: '600' as const,
    bold: '700' as const,
  },
  regular: {
    fontFamily: Platform.select({
      web: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
      ios: 'Inter_400Regular',
      android: 'Inter_400Regular',
      default: 'sans-serif',
    }),
    fontWeight: '400' as const,
  },
  medium: {
    fontFamily: Platform.select({
      web: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
      ios: 'Inter_500Medium',
      android: 'Inter_500Medium',
      default: 'sans-serif',
    }),
    fontWeight: '500' as const,
  },
  semiBold: {
    fontFamily: Platform.select({
      web: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
      ios: 'Inter_600SemiBold',
      android: 'Inter_600SemiBold',
      default: 'sans-serif',
    }),
    fontWeight: '600' as const,
  },
  bold: {
    fontFamily: Platform.select({
      web: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
      ios: 'Inter_700Bold',
      android: 'Inter_700Bold',
      default: 'sans-serif',
    }),
    fontWeight: '700' as const,
  },
};

export const APP_FONT_FAMILY = Typography.family.base;

// Chèn CSS font Inter toàn cục cho nền tảng Web
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  try {
    const styleId = 'resifix-global-inter-font';
    const oldTimes = document.getElementById('resifix-global-times-font');
    if (oldTimes) oldTimes.remove();

    if (!document.getElementById(styleId)) {
      const linkEl = document.createElement('link');
      linkEl.rel = 'stylesheet';
      linkEl.href =
        'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&subset=vietnamese&display=swap';
      document.head.appendChild(linkEl);

      const styleEl = document.createElement('style');
      styleEl.id = styleId;
      styleEl.textContent = `
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&subset=vietnamese&display=swap');

        html, body, #root, div, span, p, h1, h2, h3, h4, h5, h6, input, button, textarea, select {
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif !important;
          -webkit-font-smoothing: antialiased;
          -moz-osx-font-smoothing: grayscale;
          text-rendering: optimizeLegibility;
        }
      `;
      document.head.appendChild(styleEl);
    }
  } catch {}
}

export function UiText(props: ComponentProps<typeof NativeText>) {
  const { themeMode } = useUiPreferences();
  const userStyle = themedStyle(props.style, themeMode);
  const flattened = StyleSheet.flatten(userStyle as never) as Record<string, any> | undefined;

  const isMonospace =
    flattened?.fontFamily &&
    (flattened.fontFamily.includes('monospace') ||
      flattened.fontFamily.includes('Courier') ||
      flattened.fontFamily.includes('Consolas'));

  let fontToken: { fontFamily: any; fontWeight?: any } = Typography.regular;
  if (!isMonospace) {
    const weight = String(flattened?.fontWeight || '400');
    if (['700', '800', '900', 'bold'].includes(weight)) {
      fontToken = Typography.bold;
    } else if (['600'].includes(weight)) {
      fontToken = Typography.semiBold;
    } else if (['500'].includes(weight)) {
      fontToken = Typography.medium;
    } else {
      fontToken = Typography.regular;
    }
  }

  return (
    <NativeText
      {...props}
      style={[
        isMonospace ? null : fontToken,
        themeMode === 'dark' ? [{ color: '#F1F5F9' }, userStyle] : userStyle,
      ]}
    />
  );
}

export function UiView(props: ComponentProps<typeof NativeView>) {
  const { themeMode } = useUiPreferences();
  return <NativeView {...props} style={themedStyle(props.style, themeMode)} />;
}

const AnimatedTouchableOpacity = Animated.createAnimatedComponent(NativeTouchableOpacity);
const CINEMATIC_EASING = Easing.bezier(0.22, 1, 0.36, 1);

export function UiTextInput(props: ComponentProps<typeof NativeTextInput>) {
  const { themeMode } = useUiPreferences();
  const [isFocused, setIsFocused] = useState(false);
  const webInputReset =
    Platform.OS === 'web'
      ? ({
          outlineWidth: 0,
          transition:
            'border-color 0.2s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease',
        } as any)
      : null;

  const handleFocus = useCallback(
    (e: any) => {
      setIsFocused(true);
      props.onFocus?.(e);
    },
    [props.onFocus]
  );

  const handleBlur = useCallback(
    (e: any) => {
      setIsFocused(false);
      props.onBlur?.(e);
    },
    [props.onBlur]
  );

  const focusStyle = isFocused
    ? {
        borderColor: themeMode === 'dark' ? '#60A5FA' : '#458FFF',
        ...(Platform.OS === 'web'
          ? ({
              boxShadow:
                themeMode === 'dark'
                  ? '0 0 0 2px rgba(96, 165, 250, 0.25)'
                  : '0 0 0 2px rgba(69, 143, 255, 0.22)',
            } as any)
          : null),
      }
    : null;

  const userStyle = themedStyle(props.style, themeMode);
  const flattened = StyleSheet.flatten(userStyle as never) as Record<string, any> | undefined;
  const isMonospace =
    flattened?.fontFamily &&
    (flattened.fontFamily.includes('monospace') ||
      flattened.fontFamily.includes('Courier') ||
      flattened.fontFamily.includes('Consolas'));

  return (
    <NativeTextInput
      {...props}
      onFocus={handleFocus}
      onBlur={handleBlur}
      style={[
        isMonospace ? null : Typography.regular,
        webInputReset,
        themeMode === 'dark'
          ? [{ color: '#F1F5F9' }, userStyle]
          : userStyle,
        focusStyle,
      ]}
      placeholderTextColor={
        themeMode === 'dark'
          ? (darkColor(props.placeholderTextColor, 'color') as string | undefined)
          : props.placeholderTextColor
      }
    />
  );
}

export function UiTouchableOpacity(props: ComponentProps<typeof NativeTouchableOpacity>) {
  const { themeMode } = useUiPreferences();
  const scale = useRef(new Animated.Value(1)).current;

  const [isPressed, setIsPressed] = useState(false);

  const handlePressIn = useCallback(
    (e: any) => {
      setIsPressed(true);
      Animated.timing(scale, {
        toValue: 0.988,
        duration: 140,
        easing: CINEMATIC_EASING,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
      props.onPressIn?.(e);
    },
    [props.onPressIn, scale]
  );

  const handlePressOut = useCallback(
    (e: any) => {
      setIsPressed(false);
      Animated.timing(scale, {
        toValue: 1,
        duration: 140,
        easing: CINEMATIC_EASING,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
      props.onPressOut?.(e);
    },
    [props.onPressOut, scale]
  );

  const webCursor =
    Platform.OS === 'web'
      ? ({
          cursor: props.disabled ? 'not-allowed' : 'pointer',
          transition:
            'transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease, background-color 0.14s ease',
        } as any)
      : null;

  const resolvedStyle = themedStyle(props.style, themeMode);
  const flatResolved = StyleSheet.flatten(resolvedStyle as never) as Record<string, any> | undefined;
  const pressedBgOverride =
    isPressed && !props.disabled && typeof flatResolved?.backgroundColor === 'string'
      ? flatResolved.backgroundColor.toUpperCase() === '#181D26'
        ? { backgroundColor: '#0D1218' }
        : flatResolved.backgroundColor.toUpperCase() === '#1D64D4'
          ? { backgroundColor: '#1550B0' }
          : null
      : null;

  return (
    <AnimatedTouchableOpacity
      activeOpacity={props.activeOpacity ?? 0.85}
      {...props}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[
        webCursor,
        resolvedStyle,
        pressedBgOverride,
        { transform: [{ scale }] },
      ]}
    />
  );
}

export function UiScrollView(props: ComponentProps<typeof NativeScrollView>) {
  const { themeMode } = useUiPreferences();
  return (
    <NativeScrollView
      {...props}
      style={themedStyle(props.style, themeMode)}
      contentContainerStyle={themedStyle(props.contentContainerStyle, themeMode)}
    />
  );
}

export function UiSafeAreaView(props: ComponentProps<typeof NativeSafeAreaView>) {
  const { themeMode } = useUiPreferences();
  return <NativeSafeAreaView {...props} style={themedStyle(props.style, themeMode)} />;
}

export function UiActivityIndicator(props: ComponentProps<typeof NativeActivityIndicator>) {
  const { themeMode } = useUiPreferences();
  return (
    <NativeActivityIndicator
      {...props}
      color={
        themeMode === 'dark'
          ? (darkColor(props.color, 'color') as string | undefined)
          : props.color
      }
    />
  );
}

export function UiStatusBar(props: ComponentProps<typeof NativeStatusBar>) {
  const { themeMode } = useUiPreferences();
  const barStyle =
    themeMode === 'dark' && props.barStyle === 'dark-content'
      ? 'light-content'
      : themeMode === 'dark' && props.barStyle === 'light-content'
        ? 'dark-content'
        : props.barStyle;
  return <NativeStatusBar {...props} barStyle={barStyle} />;
}

export function PreferenceControls({
  compact = false,
  borderless = false,
}: {
  compact?: boolean;
  borderless?: boolean;
}) {
  const { themeMode, locale, setThemeMode, setLocale, t } = useUiPreferences();
  const isDark = themeMode === 'dark';

  const optionStyle = (selected: boolean) => ({
    backgroundColor: selected ? (isDark ? '#1D2330' : '#F8FAFC') : isDark ? '#161B24' : '#FFFFFF',
    borderColor: selected ? (isDark ? '#60A5FA' : '#181D26') : isDark ? '#2C3340' : '#DDDDDD',
  });
  const optionTextStyle = (selected: boolean) => ({
    color: selected ? (isDark ? '#F5F7FA' : '#181D26') : isDark ? '#A3ACBC' : '#41454D',
    fontWeight: (selected ? '600' : '400') as '600' | '400',
  });

  return (
    <NativeView
      style={[
        preferenceStyles.card,
        compact && preferenceStyles.compactCard,
        borderless && preferenceStyles.borderlessCard,
        {
          backgroundColor: borderless ? 'transparent' : (isDark ? '#161B24' : '#FFFFFF'),
          borderColor: borderless ? 'transparent' : (isDark ? '#2C3340' : '#DDDDDD'),
        },
      ]}
    >
      <NativeView style={preferenceStyles.row}>
        <NativeText style={[preferenceStyles.label, { color: isDark ? '#A3ACBC' : '#41454D' }]}>
          {t('Giao diện')}
        </NativeText>
        <NativeView style={preferenceStyles.options}>
          {(['light', 'dark'] as const).map((mode) => {
            const selected = themeMode === mode;
            return (
              <NativeTouchableOpacity
                key={mode}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setThemeMode(mode)}
                style={[preferenceStyles.option, optionStyle(selected)]}
              >
                <NativeText style={[preferenceStyles.optionText, optionTextStyle(selected)]}>
                  {mode === 'light' ? t('Sáng') : t('Tối')}
                </NativeText>
              </NativeTouchableOpacity>
            );
          })}
        </NativeView>
      </NativeView>

      <NativeView style={preferenceStyles.row}>
        <NativeText style={[preferenceStyles.label, { color: isDark ? '#A3ACBC' : '#41454D' }]}>
          {t('Ngôn ngữ')}
        </NativeText>
        <NativeView style={preferenceStyles.options}>
          {(['vi', 'en'] as const).map((nextLocale) => {
            const selected = locale === nextLocale;
            return (
              <NativeTouchableOpacity
                key={nextLocale}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setLocale(nextLocale)}
                style={[preferenceStyles.option, optionStyle(selected)]}
              >
                <NativeText style={[preferenceStyles.optionText, optionTextStyle(selected)]}>
                  {nextLocale === 'vi' ? t('Tiếng Việt') : t('English')}
                </NativeText>
              </NativeTouchableOpacity>
            );
          })}
        </NativeView>
      </NativeView>
    </NativeView>
  );
}

const preferenceStyles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginTop: 14,
    gap: 12,
  },
  compactCard: {
    marginTop: 12,
    padding: 10,
    gap: 10,
  },
  borderlessCard: {
    borderWidth: 0,
    padding: 0,
    marginTop: 6,
  },
  row: {
    gap: 6,
  },
  label: {
    fontFamily: APP_FONT_FAMILY,
    fontSize: 12,
    fontWeight: '600',
  },
  options: {
    flexDirection: 'row',
    gap: 6,
  },
  option: {
    minHeight: 36,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  optionText: {
    fontFamily: APP_FONT_FAMILY,
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
});

