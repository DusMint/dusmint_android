import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TouchableWithoutFeedback,
  ScrollView,
  Animated,
  Easing,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ReceiverDetails } from '../data/cartData';
import { InstamartColors } from '../../../ui/theme/instamartTheme';

interface Props {
  receiver: ReceiverDetails | null;
  savedReceivers?: ReceiverDetails[];
  onSaveReceiver: (details: ReceiverDetails | null) => void;
  onAddNewReceiver?: () => void;
  onEditReceiver?: (details: ReceiverDetails) => void;
  onAddDetailsPress?: () => void;
}

export const OrderForSomeoneCard: React.FC<Props> = ({
  receiver,
  savedReceivers = [],
  onSaveReceiver,
  onAddNewReceiver,
  onEditReceiver,
  onAddDetailsPress,
}) => {
  const insets = useSafeAreaInsets();
  const [sheetVisible, setSheetVisible] = useState(false);
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const sheetTranslateY = useRef(new Animated.Value(380)).current;

  useEffect(() => {
    if (sheetVisible) {
      backdropOpacity.setValue(0);
      sheetTranslateY.setValue(380);
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 320,
          useNativeDriver: true,
        }),
        Animated.timing(sheetTranslateY, {
          toValue: 0,
          duration: 340,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [sheetVisible, backdropOpacity, sheetTranslateY]);

  const closeSheet = (afterClose?: () => void) => {
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 260,
        useNativeDriver: true,
      }),
      Animated.timing(sheetTranslateY, {
        toValue: 380,
        duration: 280,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setSheetVisible(false);
      afterClose?.();
    });
  };

  const handleActionPress = () => {
    if (receiver || savedReceivers.length > 0) {
      setSheetVisible(true);
    } else if (onAddNewReceiver) {
      onAddNewReceiver();
    } else if (onAddDetailsPress) {
      onAddDetailsPress();
    }
  };

  const formatAddressLine = (r: ReceiverDetails) =>
    [r.houseNo, r.floorNo, r.buildingStreet, r.areaLocality]
      .filter(Boolean)
      .join(', ');

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.left}>
          <Ionicons
            name="person-circle-outline"
            size={20}
            color="#555555"
            style={{ marginRight: 8 }}
          />
          {receiver ? (
            <Text style={styles.savedText} numberOfLines={1}>
              Receiver: <Text style={styles.savedHighlight}>{receiver.name}</Text> ({receiver.phone})
            </Text>
          ) : (
            <Text style={styles.title}>Ordering for someone else?</Text>
          )}
        </View>

        <TouchableOpacity onPress={handleActionPress} activeOpacity={0.7}>
          <Text style={styles.actionText}>
            {receiver || savedReceivers.length > 0 ? 'CHANGE' : 'ADD DETAILS'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Saved Recipients Picker Bottom Sheet */}
      <Modal
        visible={sheetVisible}
        transparent
        animationType="none"
        onRequestClose={() => closeSheet()}
      >
        <View style={styles.modalRoot}>
          <TouchableWithoutFeedback onPress={() => closeSheet()}>
            <Animated.View
              style={[styles.overlayBackdrop, { opacity: backdropOpacity }]}
            />
          </TouchableWithoutFeedback>

          <Animated.View
            style={[
              styles.sheet,
              {
                paddingBottom: Math.max(insets.bottom, 16) + 8,
                transform: [{ translateY: sheetTranslateY }],
              },
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Recipient</Text>
              <TouchableOpacity
                onPress={() => closeSheet()}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close" size={22} color={InstamartColors.ink} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.listScroll}
              showsVerticalScrollIndicator={false}
            >
              {/* Default: Myself */}
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => closeSheet(() => onSaveReceiver(null))}
                style={[
                  styles.receiverItem,
                  !receiver && styles.receiverItemSelected,
                ]}
              >
                <View style={styles.receiverInfo}>
                  <Text style={styles.receiverName}>Myself</Text>
                  <Text style={styles.receiverAddr}>
                    Deliver to your own saved address
                  </Text>
                </View>
                {!receiver && (
                  <Ionicons name="checkmark-circle" size={20} color="#047A36" />
                )}
              </TouchableOpacity>

              {savedReceivers.map((item) => {
                const isSelected = receiver?.phone === item.phone;
                const addrLine = formatAddressLine(item);
                return (
                  <TouchableOpacity
                    key={item.phone}
                    activeOpacity={0.8}
                    onPress={() => closeSheet(() => onSaveReceiver(item))}
                    style={[
                      styles.receiverItem,
                      isSelected && styles.receiverItemSelected,
                    ]}
                  >
                    <View style={styles.receiverInfo}>
                      <View style={styles.nameRow}>
                        <Text style={styles.receiverName} numberOfLines={1}>
                          {item.name} ·{' '}
                          <Text style={styles.receiverPhone}>{item.phone}</Text>
                        </Text>
                        <TouchableOpacity
                          onPress={() =>
                            closeSheet(() => onEditReceiver?.(item))
                          }
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <Text style={styles.editInlineLink}>Edit</Text>
                        </TouchableOpacity>
                      </View>
                      {!!addrLine && (
                        <Text style={styles.receiverAddr} numberOfLines={1}>
                          {addrLine}
                        </Text>
                      )}
                    </View>
                    {isSelected && (
                      <Ionicons name="checkmark-circle" size={20} color="#047A36" />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.actionsRow}>
              {receiver && (
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => closeSheet(() => onSaveReceiver(null))}
                  style={styles.clearBtn}
                >
                  <Text style={styles.clearBtnText}>Clear</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => closeSheet(() => onAddNewReceiver?.())}
                style={[styles.addNewBtn, { flex: 1 }]}
              >
                <Ionicons name="add" size={18} color="#FFFFFF" />
                <Text style={styles.addNewBtnText}>Add New Recipient</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginHorizontal: 12,
    marginTop: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  title: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13,
    color: '#0F172A',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  savedText: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 13,
    color: '#475569',
    flex: 1,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  savedHighlight: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    color: '#0F172A',
  },
  actionText: {
    color: '#047A36',
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
  },
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  overlayBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editInlineLink: {
    fontFamily: 'PlusJakartaSans-SemiBold',
    fontSize: 12.5,
    color: '#0F172A',
    textDecorationLine: 'underline',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    maxHeight: '65%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetTitle: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 16,
    color: '#0F172A',
  },
  listScroll: {
    maxHeight: 260,
    marginBottom: 14,
  },
  receiverItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    marginBottom: 8,
    gap: 10,
  },
  receiverItemSelected: {
    borderColor: '#047A36',
    backgroundColor: '#F0FDF4',
  },
  receiverInfo: {
    flex: 1,
  },
  receiverName: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13.5,
    color: '#0F172A',
  },
  receiverPhone: {
    fontFamily: 'PlusJakartaSans-Medium',
    color: '#475569',
  },
  receiverAddr: {
    fontFamily: 'PlusJakartaSans-Regular',
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  clearBtn: {
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13.5,
    color: '#DC2626',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  addNewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#047A36',
    paddingVertical: 13,
    borderRadius: 12,
  },
  addNewBtnText: {
    fontFamily: 'PlusJakartaSans-Bold',
    fontSize: 13.5,
    color: '#FFFFFF',
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
});
