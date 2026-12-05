import type { ImageSourcePropType } from 'react-native';

/**
 * Single source of truth for the Splash/Login looping background media.
 *
 * Strategy: Bundle the clean portrait website video directly in app assets via `require(...)`
 * rather than streaming over the network at startup so cold launches work offline immediately.
 */

// Bundled 1080x1920 H.264 High portrait video (upscaled via Lanczos+CAS from the 720x1280 website file); swap in a native 1080x1920 camera master if available.
export const SPLASH_VIDEO_SOURCE: number | string | null = require('../../assets/video/mobile-video.mp4');

// Optional 720p fallback used automatically if primary 1080p decoding fails on low-end devices.
export const SPLASH_VIDEO_FALLBACK_SOURCE: number | string | null = null;

// First frame extracted from mobile-video.mp4 (assets/images/splash_poster.jpg) shown before first video frame renders.
export const SPLASH_POSTER_SOURCE: ImageSourcePropType | null = require('../../assets/images/splash_poster.jpg');

// TODO: Swap `dusmint_wordmark.png` here if official brand logo imagery changes.
export const SPLASH_WORDMARK_LOGO: ImageSourcePropType = require('../../assets/images/dusmint_wordmark.png');

export const LEGAL_LINKS = {
  termsOfService: 'https://dusmint.com/terms',
  privacyPolicy: 'https://dusmint.com/privacy',
} as const;
