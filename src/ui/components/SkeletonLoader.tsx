import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, ViewStyle } from 'react-native';

interface SkeletonBoxProps {
  width?: number | `${number}%`;
  height: number;
  borderRadius?: number;
  style?: ViewStyle;
}

export const SkeletonBox: React.FC<SkeletonBoxProps> = ({
  width = '100%',
  height,
  borderRadius = 8,
  style,
}) => {
  const pulseAnim = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.85,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.4,
          duration: 650,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim]);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: '#E2E8F0',
          opacity: pulseAnim,
        },
        style,
      ]}
    />
  );
};

export const StoreCardSkeleton: React.FC = () => (
  <View style={styles.storeCard}>
    <SkeletonBox height={140} borderRadius={14} />
    <View style={styles.storeBody}>
      <SkeletonBox width="60%" height={16} borderRadius={6} />
      <SkeletonBox width="40%" height={12} borderRadius={6} style={{ marginTop: 8 }} />
    </View>
  </View>
);

export const ProductRowSkeleton: React.FC = () => (
  <View style={styles.productRow}>
    <SkeletonBox width={76} height={76} borderRadius={12} />
    <View style={styles.productInfo}>
      <SkeletonBox width="75%" height={15} borderRadius={6} />
      <SkeletonBox width="35%" height={12} borderRadius={6} style={{ marginTop: 6 }} />
      <SkeletonBox width="28%" height={14} borderRadius={6} style={{ marginTop: 10 }} />
    </View>
    <SkeletonBox width={82} height={38} borderRadius={11} />
  </View>
);

export const AddressCardSkeleton: React.FC = () => (
  <View style={styles.addressCard}>
    <SkeletonBox width={36} height={36} borderRadius={10} />
    <View style={styles.addressInfo}>
      <SkeletonBox width="35%" height={14} borderRadius={6} />
      <SkeletonBox width="85%" height={12} borderRadius={6} style={{ marginTop: 6 }} />
    </View>
  </View>
);

const styles = StyleSheet.create({
  storeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    marginHorizontal: 16,
    marginBottom: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  storeBody: {
    padding: 12,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    marginHorizontal: 16,
    marginBottom: 10,
    gap: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  productInfo: {
    flex: 1,
  },
  addressCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    gap: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  addressInfo: {
    flex: 1,
  },
});
