/**
 * Dusmint Design System - Official Color Palette
 * Replicated exactly from docs/homepage.md Section 3
 */
export const Colors = {
  // Dusmint Brand Tokens (Section 3)
  green900: '#0A3622', // Hero gradient start, dark brand areas
  green700: '#11663A', // Primary buttons, prices, active nav, links
  green600: '#1A8A4F', // Icons and large decorative shapes only
  mint100: '#E8F5EC',  // Chips, selected states, slot strip background, Veg tint
  mint50: '#F4FBF6',   // Soft section backgrounds, promise strip
  yellow500: '#FFC82E',// Offer badges, highlights, search focus accent
  yellow100: '#FFF3C4',// Offer strips, Milk tint
  yellow800: '#7A5A00',// Text on yellow100
  cream: '#FFFCF2',    // Screen background
  white: '#FFFFFF',    // Cards, search bar
  ink900: '#14211B',   // Main text
  gray600: '#56655D',  // Secondary text
  gray500: '#6B7A72',  // Placeholder text
  gray300: '#D3DBD6',  // Dividers and borders
  error: '#C62828',    // Errors, out of stock
  errorBg: '#FDECEA',  // Meat category tint, error banners

  // Category Tints
  tintVeg: '#E8F5EC',
  tintMeat: '#FDECEA',
  tintMilk: '#FFF3C4',

  // Semantic & Backwards Compatibility Aliases
  primary: '#11663A',
  primaryDark: '#0A3622',
  primaryLight: '#1A8A4F',
  orange: '#11663A',
  orangeLight: '#1A8A4F',
  accentMint: '#E8F5EC',

  // Text Colors
  primaryText: '#14211B',
  secondaryText: '#56655D',
  textPrimary: '#14211B',
  textSecondary: '#56655D',
  secondary: '#56655D',
  textWhite: '#FFFFFF',

  // Surfaces & Inputs
  background: '#FFFCF2',
  cardBackground: '#FFFFFF',
  textfield: '#F4FBF6',
  placeholder: '#6B7A72',
  surfaceLightGrey: '#F4FBF6',
  surfaceCream: '#FFFCF2',
  divider: '#D3DBD6',
  border: '#D3DBD6',

  // Social
  facebook: '#367FC0',
  google: '#DD4B39',

  // Status
  success: '#11663A',
  warning: '#FFC82E',
  info: '#3B82F6',

  // Badge Specifics
  trustBadgeBg: '#E8F5EC',
  trustBadgeText: '#11663A',
  slotBadgeMorningBg: '#E8F5EC',
  slotBadgeMorningText: '#0A3622',
  slotBadgeEveningBg: '#FFF3C4',
  slotBadgeEveningText: '#7A5A00',

  // Auth Redesign Tokens
  sheetBg: '#FFFFFF',
  titleInk: '#0F1226',
  subtitle: '#4B5B73',
  captionInk: '#4B5B73',
  inputBorder: '#CBD5E1',
  inputBorderFocus: '#22C55E',
  inputBorderError: '#D32F2F',
  dividerLight: '#E2E8F0',
  hint: '#94A3B8',
  primaryGreen: '#22C55E',
  primaryGreenDisabled: 'rgba(34, 197, 94, 0.45)',
  onPrimary: '#FFFFFF',
  fallbackBg: '#F6EFDD',
} as const;

/**
 * Palette tokens for the looping splash-video Login experience.
 */
export const AuthSplashTheme = {
  darkGreen: '#0B4D2E',
  brandGreen: '#22A858',
  headlineGreen: '#2EDB6A',
  teal: '#0F6B5C',
  primaryButton: '#0E8A72',
  disabledButton: '#A8DFC2',
  textInk: '#10302B',
  secondaryText: '#5B6F6B',
  labelInk: '#3B514C',
  fieldBorder: '#CFE0DA',
  phoneDivider: '#DCE8E4',
  accentYellow: '#F5A800',
  error: '#C62828',
  logoPillBg: '#F2F2EF',
  skipBg: 'rgba(255, 255, 255, 0.90)',
  posterMintStart: '#0D1F17',
  posterMintEnd: '#091510',
  cardShadowColor: '#000000',
  badgeWhite88: 'rgba(255, 255, 255, 0.88)',
  skipWhite92: 'rgba(255, 255, 255, 0.90)',
} as const;

export type ColorType = typeof Colors;
