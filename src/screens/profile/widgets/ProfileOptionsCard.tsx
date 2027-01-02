import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { InstamartColors } from '../../../ui/theme/instamartTheme';
import { ProfileOption } from '../data/profileData';

interface Props {
  options: ProfileOption[];
  onOptionPress: (option: ProfileOption) => void;
}

export const ProfileOptionsCard: React.FC<Props> = ({ options, onOptionPress }) => {
  return (
    <View style={styles.card}>
      {options.map((option, index) => {
        const isLast = index === options.length - 1;
        return (
          <React.Fragment key={option.id}>
            <TouchableOpacity
              style={styles.row}
              onPress={() => onOptionPress(option)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={option.label}
            >
              <View style={styles.left}>
                <View style={styles.iconCircle}>
                  <Ionicons
                    name={option.iconName as any}
                    size={20}
                    color="#0F172A"
                  />
                </View>
                <Text style={styles.label}>{option.label}</Text>
              </View>

              <View style={styles.right}>
                {option.badgeText && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{option.badgeText}</Text>
                  </View>
                )}
                <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
              </View>
            </TouchableOpacity>
            {!isLast && <View style={styles.divider} />}
          </React.Fragment>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginTop: 14,
    marginHorizontal: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8ECF2',
    borderRadius: 20,
    paddingHorizontal: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  row: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  iconCircle: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  label: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 14.5,
    color: '#0F172A',
    letterSpacing: -0.2,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  badge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 11,
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#15803D',
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: '#E2E8F0',
  },
});

