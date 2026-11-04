import { useEffect, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';
import { findSavedProducts, type SavedProduct } from '../../db/queries/items';
import { useFormatPrice } from '../../store/preferences';
import { categoryLabel } from '../../utils/categoryLabel';
import type { ReviewColors } from './types';

interface Props {
  visible: boolean;
  name: string;
  currency: string;
  onSelect: (product: SavedProduct) => void;
  colors: ReviewColors;
}

export function SavedProductSuggestions({ visible, name, currency, onSelect, colors }: Props) {
  const { t } = useTranslation();
  const { formatPrice } = useFormatPrice();
  const [products, setProducts] = useState<SavedProduct[]>([]);
  const [selectedName, setSelectedName] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setProducts([]);
    setFailed(false);
    if (!visible) setSelectedName('');
    if (!visible || name.trim().length < 2 || name === selectedName) return;
    const timer = setTimeout(() => {
      findSavedProducts(name, currency)
        .then((result) => {
          if (active) setProducts(result);
        })
        .catch(() => {
          if (active) setFailed(true);
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [visible, name, currency, selectedName]);

  if (failed)
    return (
      <Text style={{ color: colors.textSecondary }}>{t('item.savedProductsUnavailable')}</Text>
    );
  if (!products.length) return null;
  return (
    <View className="mb-4">
      <Text className="mb-2" style={{ color: colors.textSecondary, fontFamily: 'Inter_500Medium' }}>
        {t('item.savedProducts')}
      </Text>
      {products.map((product) => (
        <Pressable
          key={product.name}
          accessibilityRole="button"
          accessibilityLabel={t('item.useProduct', { name: product.name })}
          onPress={() => {
            setSelectedName(product.name);
            setProducts([]);
            onSelect(product);
          }}
          className="py-3 border-b active:opacity-70"
          style={{ borderColor: colors.border, minHeight: 48 }}
        >
          <Text style={{ color: colors.text, fontFamily: 'Inter_500Medium' }}>{product.name}</Text>
          <Text style={{ color: colors.textSecondary, fontFamily: 'Inter_400Regular' }}>
            {t('item.lastUnitPrice', { price: formatPrice(product.unitPrice, currency) })}
            {product.categoryName ? ` · ${categoryLabel(product.categoryName, t)}` : ''}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
