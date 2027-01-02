import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';

interface Props {
  selectedTipPaise: number;
  onSelectTip: (tipPaise: number) => void;
}

const TIP_OPTIONS_PAISE = [1000, 2000, 3000, 5000];

export const DeliveryPartnerTipCard: React.FC<Props> = ({
  selectedTipPaise,
  onSelectTip,
}) => {
  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.heartEmoji}>❤️</Text>
        <View style={styles.headerTextCol}>
          <Text style={styles.title}>Tip your delivery partner</Text>
          <Text style={styles.subtitle}>
            100% of your tip goes directly to your delivery partner.
          </Text>
        </View>
        {selectedTipPaise > 0 && (
          <TouchableOpacity
            onPress={() => onSelectTip(0)}
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.clearLink}>Clear</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.pillsRow}>
        {TIP_OPTIONS_PAISE.map((paise) => {
          const isSelected = selectedTipPaise === paise;
          return (
            <TouchableOpacity
              key={paise}
              activeOpacity={0.8}
              onPress={() => onSelectTip(isSelected ? 0 : paise)}
              style={[styles.tipPill, isSelected && styles.tipPillSelected]}
            >
              <Text style={[styles.tipText, isSelected && styles.tipTextSelected]}>
                ₹{paise / 100}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginHorizontal: 12,
    marginTop: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  heartEmoji: {
    fontSize: 22,
  },
  headerTextCol: {
    flex: 1,
  },
  title: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 14,
    color: '#0F172A',
  },
  subtitle: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  clearLink: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
    color: '#0F172A',
    textDecorationLine: 'underline',
  },
  pillsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  tipPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipPillSelected: {
    borderColor: '#047A36',
    backgroundColor: '#DCFCE7',
  },
  tipText: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 13,
    color: '#334155',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  tipTextSelected: {
    fontFamily: 'PlusJakartaSans-Bold',
    color: '#047A36',
  },
});
