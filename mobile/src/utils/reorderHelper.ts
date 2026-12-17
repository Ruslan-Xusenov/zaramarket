import { api } from '../services/api';
import { Business, CatalogItem, Order } from '../types/models';
import { confirmAction } from './confirmAction';

export interface ReorderDependencies {
  cartBusiness: Business | null;
  replaceCartItems: (
    business: Business,
    nextEntries: Array<{ item: CatalogItem; quantity: number }>
  ) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onSuccess: () => void;
}

/**
 * Fetch the live business & catalog items and populate the cart for 1-tap reorder.
 */
export async function reorderOrderIntoCart(
  order: Order,
  deps: ReorderDependencies
): Promise<void> {
  const detail = await api.getBusinessDetail(order.businessId);
  if (!detail.business.isOpen) {
    deps.showToast(`${detail.business.name} hozir yopiq`, 'error');
    return;
  }

  const catalogById = new Map(detail.items.map((item) => [item.id, item]));
  const matchedEntries: Array<{ item: CatalogItem; quantity: number }> = [];
  let skippedCount = 0;

  for (const orderItem of order.items) {
    const liveItem = orderItem.catalogItemId
      ? catalogById.get(orderItem.catalogItemId)
      : undefined;
    if (liveItem && liveItem.isAvailable) {
      matchedEntries.push({ item: liveItem, quantity: orderItem.quantity });
    } else {
      skippedCount += 1;
    }
  }

  if (matchedEntries.length === 0) {
    deps.showToast('Ushbu buyurtmadagi bandlar hozir mavjud emas', 'error');
    return;
  }

  const applyReplace = () => {
    deps.replaceCartItems(detail.business, matchedEntries);
    if (skippedCount > 0) {
      deps.showToast(
        `${skippedCount} ta band mavjud bo‘lmagani uchun o‘tkazib yuborildi`,
        'info'
      );
    } else {
      deps.showToast('Savat qayta to‘ldirildi', 'success');
    }
    deps.onSuccess();
  };

  if (deps.cartBusiness && deps.cartBusiness.id !== detail.business.id) {
    confirmAction({
      title: 'Savatni almashtirasizmi?',
      message: `Savatda "${deps.cartBusiness.name}" buyurtmasi bor. Uni tozalab "${detail.business.name}" buyurtmasini qaytarasizmi?`,
      confirmText: 'Ha, takrorlash',
      onConfirm: applyReplace,
    });
    return;
  }

  applyReplace();
}
