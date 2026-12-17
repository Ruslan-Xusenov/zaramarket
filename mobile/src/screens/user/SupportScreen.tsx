import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ScreenWrapper } from '../../components/ScreenWrapper';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import { platformShadow, radius } from '../../theme/tokens';
import {
  SupportInfo,
  SupportTicket,
  SupportTicketStatus,
} from '../../types/models';
import { callPhoneNumber } from '../../utils/externalActions';

const STATUS_LABEL: Record<SupportTicketStatus, string> = {
  OPEN: 'Ko‘rib chiqilmoqda',
  REPLIED: 'Javob berildi',
  RESOLVED: 'Hal qilindi',
};

export function SupportScreen() {
  const route = useRoute<any>();
  const { user } = useAuth();
  const { colors } = useTheme();
  const { showToast } = useToast();

  const initialOrderId: string | undefined = route.params?.orderId;
  const initialOrderNum: string | undefined = route.params?.orderNumber;

  const [info, setInfo] = useState<SupportInfo | null>(null);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);

  const [contactPhone, setContactPhone] = useState(user?.phone ?? '+998');
  const [subject, setSubject] = useState(
    initialOrderNum ? `Buyurtma #${initialOrderNum} bo‘yicha` : ''
  );
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [infoRes, ticketsRes] = await Promise.all([
        api.getSupportInfo(),
        user
          ? api.getMySupportTickets().catch(() => ({ tickets: [] as SupportTicket[] }))
          : Promise.resolve({ tickets: [] as SupportTicket[] }),
      ]);
      setInfo(infoRes);
      setTickets(ticketsRes.tickets);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  const handleSubmit = async () => {
    if (contactPhone.trim().length < 7) {
      showToast('Telefon raqamingizni kiriting', 'error');
      return;
    }
    if (subject.trim().length < 2 || message.trim().length < 5) {
      showToast('Mavzu va murojaat matnini kiriting', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.submitSupportTicket({
        orderId: initialOrderId ?? null,
        contactPhone: contactPhone.trim(),
        subject: subject.trim(),
        message: message.trim(),
      });
      setMessage('');
      if (!initialOrderNum) setSubject('');
      setTickets((prev) => [res.ticket, ...prev]);
      showToast('Murojaatingiz adminga yuborildi', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenTelegram = async () => {
    if (!info?.telegramUrl) return;
    try {
      await Linking.openURL(info.telegramUrl);
    } catch {
      showToast(`Telegram: ${info.telegramHandle}`, 'info');
    }
  };

  const cardStyle = [
    styles.card,
    { backgroundColor: colors.surface },
    platformShadow(1),
  ];

  const inputStyle = [
    styles.input,
    {
      backgroundColor: colors.surfaceSubtle,
      color: colors.textPrimary,
    },
  ];

  if (loading && !info) {
    return (
      <ScreenWrapper edges={['left', 'right', 'bottom']}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </ScreenWrapper>
    );
  }

  return (
    <ScreenWrapper edges={['left', 'right', 'bottom']} withKeyboard>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={cardStyle}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Tezkor bog‘lanish
          </Text>
          <Text style={[styles.muted, { color: colors.textSecondary }]}>
            Ish vaqti: {info?.workingHours ?? 'Har kuni 09:00 – 23:00'}
          </Text>
          <View style={styles.quickRow}>
            <Pressable
              onPress={() => void callPhoneNumber(info?.phone ?? '')}
              style={[styles.quickBtn, { backgroundColor: colors.primarySoft }]}
            >
              <Ionicons name="call-outline" size={16} color={colors.primary} />
              <Text style={[styles.quickBtnText, { color: colors.primary }]}>
                Qo‘ng‘iroq qilish
              </Text>
            </Pressable>

            <Pressable
              onPress={() => void handleOpenTelegram()}
              style={[styles.quickBtn, { backgroundColor: colors.surfaceSubtle }]}
            >
              <Ionicons
                name="paper-plane-outline"
                size={16}
                color={colors.textPrimary}
              />
              <Text
                style={[styles.quickBtnText, { color: colors.textPrimary }]}
              >
                Telegram {info?.telegramHandle ?? ''}
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={cardStyle}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Murojaat yuborish
          </Text>
          <TextInput
            value={contactPhone}
            onChangeText={setContactPhone}
            keyboardType="phone-pad"
            placeholder="Telefon (+998...)"
            placeholderTextColor={colors.textTertiary}
            style={inputStyle}
          />
          <TextInput
            value={subject}
            onChangeText={setSubject}
            placeholder="Mavzu (masalan: Buyurtma yetkazilishi)"
            placeholderTextColor={colors.textTertiary}
            style={inputStyle}
          />
          <TextInput
            value={message}
            onChangeText={setMessage}
            placeholder="Savolingiz yoki muammoni batafsil yozing..."
            placeholderTextColor={colors.textTertiary}
            multiline
            style={[inputStyle, styles.textArea]}
          />
          <PrimaryButton
            title="Adminga yuborish"
            icon="send-outline"
            onPress={() => void handleSubmit()}
            loading={submitting}
          />
        </View>

        {tickets.length > 0 ? (
          <View style={styles.historyWrap}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Mening murojaatlarim ({tickets.length})
            </Text>
            {tickets.map((t) => {
              const badgeColor =
                t.status === 'RESOLVED'
                  ? { bg: colors.successSoft, fg: colors.success }
                  : t.status === 'REPLIED'
                    ? { bg: colors.primarySoft, fg: colors.primary }
                    : { bg: colors.warningSoft, fg: colors.warning };

              return (
                <View key={t.id} style={cardStyle}>
                  <View style={styles.ticketHeader}>
                    <Text
                      style={[
                        styles.ticketSubject,
                        { color: colors.textPrimary },
                      ]}
                    >
                      {t.subject}
                    </Text>
                    <View
                      style={[
                        styles.statusBadge,
                        { backgroundColor: badgeColor.bg },
                      ]}
                    >
                      <Text
                        style={[styles.statusText, { color: badgeColor.fg }]}
                      >
                        {STATUS_LABEL[t.status]}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.muted, { color: colors.textSecondary }]}>
                    {t.message}
                  </Text>
                  {t.adminReply ? (
                    <View
                      style={[
                        styles.replyBox,
                        { backgroundColor: colors.primarySoft },
                      ]}
                    >
                      <Text
                        style={[styles.replyLabel, { color: colors.primary }]}
                      >
                        Admin javobi:
                      </Text>
                      <Text
                        style={[
                          styles.replyBody,
                          { color: colors.textPrimary },
                        ]}
                      >
                        {t.adminReply}
                      </Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}
      </ScrollView>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: 16, gap: 12, paddingBottom: 32 },
  card: {
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 16,
    gap: 10,
  },
  sectionTitle: { fontSize: 17, fontWeight: '700', letterSpacing: -0.3 },
  muted: { fontSize: 14, lineHeight: 20 },
  quickRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  quickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.pill,
  },
  quickBtnText: { fontSize: 13, fontWeight: '600' },
  input: {
    height: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 13,
    fontSize: 15,
  },
  textArea: {
    height: 88,
    paddingTop: 10,
    textAlignVertical: 'top',
  },
  historyWrap: { gap: 10, marginTop: 4 },
  ticketHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  ticketSubject: { flex: 1, fontSize: 14, fontWeight: '700' },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  statusText: { fontSize: 11, fontWeight: '600' },
  replyBox: { borderRadius: radius.md, padding: 10, gap: 3 },
  replyLabel: { fontSize: 11, fontWeight: '700' },
  replyBody: { fontSize: 13, lineHeight: 18 },
});
