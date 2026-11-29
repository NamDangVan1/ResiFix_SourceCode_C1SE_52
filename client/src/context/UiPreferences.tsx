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
// UNSLOP DESIGN TOKENS (TRUE BLACK & QUIET ENTERPRISE NEUTRALS)
// ============================================================================
export const DESIGN_TOKENS = {
  dark: {
    bg: '#000000',
    sidebar: '#080808',
    surface: '#111111',
    secondarySurface: '#171717',
    border: '#292929',
    textPrimary: '#F5F5F5',
    textSecondary: '#B8B8B8',
    textMuted: '#929292',
    accent: '#2563EB',
    success: '#4CC38A',
    warning: '#E5A84B',
    danger: '#E5484D',
  },
  light: {
    bg: '#FAFAFA',
    sidebar: '#F3F4F6',
    surface: '#FFFFFF',
    secondarySurface: '#F8F9FA',
    border: '#E5E7EB',
    textPrimary: '#111827',
    textSecondary: '#525252',
    textMuted: '#737373',
    accent: '#2563EB',
    success: '#16A34A',
    warning: '#D97706',
    danger: '#DC2626',
  },
} as const;

const darkBackgrounds: Record<string, string> = {
  '#FFFFFF': '#111111',
  '#F8FAFC': '#000000',
  '#FAFAF8': '#000000',
  '#FAFAFA': '#000000',
  '#F7F7F5': '#000000',
  '#F9FAFB': '#000000',
  '#F1F5F9': '#171717',
  '#F3F4F6': '#171717',
  '#F8F9FA': '#171717',
  '#E2E8F0': '#171717',
  '#E7E5E4': '#171717',
  '#E5E7EB': '#171717',
  '#CBD5E1': '#171717',
  '#EFF6FF': '#171717',
  '#DBEAFE': '#171717',
  '#E0E7FF': '#171717',
  '#E9D5FF': '#171717',
  '#EEF2FF': '#171717',
  '#BFDBFE': '#171717',
  '#ECFDF5': '#112319',
  '#D1FAE5': '#112319',
  '#DCFCE7': '#112319',
  '#CCFBF1': '#112319',
  '#FEF2F2': '#261214',
  '#FEE2E2': '#261214',
  '#FEF3C7': '#261E10',
  '#FFFBEB': '#261E10',
  '#FFEDD5': '#261E10',
  '#FAF5FF': '#171717',
  '#0F172A': '#000000',
  '#1E293B': '#111111',
};

const darkTextColors: Record<string, string> = {
  '#0F172A': '#F5F5F5',
  '#111827': '#F5F5F5',
  '#1E293B': '#F5F5F5',
  '#334155': '#B8B8B8',
  '#475569': '#B8B8B8',
  '#525252': '#B8B8B8',
  '#64748B': '#B8B8B8',
  '#94A3B8': '#929292',
  '#8A8A8A': '#929292',
  '#737373': '#929292',
  '#6B7280': '#929292',
  '#047857': '#4CC38A',
  '#059669': '#4CC38A',
  '#15803D': '#4CC38A',
  '#16A34A': '#4CC38A',
  '#10B981': '#4CC38A',
  '#1D4ED8': '#60A5FA',
  '#1D61E7': '#60A5FA',
  '#2563EB': '#60A5FA',
  '#3B82F6': '#60A5FA',
  '#4338CA': '#B8B8B8',
  '#4F46E5': '#B8B8B8',
  '#7E22CE': '#B8B8B8',
  '#B45309': '#E5A84B',
  '#C2410C': '#E5A84B',
  '#D97706': '#E5A84B',
  '#F59E0B': '#E5A84B',
  '#DC2626': '#E5484D',
  '#EA580C': '#E5A84B',
  '#EF4444': '#E5484D',
};

const darkBorders: Record<string, string> = {
  ...darkBackgrounds,
  '#E2E8F0': '#292929',
  '#E7E5E4': '#292929',
  '#E5E7EB': '#292929',
  '#CBD5E1': '#292929',
  '#D1D5DB': '#292929',
  '#94A3B8': '#292929',
  '#DBEAFE': '#292929',
  '#E0E7FF': '#292929',
  '#E9D5FF': '#292929',
  '#BFDBFE': '#292929',
  '#D1FAE5': '#1B3B2B',
  '#FDE68A': '#423218',
  '#FECACA': '#441F23',
  '#BBF7D0': '#1B3B2B',
  '#A7F3D0': '#1B3B2B',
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
        borderColor: themeMode === 'dark' ? '#60A5FA' : '#2563EB',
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

  const handlePressIn = useCallback(
    (e: any) => {
      Animated.timing(scale, {
        toValue: 0.985,
        duration: 160,
        easing: CINEMATIC_EASING,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
      props.onPressIn?.(e);
    },
    [props.onPressIn, scale]
  );

  const handlePressOut = useCallback(
    (e: any) => {
      Animated.timing(scale, {
        toValue: 1,
        duration: 160,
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
          cursor: 'pointer',
          transition:
            'transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.16s ease',
        } as any)
      : null;

  return (
    <AnimatedTouchableOpacity
      activeOpacity={props.activeOpacity ?? 0.8}
      {...props}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[
        webCursor,
        themedStyle(props.style, themeMode),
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
    backgroundColor: selected ? (isDark ? '#171717' : '#F3F4F6') : isDark ? '#111111' : '#FFFFFF',
    borderColor: selected ? (isDark ? '#F5F5F5' : '#111827') : isDark ? '#292929' : '#E5E7EB',
  });
  const optionTextStyle = (selected: boolean) => ({
    color: selected ? (isDark ? '#F5F5F5' : '#111827') : isDark ? '#929292' : '#6B7487',
    fontWeight: (selected ? '600' : '400') as '600' | '400',
  });

  return (
    <NativeView
      style={[
        preferenceStyles.card,
        compact && preferenceStyles.compactCard,
        borderless && preferenceStyles.borderlessCard,
        {
          backgroundColor: borderless ? 'transparent' : (isDark ? '#111111' : '#FFFFFF'),
          borderColor: borderless ? 'transparent' : (isDark ? '#292929' : '#E5E7EB'),
        },
      ]}
    >
      <NativeView style={preferenceStyles.row}>
        <NativeText style={[preferenceStyles.label, { color: isDark ? '#B8B8B8' : '#525252' }]}>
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
        <NativeText style={[preferenceStyles.label, { color: isDark ? '#B8B8B8' : '#525252' }]}>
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
    borderRadius: 12,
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
    fontWeight: '700',
  },
  options: {
    flexDirection: 'row',
    gap: 6,
  },
  option: {
    minHeight: 34,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  optionText: {
    fontFamily: APP_FONT_FAMILY,
    fontSize: 11.5,
    fontWeight: '600',
    textAlign: 'center',
  },
});

