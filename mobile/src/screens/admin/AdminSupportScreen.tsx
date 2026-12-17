import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { EmptyState } from '../../components/EmptyState';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ScreenWrapper } from '../../components/ScreenWrapper';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import { platformShadow, radius } from '../../theme/tokens';
import { SupportTicket, SupportTicketStatus } from '../../types/models';

const STATUS_OPTS: Array<{ key: SupportTicketStatus; label: string }> = [
  { key: 'OPEN', label: 'Ochiq' },
  { key: 'REPLIED', label: 'Javob berildi' },
  { key: 'RESOLVED', label: 'Hal qilindi' },
];

export function AdminSupportScreen() {
  const { colors } = useTheme();
  const { showToast } = useToast();

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<SupportTicket | null>(null);
  const [replyText, setReplyText] = useState('');
  const [status, setStatus] = useState<SupportTicketStatus>('REPLIED');
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const res = await api.getAdminSupportTickets();
      setTickets(res.tickets);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll])
  );

  const openReply = (item: SupportTicket) => {
    setEditing(item);
    setReplyText(item.adminReply);
    setStatus(item.status === 'OPEN' ? 'REPLIED' : item.status);
  };

  const handleSave = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await api.updateAdminSupportTicket(editing.id, {
        status,
        adminReply: replyText.trim(),
      });
      setEditing(null);
      showToast('Murojaat yangilandi', 'success');
      await loadAll();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenWrapper edges={['left', 'right', 'bottom']}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={tickets}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => {
            const badge =
              item.status === 'RESOLVED'
                ? { bg: colors.successSoft, fg: colors.success }
                : item.status === 'REPLIED'
                  ? { bg: colors.primarySoft, fg: colors.primary }
                  : { bg: colors.warningSoft, fg: colors.warning };

            return (
              <Pressable
                onPress={() => openReply(item)}
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                  platformShadow(1),
                ]}
              >
                <View style={styles.cardTop}>
                  <Text
                    style={[styles.subject, { color: colors.textPrimary }]}
                    numberOfLines={1}
                  >
                    {item.subject}
                  </Text>
                  <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.badgeText, { color: badge.fg }]}>
                      {STATUS_OPTS.find((s) => s.key === item.status)?.label}
                    </Text>
                  </View>
                </View>

                <Text style={[styles.meta, { color: colors.textSecondary }]}>
                  {item.senderName} · {item.contactPhone}
                  {item.orderNumber ? ` · #${item.orderNumber}` : ''}
                </Text>
                <Text style={[styles.body, { color: colors.textPrimary }]}>
                  {item.message}
                </Text>
                {item.adminReply ? (
                  <Text
                    style={[styles.replyPreview, { color: colors.primary }]}
                  >
                    Javob: {item.adminReply}
                  </Text>
                ) : null}
              </Pressable>
            );
          }}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <EmptyState
              icon="chatbubbles-outline"
              title="Murojaatlar yo‘q"
              subtitle="Mijozlar yuborgan savol va murojaatlar shu yerda ko‘rinadi"
            />
          }
        />
      )}

      <Modal visible={Boolean(editing)} animationType="slide" transparent>
        <View
          style={[styles.modalOverlay, { backgroundColor: colors.overlayBg }]}
        >
          <View
            style={[styles.modalCard, { backgroundColor: colors.surface }]}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              {editing?.subject}
            </Text>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              {editing?.senderName} ({editing?.contactPhone})
            </Text>

            <View style={styles.statusRow}>
              {STATUS_OPTS.map((opt) => {
                const active = status === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => setStatus(opt.key)}
                    style={[
                      styles.statusChip,
                      {
                        backgroundColor: active
                          ? colors.activeChipBg
                          : colors.background,
                        borderColor: active
                          ? colors.activeChipBg
                          : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusChipText,
                        {
                          color: active
                            ? colors.activeChipText
                            : colors.textPrimary,
                        },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={replyText}
              onChangeText={setReplyText}
              placeholder="Mijozga javob yozing..."
              placeholderTextColor={colors.textTertiary}
              multiline
              style={[
                styles.replyInput,
                {
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                  color: colors.textPrimary,
                },
              ]}
            />

            <View style={styles.modalActions}>
              <PrimaryButton
                title="Bekor qilish"
                variant="outline"
                onPress={() => setEditing(null)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title="Yuborish"
                onPress={() => void handleSave()}
                loading={saving}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 16, gap: 12, paddingBottom: 32 },
  card: {
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 16,
    gap: 6,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  subject: { flex: 1, fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  badgeText: { fontSize: 11, fontWeight: '600' },
  meta: { fontSize: 12 },
  body: { fontSize: 14, lineHeight: 20 },
  replyPreview: { fontSize: 13, fontWeight: '600', marginTop: 2 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end' },
  modalCard: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    gap: 12,
  },
  modalTitle: { fontSize: 19, fontWeight: '700', letterSpacing: -0.3 },
  statusRow: { flexDirection: 'row', gap: 6 },
  statusChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  statusChipText: { fontSize: 12, fontWeight: '600' },
  replyInput: {
    minHeight: 88,
    borderRadius: 12,
    borderCurve: 'continuous',
    padding: 12,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  modalActions: { flexDirection: 'row', gap: 10 },
});
