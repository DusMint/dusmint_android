import React, { useRef, useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Dimensions,
} from 'react-native';

export interface StoreTypeOption {
  id: string;
  label: string;
}

export const STORE_TYPE_OPTIONS: StoreTypeOption[] = [
  { id: 'vegetables_fruits', label: 'VEG & FRUITS' },
  { id: 'general_store', label: 'GENERAL' },
  { id: 'dairy', label: 'DAIRY' },
  { id: 'meat', label: 'MEAT' },
  { id: 'restaurant', label: 'RESTAURANT' },
  { id: 'medicine', label: 'MEDICAL' },
];

const CATEGORY_ACCENT_COLORS: Record<string, string> = {
  vegetables_fruits: '#047A36',
  general_store: '#B45309',
  dairy: '#0369A1',
  meat: '#B91C1C',
  restaurant: '#C2410C',
  medicine: '#0F6B5C',
};

interface StoreTypeStripProps {
  selectedType: string;
  onSelectType: (typeId: string) => void;
}

export const StoreTypeStrip: React.FC<StoreTypeStripProps> = ({
  selectedType,
  onSelectType,
}) => {
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});
  const scrollRef = useRef<ScrollView>(null);
  const scrollViewWidthRef = useRef(0);
  const slideX = useRef(new Animated.Value(0)).current;
  const slideW = useRef(new Animated.Value(96)).current;
  const hasInitialized = useRef(false);

  useEffect(() => {
    const target = layouts[selectedType];
    if (!target) return;

    const containerWidth =
      scrollViewWidthRef.current > 0
        ? scrollViewWidthRef.current
        : Dimensions.get('window').width;
    const centerX = Math.max(
      0,
      target.x + target.width / 2 - containerWidth / 2
    );
    scrollRef.current?.scrollTo({ x: centerX, animated: true });

    if (!hasInitialized.current) {
      slideX.setValue(target.x);
      slideW.setValue(target.width);
      hasInitialized.current = true;
      return;
    }

    Animated.parallel([
      Animated.spring(slideX, {
        toValue: target.x,
        useNativeDriver: false,
        tension: 75,
        friction: 11,
      }),
      Animated.spring(slideW, {
        toValue: target.width,
        useNativeDriver: false,
        tension: 75,
        friction: 11,
      }),
    ]).start();
  }, [selectedType, layouts, slideX, slideW]);

  const activeAccentColor = CATEGORY_ACCENT_COLORS[selectedType] || '#047A36';

  return (
    <View style={styles.wrapper}>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        onLayout={(e) => {
          scrollViewWidthRef.current = e.nativeEvent.layout.width;
        }}
        contentContainerStyle={styles.scrollContent}
      >
        {layouts[selectedType] && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.activeUnderline,
              {
                backgroundColor: activeAccentColor,
                left: Animated.add(slideX, 12),
                width: Animated.subtract(slideW, 24),
              },
            ]}
          />
        )}

        {STORE_TYPE_OPTIONS.map((item) => {
          const isActive = selectedType === item.id;
          return (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.75}
              onPress={() => onSelectType(item.id)}
              onLayout={(e) => {
                const { x, width } = e.nativeEvent.layout;
                setLayouts((prev) => {
                  const existing = prev[item.id];
                  if (existing && existing.x === x && existing.width === width) {
                    return prev;
                  }
                  return { ...prev, [item.id]: { x, width } };
                });
              }}
              style={styles.tabItem}
            >
              <Text
                style={[
                  styles.tabText,
                  isActive && [styles.tabTextActive, { color: activeAccentColor }],
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    backgroundColor: 'transparent',
    paddingTop: 0,
    marginBottom: 2,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  scrollContent: {
    paddingLeft: 4,
    paddingRight: 16,
    alignItems: 'center',
    gap: 2,
    position: 'relative',
  },
  activeUnderline: {
    position: 'absolute',
    bottom: 0,
    height: 2,
    borderRadius: 2,
    backgroundColor: '#047A36',
    zIndex: 2,
  },
  tabItem: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    zIndex: 2,
  },
  tabText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 11.5,
    letterSpacing: 0.45,
    color: '#475569',
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  tabTextActive: {
    color: '#047A36',
    fontFamily: 'PlusJakartaSans-SemiBold',
  },
});
