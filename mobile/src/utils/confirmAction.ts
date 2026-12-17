import { Alert, Platform } from 'react-native';

export function confirmAction(options: {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
}): void {
  const {
    title,
    message,
    confirmText = 'Tasdiqlash',
    cancelText = 'Bekor qilish',
    destructive = true,
    onConfirm,
  } = options;

  if (Platform.OS === 'web') {
    const confirmed =
      typeof globalThis.confirm === 'function'
        ? globalThis.confirm(`${title}\n\n${message}`)
        : true;
    if (confirmed) {
      void onConfirm();
    }
    return;
  }

  Alert.alert(title, message, [
    { text: cancelText, style: 'cancel' },
    {
      text: confirmText,
      style: destructive ? 'destructive' : 'default',
      onPress: () => {
        void onConfirm();
      },
    },
  ]);
}
