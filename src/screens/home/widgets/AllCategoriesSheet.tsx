import React, { useMemo, useRef, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
  Pressable,
  Animated,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  PRODUCE_CATEGORIES,
  ProduceCategoryItem,
} from '../data/produceCategories';
import { EXTRA_CATEGORY_SUBCATEGORIES } from './CategoryChips';
import { AppTypography, AppTextColors } from '../../../ui/theme/appTypography';

interface Props {
  visible: boolean;
  isVegOnly?: boolean;
  selectedStoreType?: string;
  onClose: () => void;
  onSelectCategory: (item: ProduceCategoryItem) => void;
}

export const AllCategoriesSheet: React.FC<Props> = ({
  visible,
  isVegOnly = false,
  selectedStoreType = 'vegetables_fruits',
  onClose,
  onSelectCategory,
}) => {
  const insets = useSafeAreaInsets();
  const sheetHeight = Dimensions.get('window').height * 0.6;
  const sheetTranslateY = useRef(new Animated.Value(sheetHeight)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      sheetTranslateY.setValue(sheetHeight);
      backdropOpacity.setValue(0);
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.spring(sheetTranslateY, {
          toValue: 0,
          useNativeDriver: true,
          tension: 65,
          friction: 11,
        }),
      ]).start();
    }
  }, [visible, sheetHeight, sheetTranslateY, backdropOpacity]);

  const handleClose = () => {
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(sheetTranslateY, {
        toValue: sheetHeight,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onClose();
    });
  };

  const categories = useMemo(() => {
    if (selectedStoreType === 'vegetables_fruits') {
      return PRODUCE_CATEGORIES.filter((c) => c.isVeg);
    }
    if (selectedStoreType === 'meat') {
      return PRODUCE_CATEGORIES.filter((c) => c.shopCategory === 'meat');
    }
    return (
      EXTRA_CATEGORY_SUBCATEGORIES[selectedStoreType] ||
      (isVegOnly ? PRODUCE_CATEGORIES.filter((c) => c.isVeg) : PRODUCE_CATEGORIES)
    );
  }, [selectedStoreType, isVegOnly]);

  const renderItem = ({ item }: { item: ProduceCategoryItem }) => (
    <TouchableOpacity
      style={styles.gridItem}
      activeOpacity={0.78}
      onPress={() => {
        handleClose();
        onSelectCategory(item);
      }}
      accessibilityRole="button"
      accessibilityLabel={item.label}
    >
      <View style={styles.imageBox}>
        <Image
          source={item.image}
          style={styles.itemImage}
          resizeMode={typeof item.image === 'number' ? 'contain' : 'cover'}
        />
      </View>
      <Text style={styles.itemLabel} numberOfLines={2}>
        {item.shortLabel || item.label}
      </Text>
    </TouchableOpacity>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheet,
            { transform: [{ translateY: sheetTranslateY }] },
          ]}
        >
          <View style={styles.handleBar} />

          <View style={styles.header}>
            <Text style={styles.title}>What's On Your Mind?</Text>
            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Close categories sheet"
            >
              <Ionicons name="close" size={20} color="#334155" />
            </TouchableOpacity>
          </View>

          <FlatList
            data={categories}
            keyExtractor={(item) => item.id}
            numColumns={4}
            renderItem={renderItem}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.gridContent,
              { paddingBottom: Math.max(insets.bottom, 16) + 12 },
            ]}
          />
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  sheet: {
    height: '60%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 16,
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  title: {
    ...AppTypography.cardTitle,
    fontSize: 16,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridContent: {
    paddingHorizontal: 10,
    paddingTop: 12,
    paddingBottom: 20,
  },
  gridItem: {
    width: '25%',
    alignItems: 'center',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  imageBox: {
    width: 60,
    height: 60,
    borderRadius: 30,
    overflow: 'hidden',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemImage: {
    width: 60,
    height: 60,
  },
  itemLabel: {
    ...AppTypography.categoryLabel,
    color: AppTextColors.primary,
    fontSize: 11.5,
    lineHeight: 14,
    textAlign: 'center',
    marginTop: 4,
  },
});
