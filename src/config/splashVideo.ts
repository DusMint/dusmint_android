import type { ImageSourcePropType } from 'react-native';

/**
 * Single source of truth for the Splash/Login looping background media.
 *
 * Strategy: Bundle the compact (3.39 MB) MP4 directly in app assets via `require(...)`
 * rather than downloading on startup so cold launches work offline with zero delay
 * and no network stall on the auth screen.
 *
 * Swap `SPLASH_VIDEO_SOURCE` below (e.g. `splash_loop_1080.mp4` or `splash_loop_720.mp4`)
 * and `SPLASH_POSTER_SOURCE` without touching any screen or player component.
 */

// TODO: Swap `splash_loop_1080.mp4` (3.39 MB) or `splash_loop_720.mp4` (1.94 MB) here whenever updated.
export const SPLASH_VIDEO_SOURCE: number | string | null = require('../../assets/video/splash_loop_1080.mp4');

// TODO: Swap `splash_poster.jpg` (frame 0 still poster) here whenever updated.
export const SPLASH_POSTER_SOURCE: ImageSourcePropType | null = require('../../assets/video/splash_poster.jpg');

// TODO: Swap `dusmint_wordmark.png` here if official brand logo imagery changes.
export const SPLASH_WORDMARK_LOGO: ImageSourcePropType = require('../../assets/images/dusmint_wordmark.png');

export const LEGAL_LINKS = {
  // Matches dusmint_web/components/Footer.tsx legal routes
  termsOfService: 'https://dusmint.com/terms',
  privacyPolicy: 'https://dusmint.com/privacy',
} as const;
