import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { resolveMediaUrl } from '../config/apiConfig';
import { useTheme } from '../context/ThemeContext';
import { api } from '../services/api';
import { ApiError, UploadableImageFile } from '../services/apiClient';
import { radius, typography } from '../theme/tokens';

const MAX_CLIENT_BYTES = 5 * 1024 * 1024;

interface ImagePickerFieldProps {
  label?: string;
  value?: string | null;
  onChange: (imageUrl: string | null) => void;
  onUploadingChange?: (uploading: boolean) => void;
  scope: 'partner' | 'admin';
  aspect?: [number, number];
  placeholderIcon?: keyof typeof Ionicons.glyphMap;
}

function buildUploadFile(asset: ImagePicker.ImagePickerAsset): UploadableImageFile {
  const rawName = asset.fileName?.trim() || asset.uri.split('/').pop() || 'photo.jpg';
  const extMatch = rawName.match(/\.(png|webp|gif|jpe?g)$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
  const inferredMime =
    ext === 'png'
      ? 'image/png'
      : ext === 'webp'
      ? 'image/webp'
      : ext === 'gif'
      ? 'image/gif'
      : 'image/jpeg';

  return {
    uri: asset.uri,
    name: extMatch ? rawName : `photo.${ext}`,
    type: asset.mimeType || inferredMime,
  };
}

export function ImagePickerField({
  label = 'Rasm',
  value,
  onChange,
  onUploadingChange,
  scope,
  aspect = [4, 3],
  placeholderIcon = 'image-outline',
}: ImagePickerFieldProps) {
  const { colors, isDark } = useTheme();
  const [uploading, setUploading] = useState(false);
  const [localPreviewUri, setLocalPreviewUri] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);

  const serverUri = resolveMediaUrl(value);
  const displayUri = localPreviewUri ?? serverUri;

  useEffect(() => {
    setPreviewFailed(false);
  }, [displayUri]);

  function setBusy(next: boolean) {
    setUploading(next);
    onUploadingChange?.(next);
  }

  async function processAsset(asset: ImagePicker.ImagePickerAsset) {
    if (asset.fileSize && asset.fileSize > MAX_CLIENT_BYTES) {
      const msg = 'Rasm hajmi 5 MB dan oshmasligi kerak. Boshqa rasm tanlang.';
      setErrorMsg(msg);
      Alert.alert('Fayl juda katta', msg);
      return;
    }

    setErrorMsg(null);
    setLocalPreviewUri(asset.uri);
    setBusy(true);
    try {
      const input = {
        base64: asset.base64 ?? null,
        file: buildUploadFile(asset),
      };
      const res =
        scope === 'admin'
          ? await api.uploadAdminImage(input)
          : await api.uploadPartnerImage(input);
      setLocalPreviewUri(null);
      onChange(res.imageUrl);
    } catch (err) {
      setLocalPreviewUri(null);
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Rasmni serverga yuklab bo‘lmadi. Ulanishni tekshiring.';
      setErrorMsg(msg);
      Alert.alert('Yuklash xatosi', msg);
    } finally {
      setBusy(false);
    }
  }

  const pickerOptions: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: Platform.OS === 'ios',
    aspect,
    quality: 0.72,
    base64: true,
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  };

  async function pickFromLibrary() {
    if (uploading) return;
    setErrorMsg(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      const msg = 'Galereyadan rasm tanlash uchun ilovaga ruxsat bering.';
      setErrorMsg(msg);
      Alert.alert('Ruxsat kerak', msg);
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync(pickerOptions);
    if (!result.canceled && result.assets[0]) {
      await processAsset(result.assets[0]);
    }
  }

  async function takePhoto() {
    if (uploading) return;
    setErrorMsg(null);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      const msg = 'Kamera orqali rasm olish uchun ruxsat bering.';
      setErrorMsg(msg);
      Alert.alert('Ruxsat kerak', msg);
      return;
    }

    const result = await ImagePicker.launchCameraAsync(pickerOptions);
    if (!result.canceled && result.assets[0]) {
      await processAsset(result.assets[0]);
    }
  }

  return (
    <View style={styles.container}>
      {label ? (
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          {label}
        </Text>
      ) : null}

      <View
        style={[
          styles.row,
          {
            backgroundColor: colors.tileBg,
            borderColor: errorMsg ? colors.danger : colors.border,
          },
        ]}
      >
        <Pressable
          onPress={pickFromLibrary}
          disabled={uploading}
          style={[
            styles.previewBox,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          {displayUri && !previewFailed ? (
            <Image
              key={displayUri}
              source={{ uri: displayUri }}
              style={styles.previewImg}
              resizeMode="cover"
              onError={() => setPreviewFailed(true)}
            />
          ) : (
            <Ionicons
              name={placeholderIcon}
              size={24}
              color={colors.textTertiary}
            />
          )}
          {uploading ? (
            <View
              style={[
                styles.loadingOverlay,
                { backgroundColor: colors.overlayBg },
              ]}
            >
              <ActivityIndicator size="small" color="#FFFFFF" />
            </View>
          ) : null}
        </Pressable>

        <View style={styles.actions}>
          <Text
            style={[
              styles.hintText,
              {
                color: errorMsg
                  ? colors.danger
                  : serverUri
                    ? colors.success
                    : colors.textSecondary,
              },
            ]}
            numberOfLines={2}
          >
            {uploading
              ? 'Rasm serverga yuklanmoqda...'
              : errorMsg
                ? errorMsg
                : serverUri
                  ? 'Rasm serverga yuklandi'
                  : 'Galereya yoki kameradan rasm tanlang'}
          </Text>

          <View style={styles.btnGroup}>
            <Pressable
              onPress={pickFromLibrary}
              disabled={uploading}
              android_ripple={{
                color: isDark
                  ? 'rgba(255,255,255,0.08)'
                  : 'rgba(15,23,42,0.06)',
              }}
              style={({ pressed }) => [
                styles.actionBtn,
                { backgroundColor: colors.primarySoft },
                pressed && Platform.OS === 'ios' && { opacity: 0.8 },
              ]}
            >
              <Ionicons name="images-outline" size={14} color={colors.primary} />
              <Text style={[styles.actionBtnText, { color: colors.primary }]}>
                Galereya
              </Text>
            </Pressable>

            <Pressable
              onPress={takePhoto}
              disabled={uploading}
              android_ripple={{
                color: isDark
                  ? 'rgba(255,255,255,0.08)'
                  : 'rgba(15,23,42,0.06)',
              }}
              style={({ pressed }) => [
                styles.actionBtn,
                {
                  backgroundColor: colors.surfaceSubtle,
                },
                pressed && Platform.OS === 'ios' && { opacity: 0.8 },
              ]}
            >
              <Ionicons
                name="camera-outline"
                size={14}
                color={colors.textPrimary}
              />
              <Text style={[styles.actionBtnText, { color: colors.textPrimary }]}>
                Kamera
              </Text>
            </Pressable>

            {value ? (
              <Pressable
                onPress={() => {
                  setLocalPreviewUri(null);
                  setErrorMsg(null);
                  onChange(null);
                }}
                disabled={uploading}
                style={({ pressed }) => [
                  styles.removeBtn,
                  { backgroundColor: colors.dangerSoft },
                  pressed && Platform.OS === 'ios' && { opacity: 0.8 },
                ]}
              >
                <Ionicons name="trash-outline" size={14} color={colors.danger} />
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
  },
  label: {
    ...typography.caption,
    fontWeight: '600',
    marginBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderCurve: 'continuous',
    padding: 12,
    gap: 12,
  },
  previewBox: {
    width: 68,
    height: 68,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  previewImg: {
    width: 68,
    height: 68,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    flex: 1,
    gap: 8,
  },
  hintText: {
    ...typography.caption,
  },
  btnGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.sm,
  },
  actionBtnText: {
    ...typography.caption,
    fontWeight: '600',
  },
  removeBtn: {
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
