/**
 * Modal for selecting a category for an item
 */

import { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  Modal,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { ModalHeader } from '../../ui/ModalHeader';
import type { Category, ReviewColors } from '../types';
import type { Category as StoredCategory } from '../../../db/schema/categories';
import { categoryLabel } from '../../../utils/categoryLabel';
import { MIN_TARGET } from '../../../theme/a11y';
import { findOrCreateCategory } from '../../../db/queries/categories';
import { Button } from '../../ui/Button';

interface CategoryPickerModalProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (categoryId: number) => void;
  categories: Category[];
  selectedCategoryId: number | null;
  colors: ReviewColors;
  onCreated?: (category: StoredCategory) => void;
}

export function CategoryPickerModal({
  visible,
  onClose,
  onSelect,
  categories,
  selectedCategoryId,
  colors,
  onCreated,
}: CategoryPickerModalProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!visible) {
      setName('');
      setError(false);
    }
  }, [visible]);

  const create = async () => {
    if (!name.trim() || isCreating) return;
    setIsCreating(true);
    setError(false);
    try {
      const category = await findOrCreateCategory(name);
      onCreated?.(category);
      onSelect(category.id);
    } catch {
      setError(true);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
        style={{
          backgroundColor: colors.background,
          paddingTop: Platform.OS === 'ios' ? 0 : insets.top,
          paddingBottom: insets.bottom,
        }}
      >
        <ModalHeader title={t('item.category')} onClose={onClose} />

        <View className="px-4 pb-4 gap-3">
          <TextInput
            accessibilityLabel={t('item.newCategory')}
            placeholder={t('item.newCategory')}
            placeholderTextColor={colors.textSecondary}
            value={name}
            onChangeText={setName}
            maxLength={80}
            className="px-4 py-3 rounded-xl text-base"
            style={{
              backgroundColor: colors.surface,
              color: colors.text,
              fontFamily: 'Inter_400Regular',
            }}
          />
          <Button onPress={create} disabled={!name.trim() || isCreating}>
            {t(isCreating ? 'common.loading' : 'item.createCategory')}
          </Button>
          {error && (
            <Text accessibilityRole="alert" style={{ color: colors.error }}>
              {t('item.categorySaveFailed')}
            </Text>
          )}
        </View>

        <FlashList
          data={categories}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => {
            const isSelected = item.id === selectedCategoryId;
            const label = categoryLabel(item.name, t);
            return (
              <Pressable
                onPress={() => onSelect(item.id)}
                className="flex-row items-center px-4 py-3 border-b"
                style={{ borderColor: colors.border, minHeight: MIN_TARGET }}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected: isSelected }}
              >
                <Text
                  className="flex-1 text-base"
                  style={{
                    color: colors.text,
                    fontFamily: isSelected ? 'Inter_600SemiBold' : 'Inter_500Medium',
                  }}
                >
                  {label}
                </Text>
                {isSelected && <Ionicons name="checkmark" size={22} color={colors.action} />}
              </Pressable>
            );
          }}
          contentContainerStyle={{ paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}
