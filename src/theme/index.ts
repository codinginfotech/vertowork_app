/**
 * VertoWork Mobile - Design Theme
 * Mirrors the website: navy #1B365D, orange #FF6B35, Gilroy type.
 */

export const Colors = {
  // Primary - Clean White Background
  primary: '#FFFFFF',
  primaryLight: '#F8FAFC',
  primaryMid: '#F1F5F9',
  primaryDark: '#CBD5E1',

  // Accent - Orange
  accent: '#FF6B35',
  accentLight: '#FF8C55',
  accentDark: '#E85A1A',
  accentGlow: 'rgba(255, 107, 53, 0.15)',

  // Accent - Dark Navy Blue
  accentNavy: '#1B365D',
  accentNavyLight: '#2C4A7F',
  accentNavyDark: '#0F213F',
  accentNavyGlow: 'rgba(27, 54, 93, 0.12)',

  // Text Colors
  text: '#0D1B2A',            // Navy Blue for primary text
  textSecondary: '#475569',   // Slate for subtext
  textMuted: '#94A3B8',       // Muted gray for placeholders

  // Neutral (used statically)
  white: '#FFFFFF',
  offWhite: '#F8F9FF',
  gray100: '#EDF0F7',
  gray200: '#E2E8F0',
  gray300: '#CBD5E1',
  gray400: '#94A3B8',
  gray500: '#64748B',

  // Semantic
  success: '#22C55E',
  error: '#EF4444',
  warning: '#F59E0B',
  info: '#3B82F6',

  // Transparent overlays & elements
  overlay: 'rgba(13, 27, 42, 0.4)',
  cardBg: '#FFFFFF',          // Card backgrounds
  inputBg: '#F8FAFC',         // Light slate background for inputs
  inputBorder: '#E2E8F0',     // Slate borders
  inputBorderFocused: '#FF6B35', // Orange border on focus
};

/**
 * Brand font. One family for every weight: Android resolves fontWeight through
 * res/font/gilroy.xml, iOS through the TTFs listed in Info.plist UIAppFonts.
 */
export const Fonts = {
  family: 'Gilroy',
};

export const Typography = {
  // Font sizes
  xs: 11,
  sm: 13,
  base: 15,
  md: 17,
  lg: 19,
  xl: 22,
  '2xl': 26,
  '3xl': 32,
  '4xl': 40,

  // Font weights (as string for RN)
  light: '300' as const,
  regular: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,
  extrabold: '800' as const,
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  '2xl': 32,
  '3xl': 40,
  '4xl': 48,
  '5xl': 64,
};

export const BorderRadius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  full: 9999,
};

export const Shadows = {
  sm: {
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  lg: {
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 10,
  },
  accent: {
    shadowColor: Colors.accent,
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
};

export default {Colors, Fonts, Typography, Spacing, BorderRadius, Shadows};
