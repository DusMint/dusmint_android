import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CartItem } from '../../../state/useCartStore';
import { InstamartColors } from '../../../ui/theme/instamartTheme';
import { CartItemRow } from './CartItemRow';

interface Props {
  items: CartItem[];
  deliveryMins?: string;
  vendorName?: string;
  vendorInfoMap?: Record<string, { name: string; district?: string }>;
  onIncrement: (id: string) => void;
  onDecrement: (id: string) => void;
  onMoveToWishlist: (id: string, name: string) => void;
  onAddMoreItems: () => void;
}

export const CartItemsCard: React.FC<Props> = ({
  items,
  vendorName,
  vendorInfoMap,
  onIncrement,
  onDecrement,
  onMoveToWishlist,
  onAddMoreItems,
}) => {
  const totalCount = items.reduce((acc, curr) => acc + curr.quantity, 0);

  // Group items by store (vendorId)
  const storeGroups = useMemo(() => {
    const map = new Map<string, { vendorId: string; vendorName: string; district?: string; items: CartItem[] }>();
    for (const ci of items) {
      const vid = ci.item.vendorId || 'unknown';
      const info = vendorInfoMap?.[vid];
      const vname = info?.name || ci.item.vendorName || vendorName || 'Local Store';
      const district = info?.district;
      const existing = map.get(vid);
      if (existing) {
        existing.items.push(ci);
      } else {
        map.set(vid, { vendorId: vid, vendorName: vname, district, items: [ci] });
      }
    }
    return Array.from(map.values());
  }, [items, vendorName, vendorInfoMap]);

  return (
    <View style={styles.card}>
      {/* Header Row */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Items in Cart</Text>
        <Text style={styles.itemCountText}>
          {totalCount} {totalCount === 1 ? 'item' : 'items'}
          {storeGroups.length > 1 ? ` · ${storeGroups.length} stores` : ''}
        </Text>
      </View>

      {/* Grouped Cart Items List by Store */}
      {storeGroups.map((group, groupIdx) => {
        const groupCount = group.items.reduce((acc, c) => acc + c.quantity, 0);
        return (
          <View key={group.vendorId}>
            <View style={[styles.groupHeader, groupIdx > 0 && styles.groupHeaderBorder]}>
              <View style={styles.groupStoreLeft}>
                <Ionicons name="storefront-outline" size={13} color="#475569" />
                <Text style={styles.groupStoreName} numberOfLines={1}>
                  {group.vendorName}
                  {group.district ? ` · ${group.district}` : ''}
                </Text>
              </View>
              <View style={styles.groupCountRight}>
                <Text style={styles.groupStoreCount}>
                  {groupCount} {groupCount === 1 ? 'item' : 'items'}
                </Text>
                <Ionicons name="arrow-down" size={12} color="#64748B" />
              </View>
            </View>

            {group.items.map((cartItem) => (
              <CartItemRow
                key={cartItem.item.id}
                cartItem={cartItem}
                onIncrement={onIncrement}
                onDecrement={onDecrement}
                onMoveToWishlist={onMoveToWishlist}
              />
            ))}
          </View>
        );
      })}

      {/* Footer Text */}
      <View style={styles.footerRow}>
        <Text style={styles.footerNormal}>Forgot something? </Text>
        <TouchableOpacity onPress={onAddMoreItems} activeOpacity={0.7}>
          <Text style={styles.footerLink}>Add more items</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    marginHorizontal: 12,
    marginTop: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 2,
  },
  storeHeader: {
    paddingBottom: 10,
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  storeSubLabel: {
    fontSize: 10,
    fontFamily: 'PlusJakartaSans-Medium',
    letterSpacing: 0.8,
    color: '#888888',
    marginBottom: 2,
  },
  storeTitle: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 16,
    color: InstamartColors.ink,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerTitle: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 14,
    color: '#0F172A',
  },
  itemCountText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 12,
    color: '#64748B',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F8F8F8',
  },
  footerNormal: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12,
    color: '#444444',
  },
  footerLink: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
    color: '#047A36',
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 12,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  groupHeaderBorder: {
    marginTop: 12,
  },
  groupStoreLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    marginRight: 8,
  },
  groupStoreName: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#334155',
  },
  groupCountRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  groupStoreCount: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: '#64748B',
  },
});
