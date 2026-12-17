import { Alert, Linking, Platform, Share } from 'react-native';

function showActionError(title: string, message: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
    window.alert(`${title}\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

/**
 * Dial a business or customer phone number using the OS dialer.
 */
export async function callPhoneNumber(phone: string): Promise<void> {
  const sanitized = phone.replace(/[^\d+]/g, '');
  if (!sanitized) {
    showActionError('Telefon raqami topilmadi', 'Ushbu biznes uchun telefon raqami kiritilmagan.');
    return;
  }
  const url = `tel:${sanitized}`;
  try {
    const supported = await Linking.canOpenURL(url);
    if (!supported && Platform.OS !== 'web') {
      showActionError('Qo‘ng‘iroq imkonsiz', `Raqam: ${phone}`);
      return;
    }
    await Linking.openURL(url);
  } catch {
    showActionError('Qo‘ng‘iroqni ochib bo‘lmadi', `Raqam: ${phone}`);
  }
}

/**
 * Open a street address in the platform's default Maps app (or Google Maps on Web).
 */
export async function openInMaps(address: string, label?: string): Promise<void> {
  const rawQuery = [label, address].filter(Boolean).join(', ').trim();
  if (!rawQuery) {
    showActionError('Manzil kiritilmagan', 'Xaritada ko‘rish uchun manzil mavjud emas.');
    return;
  }
  const encoded = encodeURIComponent(rawQuery);
  const url =
    Platform.OS === 'ios'
      ? `http://maps.apple.com/?q=${encoded}`
      : Platform.OS === 'android'
        ? `geo:0,0?q=${encoded}`
        : `https://www.google.com/maps/search/?api=1&query=${encoded}`;

  try {
    await Linking.openURL(url);
  } catch {
    try {
      await Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encoded}`);
    } catch {
      showActionError('Xaritani ochib bo‘lmadi', address);
    }
  }
}

/**
 * Share a business profile link/details through the native OS share sheet.
 */
export async function shareBusiness(input: {
  name: string;
  description?: string;
  address?: string;
  phone?: string;
}): Promise<void> {
  const lines = [
    `${input.name} — ZaraMarket`,
    input.description?.trim() ? input.description.trim() : null,
    input.address?.trim() ? `Manzil: ${input.address.trim()}` : null,
    input.phone?.trim() ? `Telefon: ${input.phone.trim()}` : null,
  ].filter(Boolean);

  try {
    await Share.share({
      title: input.name,
      message: lines.join('\n'),
    });
  } catch {
    // Ignore user-dismissed share sheet errors
  }
}
