import { useState } from 'react';
import {
  View,
  Text,
  Pressable,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import type { ComparablePeriod } from '../../utils/periods';
import { selectedPeriodLabel, shiftPeriod } from '../../utils/analyticsPeriod';
import { buildValidatedDateTime } from '../../utils/dateTime';
import { ModalHeader } from '../ui/ModalHeader';
import { Button } from '../ui/Button';
import type { AppColors } from '../../theme/colors';
import { fonts } from '../../theme/type';

interface Props {
  period: ComparablePeriod;
  anchor: Date;
  onChange: (date: Date) => void;
  colors: AppColors;
  language: string;
}

export function PeriodNavigator({ period, anchor, onChange, colors, language }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [invalid, setInvalid] = useState(false);
  const previous = shiftPeriod(period, anchor, -1);
  const next = shiftPeriod(period, anchor, 1);

  const open = () => {
    setDay(String(anchor.getDate()));
    setMonth(String(anchor.getMonth() + 1));
    setYear(String(anchor.getFullYear()));
    setInvalid(false);
    setVisible(true);
  };

  const apply = () => {
    const date = buildValidatedDateTime(
      period === 'day' || period === 'week' ? Number(day) : 1,
      period === 'year' ? 1 : Number(month),
      Number(year),
      null
    );
    if (!date) {
      setInvalid(true);
      return;
    }
    onChange(date);
    setVisible(false);
  };

  const field = (
    value: string,
    onChangeText: (text: string) => void,
    label: string,
    maxLength: number
  ) => (
    <View className="flex-1">
      <Text style={{ color: colors.textSecondary, fontFamily: fonts.medium }} className="mb-2">
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        accessibilityLabel={label}
        keyboardType="number-pad"
        maxLength={maxLength}
        className="px-3 py-3 rounded-xl text-base"
        style={{ color: colors.text, backgroundColor: colors.surface, fontFamily: fonts.regular }}
      />
    </View>
  );

  return (
    <View className="gap-2">
      <View className="flex-row items-center">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('analytics.previousPeriod')}
          disabled={previous.getFullYear() < 1900}
          onPress={() => onChange(previous)}
          className="items-center justify-center active:opacity-70"
          style={{ width: 48, height: 48 }}
        >
          <Ionicons name="chevron-back-outline" size={22} color={colors.textSecondary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('analytics.choosePeriod')}
          onPress={open}
          className="flex-1 flex-row items-center justify-center gap-2 py-3 active:opacity-70"
          style={{ minHeight: 48 }}
        >
          <Text
            className="flex-shrink text-center"
            style={{ color: colors.text, fontFamily: fonts.medium, fontSize: 16 }}
          >
            {selectedPeriodLabel(period, anchor, language)}
          </Text>
          <Ionicons name="calendar-outline" size={20} color={colors.textSecondary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('analytics.nextPeriod')}
          disabled={next.getFullYear() > 2200}
          onPress={() => onChange(next)}
          className="items-center justify-center active:opacity-70"
          style={{ width: 48, height: 48 }}
        >
          <Ionicons name="chevron-forward-outline" size={22} color={colors.textSecondary} />
        </Pressable>
      </View>
      <Button variant="secondary" onPress={() => onChange(new Date())}>
        {t('analytics.currentPeriod')}
      </Button>
      <Modal
        visible={visible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          className="flex-1"
          style={{
            backgroundColor: colors.background,
            paddingTop: Platform.OS === 'ios' ? 0 : insets.top,
          }}
        >
          <ModalHeader
            title={t('analytics.choosePeriod')}
            onClose={() => setVisible(false)}
            onConfirm={apply}
            confirmLabel={t('common.done')}
            closeLabel={t('common.cancel')}
          />
          <View className="p-5 gap-4">
            <View className="flex-row gap-3">
              {(period === 'day' || period === 'week') && field(day, setDay, t('scan.day'), 2)}
              {period !== 'year' && field(month, setMonth, t('scan.month'), 2)}
              {field(year, setYear, t('scan.year'), 4)}
            </View>
            {invalid && (
              <Text accessibilityRole="alert" style={{ color: colors.error }}>
                {t('errors.invalidDate')}
              </Text>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
