import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  useWindowDimensions,
  Vibration,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import i18next, { initI18n } from '../i18n';
import { CategoryComingSoonColors } from '../ui/theme/instamartTheme';
import { AppFontFamily } from '../ui/theme/appTypography';
import { MedicalComingSoonIllustration } from './MedicalComingSoonIllustration';
import {
  hasRequestedServiceArea,
  submitServiceAreaRequest,
} from '../services/areaRequestService';

const MEDICAL_POSTER = require('../../assets/img/medicall.png');

export interface AreaLocationContext {
  userId?: string | null;
  latitude: number;
  longitude: number;
  address: string;
  pincode: string;
  areaName: string;
}

export interface CategoryComingSoonProps {
  /** Category key sent with area request (e.g. 'medical'). */
  category: string;
  /** 3-line display headline strings (falls back to localized coming_soon keys). */
  headlineLine1?: string;
  headlineLine2?: string;
  headlineLine3?: string;
  headlineFullLabel?: string;
  /** Centered explanatory subline below illustration. */
  subline?: string;
  /** Primary action CTA copy and sent-state copy. */
  requestButtonLabel?: string;
  requestSentLabel?: string;
  requestErrorLabel?: string;
  /** Secondary bottom links copy. */
  shopInsteadLabel?: string;
  needHelpLabel?: string;
  /** Optional custom vector illustration for reuse across categories. */
  illustration?: React.ReactNode;
  /** Real customer location + user context for duplicate-safe request submission. */
  locationData: AreaLocationContext;
  /** Space reserved below so CTA + links remain cleanly above floating bottom navigation. */
  bottomChromeHeight?: number;
  /** Space already occupied above this view (header + category tabs). */
  topChromeHeight?: number;
  /** Callback for "Shop groceries instead" link. */
  onShopInstead: () => void;
  /** Callback for "Need help?" link. */
  onNeedHelp: () => void;
}

/**
 * Reusable calm "Coming soon to your neighbourhood" empty state for unserviceable categories.
 */
export const CategoryComingSoon: React.FC<CategoryComingSoonProps> = ({
  category,
  headlineLine1,
  headlineLine2,
  headlineLine3,
  headlineFullLabel,
  subline,
  requestButtonLabel,
  requestSentLabel,
  requestErrorLabel,
  shopInsteadLabel,
  needHelpLabel,
  illustration,
  locationData,
  bottomChromeHeight = 86,
  topChromeHeight = 210,
  onShopInstead,
  onNeedHelp,
}) => {
  initI18n();

  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  const [isCheckingExisting, setIsCheckingExisting] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasSent, setHasSent] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const line1 = headlineLine1 ?? i18next.t('coming_soon.headline_line1');
  const line2 = headlineLine2 ?? i18next.t('coming_soon.headline_line2');
  const line3 = headlineLine3 ?? i18next.t('coming_soon.headline_line3');
  const a11yHeadline = headlineFullLabel ?? i18next.t('coming_soon.headline_full');
  const bodySubline = subline ?? i18next.t('coming_soon.medical_subline');
  const defaultCta = requestButtonLabel ?? i18next.t('coming_soon.request_cta');
  const sentCta = requestSentLabel ?? i18next.t('coming_soon.request_sent');
  const errorMsg = requestErrorLabel ?? i18next.t('coming_soon.request_error');
  const shopInsteadText = shopInsteadLabel ?? i18next.t('coming_soon.shop_groceries_instead');
  const needHelpText = needHelpLabel ?? i18next.t('coming_soon.need_help');

  // Check if customer already requested this category for this pincode/area
  useEffect(() => {
    let active = true;
    setIsCheckingExisting(true);
    hasRequestedServiceArea({
      userId: locationData.userId,
      category,
      pincode: locationData.pincode,
      areaName: locationData.areaName,
    })
      .then((alreadySent) => {
        if (active) {
          setHasSent(alreadySent);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsCheckingExisting(false);
      });
    return () => {
      active = false;
    };
  }, [category, locationData.userId, locationData.pincode, locationData.areaName]);

  const useMedicalPoster =
    !illustration &&
    !headlineLine1 &&
    !headlineLine2 &&
    !headlineLine3 &&
    category.toLowerCase() === 'medical';

  // Responsive typography & artwork size so the hero visual + subline + CTA + links
  // fit comfortably on standard phone viewports without awkward whitespace or scrolling.
  const {
    headlineFontSize,
    headlineLineHeight,
    svgWidth,
    svgHeight,
    posterWidth,
    posterHeight,
    availableMinHeight,
  } = useMemo(() => {
    const sidePad = 36;
    const computedHeadline = Math.min(
      36,
      Math.max(24, Math.floor((screenWidth - sidePad) * 0.088))
    );
    const computedLineHeight = Math.round(computedHeadline * 1.07);
    const viewportHeight = Math.max(380, screenHeight - topChromeHeight);

    // Unified 3:4 hero poster sizing (accounting for baked-in white margins in PNG)
    const reservedBelowPoster = 128 + bottomChromeHeight;
    const maxPosterH = Math.min(465, Math.max(250, viewportHeight - reservedBelowPoster));
    const maxPosterW = Math.min(screenWidth - 8, Math.round(maxPosterH * 0.75));
    const finalPosterW = Math.max(230, maxPosterW);
    const finalPosterH = Math.round(finalPosterW * (4 / 3));

    // Legacy custom SVG slot sizing (used if caller passes custom `illustration` or headline overrides)
    const reservedForTextAndCta = 302 + bottomChromeHeight;
    const maxHByViewport = Math.min(300, Math.max(155, viewportHeight - reservedForTextAndCta));
    const maxWByScreen = Math.min(340, screenWidth - sidePad);
    const wFromH = Math.round(maxHByViewport * (340 / 300));
    const finalW = Math.min(maxWByScreen, wFromH);
    const finalH = Math.round(finalW * (300 / 340));

    return {
      headlineFontSize: computedHeadline,
      headlineLineHeight: computedLineHeight,
      svgWidth: finalW,
      svgHeight: finalH,
      posterWidth: finalPosterW,
      posterHeight: finalPosterH,
      availableMinHeight: viewportHeight,
    };
  }, [screenWidth, screenHeight, topChromeHeight, bottomChromeHeight]);

  const handleRequestArea = async () => {
    if (isSubmitting || hasSent || isCheckingExisting) return;
    Vibration.vibrate(20);
    setIsSubmitting(true);
    setErrorBanner(null);

    try {
      await submitServiceAreaRequest({
        userId: locationData.userId,
        category,
        latitude: locationData.latitude,
        longitude: locationData.longitude,
        address: locationData.address,
        pincode: locationData.pincode,
        areaName: locationData.areaName,
      });
      setHasSent(true);
    } catch {
      setErrorBanner(errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const buttonDisabled = isSubmitting || hasSent || isCheckingExisting;

  return (
    <View
      style={[
        styles.root,
        useMedicalPoster && styles.rootWithPoster,
        {
          minHeight: availableMinHeight,
          paddingBottom: bottomChromeHeight,
        },
      ]}
    >
      {useMedicalPoster ? (
        <View
          style={styles.posterBox}
          accessible
          accessibilityRole="header"
          accessibilityLabel={a11yHeadline}
        >
          <Image
            source={MEDICAL_POSTER}
            style={{ width: posterWidth, height: posterHeight }}
            resizeMode="contain"
          />
        </View>
      ) : (
        <>
          {/* Centered 3-line display headline read as one accessible heading */}
          <View
            style={styles.headlineContainer}
            accessible
            accessibilityRole="header"
            accessibilityLabel={a11yHeadline}
          >
            <Text
              style={[
                styles.headlineBase,
                styles.headlineGrey,
                { fontSize: headlineFontSize, lineHeight: headlineLineHeight },
              ]}
              importantForAccessibility="no"
            >
              {line1}
            </Text>
            <Text
              style={[
                styles.headlineBase,
                styles.headlineGrey,
                { fontSize: headlineFontSize, lineHeight: headlineLineHeight },
              ]}
              importantForAccessibility="no"
            >
              {line2}
            </Text>
            <Text
              style={[
                styles.headlineBase,
                styles.headlineGreen,
                { fontSize: headlineFontSize, lineHeight: headlineLineHeight },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.76}
              importantForAccessibility="no"
            >
              {line3}
            </Text>
          </View>

          {/* Decorative vector illustration (18px below headline) */}
          <View style={styles.illustrationBox}>
            {illustration ?? (
              <MedicalComingSoonIllustration width={svgWidth} height={svgHeight} />
            )}
          </View>
        </>
      )}

      {/* Centered subline */}
      <Text style={[styles.subline, useMedicalPoster && styles.sublineWithPoster]}>
        {bodySubline}
      </Text>

      {/* Flexible spacer pushing primary CTA to bottom of available space */}
      <View style={styles.spacer} />

      {/* Accessible error toast/banner */}
      {errorBanner ? (
        <View
          style={styles.errorToast}
          accessible
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
        >
          <Ionicons name="alert-circle-outline" size={16} color="#FFFFFF" />
          <Text style={styles.errorToastText}>{errorBanner}</Text>
        </View>
      ) : null}

      {/* Full-width primary CTA */}
      <TouchableOpacity
        style={[
          styles.primaryBtn,
          hasSent && styles.primaryBtnSent,
          isSubmitting && styles.primaryBtnBusy,
        ]}
        onPress={handleRequestArea}
        disabled={buttonDisabled}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={hasSent ? sentCta : defaultCta}
        accessibilityState={{ disabled: buttonDisabled, busy: isSubmitting }}
      >
        {isSubmitting ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Text style={styles.primaryBtnText}>
            {hasSent ? sentCta : defaultCta}
          </Text>
        )}
      </TouchableOpacity>

      {/* Two underlined links below CTA */}
      <View style={styles.linksRow}>
        <TouchableOpacity
          style={styles.linkTouchTarget}
          onPress={onShopInstead}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={shopInsteadText}
        >
          <Text style={styles.linkText}>{shopInsteadText}</Text>
        </TouchableOpacity>

        <Text style={styles.dotSeparator} importantForAccessibility="no">
          ·
        </Text>

        <TouchableOpacity
          style={styles.linkTouchTarget}
          onPress={onNeedHelp}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={needHelpText}
        >
          <Text style={styles.linkText}>{needHelpText}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flexGrow: 1,
    backgroundColor: CategoryComingSoonColors.background,
    paddingHorizontal: 18,
    paddingTop: 18,
    alignItems: 'center',
  },
  rootWithPoster: {
    paddingTop: 0,
  },
  posterBox: {
    marginTop: -18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headlineContainer: {
    alignItems: 'center',
    width: '100%',
  },
  headlineBase: {
    fontFamily: AppFontFamily.extraBold,
    fontWeight: '800',
    letterSpacing: -0.7,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  headlineGrey: {
    color: CategoryComingSoonColors.headlineGrey,
  },
  headlineGreen: {
    color: CategoryComingSoonColors.greenAccent,
    width: '100%',
  },
  illustrationBox: {
    marginTop: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subline: {
    marginTop: 10,
    maxWidth: 300,
    fontFamily: AppFontFamily.medium,
    fontSize: 15,
    lineHeight: 22.5,
    color: CategoryComingSoonColors.secondaryText,
    textAlign: 'center',
  },
  sublineWithPoster: {
    marginTop: -14,
    marginBottom: 10,
  },
  spacer: {
    flexGrow: 1,
    minHeight: 16,
  },
  errorToast: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: CategoryComingSoonColors.text,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 10,
  },
  errorToastText: {
    fontFamily: AppFontFamily.medium,
    fontSize: 13.5,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#FFFFFF',
  },
  primaryBtn: {
    width: '100%',
    height: 56,
    borderRadius: 16,
    backgroundColor: CategoryComingSoonColors.primaryButton,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryBtnSent: {
    backgroundColor: CategoryComingSoonColors.darkTeal,
  },
  primaryBtnBusy: {
    opacity: 0.9,
  },
  primaryBtnText: {
    fontFamily: AppFontFamily.bold,
    fontWeight: '700',
    fontSize: 17,
    lineHeight: 21,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  linksRow: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkTouchTarget: {
    minHeight: 44,
    paddingHorizontal: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  linkText: {
    fontFamily: AppFontFamily.medium,
    fontWeight: '500',
    fontSize: 14,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: CategoryComingSoonColors.darkTeal,
    textDecorationLine: 'underline',
  },
  dotSeparator: {
    fontSize: 16,
    color: CategoryComingSoonColors.headlineGrey,
    marginHorizontal: 6,
  },
});
