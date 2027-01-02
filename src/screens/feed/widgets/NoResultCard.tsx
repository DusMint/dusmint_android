import React from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { CatalogueItem } from '../../../api-client/types';
import { AppTextColors, AppTypography } from '../../../ui/theme/appTypography';

interface Props {
  turnId: string;
  unmatchedQueries: string[];
  alternatives?: CatalogueItem[];
  notifySent?: boolean;
  onSelectAlternative: (item: CatalogueItem) => void;
  onNotifyMissing: (turnId: string, rawQuery: string) => void;
}

export const NoResultCard: React.FC<Props> = ({
  turnId,
  unmatchedQueries,
  alternatives = [],
  notifySent = false,
  onSelectAlternative,
  onNotifyMissing,
}) => {
  const joinedQuery = unmatchedQueries.join(', ') || 'this item';

  return (
    <View style={styles.card}>
      <Ionicons name="search-outline" size={26} color="#9CA3AF" />
      <Text style={styles.title}>Not Available Nearby</Text>
      <Text style={styles.subtitle}>
        Could not find "{joinedQuery}" in stock right now.
      </Text>

      {alternatives.length > 0 && (
        <View style={styles.altSection}>
          <Text style={styles.altHeading}>CLOSEST ALTERNATIVES</Text>
          {alternatives.slice(0, 3).map((alt) => (
            <TouchableOpacity
              key={alt.id}
              style={styles.altRow}
              onPress={() => onSelectAlternative(alt)}
              activeOpacity={0.75}
            >
              <View style={styles.altLeft}>
                <Text style={styles.altName} numberOfLines={1}>
                  {alt.nameEn}
                </Text>
                <Text style={styles.altMeta}>
                  {alt.unit} • {alt.vendorName || 'Local Store'}
                </Text>
              </View>
              <View style={styles.altRight}>
                <Text style={styles.altPrice}>₹{Math.round(alt.pricePaise / 100)}</Text>
                <Text style={styles.altActionText}>Add</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <TouchableOpacity
        style={[styles.notifyBtn, notifySent && styles.notifyBtnDone]}
        disabled={notifySent}
        onPress={() => onNotifyMissing(turnId, joinedQuery)}
        activeOpacity={0.8}
      >
        <Ionicons
          name={notifySent ? 'checkmark-circle' : 'notifications-outline'}
          size={15}
          color={notifySent ? '#059669' : '#6D28D9'}
        />
        <Text style={[styles.notifyText, notifySent && styles.notifyTextDone]}>
          {notifySent ? 'Request noted — stores notified' : 'Notify nearby shops'}
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 12,
    padding: 16,
    backgroundColor: '#F9FAFB',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  title: {
    ...AppTypography.cardTitle,
    fontSize: 15,
    color: AppTextColors.primary,
    marginTop: 6,
  },
  subtitle: {
    ...AppTypography.cardMeta,
    fontSize: 12.5,
    color: AppTextColors.secondary,
    textAlign: 'center',
    marginTop: 4,
  },
  altSection: {
    width: '100%',
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 10,
  },
  altHeading: {
    ...AppTypography.sectionLabel,
    fontSize: 10,
    color: '#6B7280',
    marginBottom: 6,
  },
  altRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderTopWidth: 0.5,
    borderTopColor: '#F3F4F6',
  },
  altLeft: { flex: 1, marginRight: 8 },
  altName: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: AppTextColors.primary,
  },
  altMeta: {
    ...AppTypography.cardMeta,
    fontSize: 11,
    color: '#6B7280',
  },
  altRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  altPrice: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#111827',
  },
  altActionText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 11.5,
    color: '#059669',
  },
  notifyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    backgroundColor: '#FAF5FF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  notifyBtnDone: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  notifyText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12.5,
    color: '#6D28D9',
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  notifyTextDone: {
    color: '#059669',
  },
});
