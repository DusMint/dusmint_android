import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { VoiceToken } from '../../../state/useVoiceAssistantStore';
import { AppTextColors, AppTypography } from '../../../ui/theme/appTypography';

interface Props {
  turnId: string;
  tokens: VoiceToken[];
  onReplaceToken: (turnId: string, tokenIndex: number, newText: string) => void;
}

export const VoiceUserBubble: React.FC<Props> = ({
  turnId,
  tokens,
  onReplaceToken,
}) => {
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [draftWord, setDraftWord] = useState('');

  const beginEdit = (token: VoiceToken) => {
    setEditingIdx(token.index);
    setDraftWord(token.text);
  };

  const commitEdit = () => {
    if (editingIdx === null) return;
    const trimmed = draftWord.trim();
    if (trimmed) {
      onReplaceToken(turnId, editingIdx, trimmed);
    }
    setEditingIdx(null);
    setDraftWord('');
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.bubble}>
        <View style={styles.pillsWrap}>
          {tokens.map((token) => {
            const isEditing = editingIdx === token.index;
            if (isEditing) {
              return (
                <View key={`${turnId}-edit-${token.index}`} style={styles.inlineEditor}>
                  <TextInput
                    style={styles.inlineInput}
                    value={draftWord}
                    onChangeText={setDraftWord}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={commitEdit}
                    selectTextOnFocus
                  />
                  <TouchableOpacity
                    style={styles.confirmIconBtn}
                    onPress={commitEdit}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.cancelIconBtn}
                    onPress={() => {
                      setEditingIdx(null);
                      setDraftWord('');
                    }}
                    activeOpacity={0.75}
                  >
                    <Ionicons name="close" size={14} color="#6B7280" />
                  </TouchableOpacity>
                </View>
              );
            }

            return (
              <TouchableOpacity
                key={`${turnId}-tok-${token.index}`}
                style={[styles.wordPill, token.edited && styles.wordPillEdited]}
                onPress={() => beginEdit(token)}
                activeOpacity={0.75}
              >
                <Text style={[styles.wordText, token.edited && styles.wordTextEdited]}>
                  {token.text}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={styles.hintText}>Heard wrong? Tap a word to edit</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'flex-end',
    marginHorizontal: 16,
    marginTop: 12,
  },
  bubble: {
    maxWidth: '90%',
    backgroundColor: '#FAF5FF',
    borderWidth: 1,
    borderColor: '#E9D5FF',
    borderRadius: 16,
    borderBottomRightRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
  },
  wordPill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  wordPillEdited: {
    backgroundColor: '#EDE9FE',
    borderColor: '#8B5CF6',
  },
  wordText: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13.5,
    color: AppTextColors.primary,
  },
  wordTextEdited: {
    color: '#6D28D9',
  },
  inlineEditor: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#7C3AED',
    borderRadius: 12,
    paddingLeft: 8,
    paddingRight: 4,
    paddingVertical: 2,
    gap: 4,
  },
  inlineInput: {
    fontFamily: 'PlusJakartaSans-Medium',
    fontSize: 13.5,
    color: AppTextColors.primary,
    minWidth: 64,
    paddingVertical: 2,
  },
  confirmIconBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#7C3AED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelIconBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintText: {
    ...AppTypography.cardMeta,
    fontSize: 10.5,
    color: '#6D28D9',
    marginTop: 6,
    textAlign: 'right',
  },
});
