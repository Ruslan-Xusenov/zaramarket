import { Ionicons } from '@expo/vector-icons';
import { BusinessType } from '../types/models';
import { ThemeColors } from '../theme/tokens';

export interface BusinessVisualMeta {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  tintBg: string;
  tintFg: string;
}

export function getBusinessVisual(
  type: BusinessType,
  colors: ThemeColors
): BusinessVisualMeta {
  switch (type) {
    case 'SHOP':
      return {
        label: 'Do‘kon',
        icon: 'bag-handle-outline',
        tintBg: colors.primarySoft,
        tintFg: colors.primary,
      };
    case 'CAFE':
      return {
        label: 'Kafe',
        icon: 'restaurant-outline',
        tintBg: colors.warningSoft,
        tintFg: colors.warning,
      };
    case 'SERVICE':
      return {
        label: 'Xizmat',
        icon: 'briefcase-outline',
        tintBg: colors.successSoft,
        tintFg: colors.success,
      };
  }
}

export function getPaymentMethodLabel(method: 'CASH' | 'CARD_ON_DELIVERY'): string {
  return method === 'CASH' ? 'Naqd pul orqali' : 'Karta orqali joyida';
}
