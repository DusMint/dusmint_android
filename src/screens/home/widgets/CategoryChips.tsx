import React, { useMemo, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  ProduceCategoryItem,
  getDashboardHeroCategories,
} from '../data/produceCategories';
import { AppTypography, AppTextColors } from '../../../ui/theme/appTypography';

type ChipEntry =
  | { kind: 'produce'; item: ProduceCategoryItem }
  | { kind: 'view-all'; id: 'view-all' };

const EXTRA_CATEGORY_SUBCATEGORIES: Record<string, ProduceCategoryItem[]> = {
  dairy: [
    { id: 'dairy-milk', label: 'Fresh Milk', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=200&q=80' } },
    { id: 'dairy-paneer', label: 'Paneer', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=200&q=80' } },
    { id: 'dairy-curd', label: 'Curd & Dahi', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?w=200&q=80' } },
    { id: 'dairy-butter', label: 'Butter', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?w=200&q=80' } },
    { id: 'dairy-cheese', label: 'Cheese', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1486297678162-eb2a19b0a32d?w=200&q=80' } },
    { id: 'dairy-ghee', label: 'Desi Ghee', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1628088062854-d1870b4553da?w=200&q=80' } },
  ],
  general_store: [
    { id: 'gen-atta', label: 'Atta & Flour', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=200&q=80' } },
    { id: 'gen-rice', label: 'Rice & Dal', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=200&q=80' } },
    { id: 'gen-oil', label: 'Cooking Oil', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=200&q=80' } },
    { id: 'gen-snacks', label: 'Snacks', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1599490659213-e2b9527bd087?w=200&q=80' } },
    { id: 'gen-drinks', label: 'Cold Drinks', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=200&q=80' } },
    { id: 'gen-tea', label: 'Tea & Coffee', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=200&q=80' } },
  ],
  restaurant: [
    { id: 'rest-biryani', label: 'Biryani', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=200&q=80' } },
    { id: 'rest-thali', label: 'Thali & Meals', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=200&q=80' } },
    { id: 'rest-pizza', label: 'Pizza & Burgers', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=200&q=80' } },
    { id: 'rest-rolls', label: 'Rolls & Wraps', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=200&q=80' } },
    { id: 'rest-momos', label: 'Momos', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?w=200&q=80' } },
    { id: 'rest-sweets', label: 'Sweets', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?w=200&q=80' } },
  ],
  medicine: [
    { id: 'med-pain', label: 'Pain Relief', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=200&q=80' } },
    { id: 'med-fever', label: 'Fever & Cold', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1587854692152-cbe660dbde88?w=200&q=80' } },
    { id: 'med-firstaid', label: 'First Aid', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1603398938378-e54eab446dde?w=200&q=80' } },
    { id: 'med-vitamins', label: 'Vitamins', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1550572017-edd951aa8f72?w=200&q=80' } },
    { id: 'med-baby', label: 'Baby Care', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=200&q=80' } },
    { id: 'med-wellness', label: 'Wellness', group: 'vegetables', shopCategory: 'vegetables', image: { uri: 'https://images.unsplash.com/photo-1512069772995-ec65ed45afd6?w=200&q=80' } },
  ],
};

interface Props {
  title?: string;
  selectedCategoryId?: string;
  selectedStoreType?: string;
  isVegOnly?: boolean;
  showViewAllTile?: boolean;
  onSelectCategory?: (id: string) => void;
  onSelectProduceItem?: (item: ProduceCategoryItem) => void;
  onViewAllPress?: () => void;
}

export const CategoryChips: React.FC<Props> = ({
  title = "What's On Your Mind?",
  selectedCategoryId,
  selectedStoreType = 'vegetables_fruits',
  isVegOnly = false,
  showViewAllTile = true,
  onSelectCategory,
  onSelectProduceItem,
  onViewAllPress,
}) => {
  const flatListRef = useRef<FlatList<ChipEntry>>(null);
  const slideAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const prevStoreType = useRef(selectedStoreType);

  useEffect(() => {
    if (prevStoreType.current !== selectedStoreType) {
      prevStoreType.current = selectedStoreType;
      flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
      slideAnim.setValue(24);
      fadeAnim.setValue(0.2);
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 260,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 260,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [selectedStoreType, slideAnim, fadeAnim]);

  const entries = useMemo<ChipEntry[]>(() => {
    let sourceItems: ProduceCategoryItem[] = [];
    if (selectedStoreType === 'vegetables_fruits') {
      // Only vegetables & fruits (meat/fish/eggs relocated to Meat tab)
      sourceItems = getDashboardHeroCategories(true);
    } else if (selectedStoreType === 'meat') {
      sourceItems = getDashboardHeroCategories(false).filter(
        (item) => item.shopCategory === 'meat'
      );
    } else {
      sourceItems = EXTRA_CATEGORY_SUBCATEGORIES[selectedStoreType] || getDashboardHeroCategories(isVegOnly);
    }

    const heroItems: ChipEntry[] = sourceItems.map((item) => ({
      kind: 'produce',
      item,
    }));
    if (showViewAllTile) {
      heroItems.push({ kind: 'view-all', id: 'view-all' });
    }
    return heroItems;
  }, [selectedStoreType, isVegOnly, showViewAllTile]);

  const handlePressItem = (item: ProduceCategoryItem) => {
    onSelectProduceItem?.(item);
    onSelectCategory?.(item.id);
  };

  const renderEntry = ({ item: entry }: { item: ChipEntry }) => {
    if (entry.kind === 'view-all') {
      return (
        <TouchableOpacity
          style={styles.itemContainer}
          onPress={() => onViewAllPress?.()}
          activeOpacity={0.78}
          accessibilityRole="button"
          accessibilityLabel="View all categories"
        >
          <View style={styles.viewAllCircle}>
            <Ionicons name="grid-outline" size={24} color="#15803D" />
          </View>
          <Text style={styles.viewAllLabel} numberOfLines={2}>
            View All
          </Text>
        </TouchableOpacity>
      );
    }

    const { item } = entry;
    const isSelected = Boolean(
      selectedCategoryId && selectedCategoryId === item.id
    );

    return (
      <TouchableOpacity
        style={styles.itemContainer}
        onPress={() => handlePressItem(item)}
        activeOpacity={0.78}
        accessibilityRole="button"
        accessibilityLabel={item.label}
      >
        <View style={styles.cutoutBox}>
          <Image
            source={item.image}
            style={styles.foodImage}
            resizeMode="contain"
          />
        </View>

        <Text
          style={[styles.label, isSelected && styles.labelSelected]}
          numberOfLines={2}
        >
          {item.shortLabel || item.label}
        </Text>

        {isSelected && <View style={styles.activeIndicator} />}
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>

      <Animated.View
        style={{
          opacity: fadeAnim,
          transform: [{ translateX: slideAnim }],
        }}
      >
        <FlatList
          ref={flatListRef}
          data={entries}
        horizontal
        showsHorizontalScrollIndicator={false}
        renderItem={renderEntry}
        keyExtractor={(entry) =>
          entry.kind === 'view-all' ? 'view-all' : entry.item.id
        }
        contentContainerStyle={styles.listContent}
      />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 10,
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },
  headerRow: {
    paddingHorizontal: 16,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    ...AppTypography.cardTitle,
  },
  headerAction: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 2,
    paddingLeft: 8,
  },
  headerActionText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#15803D',
    marginRight: 2,
  },
  listContent: {
    paddingHorizontal: 14,
    gap: 6,
    paddingVertical: 2,
  },
  itemContainer: {
    width: 68,
    alignItems: 'center',
  },
  cutoutBox: {
    width: 62,
    height: 62,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  foodImage: {
    width: 60,
    height: 60,
    backgroundColor: '#FFFFFF',
  },
  viewAllCircle: {
    width: 58,
    height: 58,
    marginTop: 2,
    marginBottom: 2,
    borderRadius: 29,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewAllLabel: {
    ...AppTypography.categoryLabelActive,
    color: '#15803D',
    marginTop: 5,
    fontSize: 12,
    lineHeight: 15,
    textAlign: 'center',
    height: 32,
  },
  label: {
    ...AppTypography.categoryLabel,
    color: AppTextColors.primary,
    marginTop: 5,
    fontSize: 12,
    lineHeight: 15,
    textAlign: 'center',
    height: 32,
  },
  labelSelected: {
    ...AppTypography.categoryLabelActive,
    color: '#15803D',
    fontSize: 12,
    lineHeight: 15,
    textAlign: 'center',
  },
  activeIndicator: {
    marginTop: 2,
    width: 18,
    height: 2.5,
    borderRadius: 1.5,
    backgroundColor: '#15803D',
  },
});
