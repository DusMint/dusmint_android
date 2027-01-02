import React from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type {
  DisambiguationOption,
  RealtimeItemFlag,
} from '../../../state/useVoiceAssistantStore';
import { AppTextColors, AppTypography } from '../../../ui/theme/appTypography';

interface Props {
  title?: string;
  options: DisambiguationOption[];
  realtimeFlags?: Record<string, RealtimeItemFlag>;
  onSelect: (option: DisambiguationOption) => void;
}

export const DisambiguationStrip: React.FC<Props> = ({
  title,
  options,
  realtimeFlags = {},
  onSelect,
}) => {
  if (options.length === 0) return null;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title || 'Pick an exact option'}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {options.map((opt) => {
          const flag = realtimeFlags[opt.item.id];
          const isOos = Boolean(flag?.isOutOfStock || opt.item.isInStock === false);
          return (
            <TouchableOpacity
              key={opt.id}
              style={[styles.card, isOos && styles.cardDisabled]}
              disabled={isOos}
              onPress={() => onSelect(opt)}
              activeOpacity={0.8}
            >
              {opt.isCartShop && (
                <View style={styles.cartBadge}>
                  <Text style={styles.cartBadgeText}>IN CART SHOP</Text>
                </View>
              )}
              <View style={styles.thumbBox}>
                {opt.item.photoUrl ? (
                  <Image source={{ uri: opt.item.photoUrl }} style={styles.thumbImg} />
                ) : (
                  <Ionicons name="cube-outline" size={22} color="#9CA3AF" />
                )}
              </View>
              <Text style={styles.itemName} numberOfLines={2}>
                {opt.item.nameEn}
              </Text>
              <Text style={styles.packLabel}>{opt.packLabel}</Text>
              <Text style={styles.storeText} numberOfLines={1}>
                {opt.storeName}
              </Text>
              <View style={styles.priceRow}>
                <Text style={styles.price}>₹{opt.priceRupees}</Text>
                <Text style={styles.unitPrice}>{opt.unitPriceDisplay}</Text>
              </View>
              {isOos && <Text style={styles.oosText}>Unavailable</Text>}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 10,
    marginBottom: 4,
  },
  title: {
    ...AppTypography.cardTitle,
    fontSize: 13.5,
    color: AppTextColors.primary,
    marginHorizontal: 16,
    marginBottom: 8,
  },
  row: {
    paddingHorizontal: 16,
    gap: 10,
  },
  card: {
    width: 148,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 10,
  },
  cardDisabled: {
    opacity: 0.55,
  },
  cartBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginBottom: 5,
  },
  cartBadgeText: {
    ...AppTypography.badgeText,
    fontSize: 9,
    color: '#6D28D9',
    lineHeight: 11,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  thumbBox: {
    width: '100%',
    height: 64,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 6,
  },
  thumbImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  itemName: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: AppTextColors.primary,
    minHeight: 32,
  },
  packLabel: {
    ...AppTypography.cardMeta,
    fontSize: 11,
    color: '#6B7280',
  },
  storeText: {
    ...AppTypography.cardMeta,
    fontSize: 10.5,
    color: '#4B5563',
    marginTop: 2,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  price: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14,
    color: '#111827',
  },
  unitPrice: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 10.5,
    color: '#059669',
  },
  oosText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 10,
    color: '#DC2626',
    marginTop: 3,
  },
});
