import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import {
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
import { componentSpecs, radius } from '../../theme/tokens';

const CUSTOMER_DEMO = {
  label: 'Mijoz hisobi bilan sinash',
  phone: '+998900000004',
  pass: 'User123!',
};

const BUSINESS_DEMOS = [
  {
    label: 'Do‘kon sotuvchisi (1%)',
    sub: '+998 90 000 00 02',
    phone: '+998900000002',
    pass: 'Seller123!',
    icon: 'bag-handle-outline' as const,
  },
  {
    label: 'Kafe boshqaruvchisi (10%)',
    sub: '+998 90 000 00 03',
    phone: '+998900000003',
    pass: 'Cafe123!',
    icon: 'restaurant-outline' as const,
  },
  {
    label: 'Super Admin',
    sub: '+998 90 000 00 01',
    phone: '+998900000001',
    pass: 'Admin123!',
    icon: 'shield-checkmark-outline' as const,
  },
];

export function AuthScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const intent: 'customer' | 'business' = route.params?.intent ?? 'customer';
  const isBusinessMode = intent === 'business';

  const { login, register } = useAuth();
  const { showToast } = useToast();
  const { colors } = useTheme();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('+998');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [allowDemo, setAllowDemo] = useState(false);
  const [demoExpanded, setDemoExpanded] = useState(false);

  useEffect(() => {
    void api
      .getDemoConfig()
      .then((res) => setAllowDemo(res.allowDemoShortcuts))
      .catch(() => setAllowDemo(false));
  }, []);

  const handleSuccessClose = () => {
    if (!isBusinessMode && navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  const handleSubmit = async () => {
    if (phone.trim().length < 9 || password.length < 6) {
      showToast('Telefon raqam va kamida 6 belgili parol kiriting', 'error');
      return;
    }

    setSubmitting(true);
    try {
      if (isBusinessMode || mode === 'login') {
        await login(phone.trim(), password);
      } else {
        if (fullName.trim().length < 2) {
          showToast('Ismingizni kiriting', 'error');
          setSubmitting(false);
          return;
        }
        await register({
          fullName: fullName.trim(),
          phone: phone.trim(),
          password,
        });
      }
      showToast('Muvaffaqiyatli kirdingiz', 'success');
      handleSuccessClose();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (demoPhone: string, demoPass: string) => {
    setPhone(demoPhone);
    setPassword(demoPass);
    setSubmitting(true);
    try {
      await login(demoPhone, demoPass);
      showToast('Tizimga kirdingiz', 'success');
      handleSuccessClose();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const inputWrapStyle = [
    styles.inputWrap,
    {
      backgroundColor: colors.surfaceSubtle,
    },
  ];

  return (
    <ScreenWrapper withKeyboard>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={[
            styles.closeBtn,
            { backgroundColor: colors.surfaceSubtle },
          ]}
          hitSlop={10}
        >
          <Ionicons name="close" size={20} color={colors.textPrimary} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.headerBlock}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            {isBusinessMode
              ? 'Biznes kabinetiga kirish'
              : mode === 'login'
                ? 'Hisobga kirish'
                : 'Ro‘yxatdan o‘tish'}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {isBusinessMode
              ? 'Do‘kon, kafe yoki admin hisobingiz ma’lumotlarini kiriting'
              : 'Buyurtmani rasmiylashtirish va kuzatish uchun hisobingizga kiring'}
          </Text>
        </View>

        {!isBusinessMode ? (
          <View
            style={[styles.segment, { backgroundColor: colors.surfaceSubtle }]}
          >
            <Pressable
              onPress={() => setMode('login')}
              style={[
                styles.segBtn,
                mode === 'login' && { backgroundColor: colors.surfaceElevated },
              ]}
            >
              <Text
                style={[
                  styles.segText,
                  {
                    color:
                      mode === 'login'
                        ? colors.textPrimary
                        : colors.textSecondary,
                    fontWeight: mode === 'login' ? '600' : '500',
                  },
                ]}
              >
                Kirish
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setMode('register')}
              style={[
                styles.segBtn,
                mode === 'register' && { backgroundColor: colors.surfaceElevated },
              ]}
            >
              <Text
                style={[
                  styles.segText,
                  {
                    color:
                      mode === 'register'
                        ? colors.textPrimary
                        : colors.textSecondary,
                    fontWeight: mode === 'register' ? '600' : '500',
                  },
                ]}
              >
                Ro‘yxatdan o‘tish
              </Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.form}>
          {!isBusinessMode && mode === 'register' ? (
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Ismingiz
              </Text>
              <View style={inputWrapStyle}>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Masalan: Sardor Karimov"
                  placeholderTextColor={colors.textTertiary}
                  style={[styles.input, { color: colors.textPrimary }]}
                />
              </View>
            </View>
          ) : null}

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              Telefon raqami
            </Text>
            <View style={inputWrapStyle}>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                placeholder="+998901234567"
                placeholderTextColor={colors.textTertiary}
                keyboardType="phone-pad"
                autoCapitalize="none"
                style={[styles.input, { color: colors.textPrimary }]}
              />
            </View>
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              Parol
            </Text>
            <View style={inputWrapStyle}>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Kamida 6 ta belgi"
                placeholderTextColor={colors.textTertiary}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                style={[styles.input, { color: colors.textPrimary }]}
              />
              <Pressable
                onPress={() => setShowPassword((v) => !v)}
                hitSlop={8}
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={18}
                  color={colors.textTertiary}
                />
              </Pressable>
            </View>
          </View>

          <PrimaryButton
            title={
              isBusinessMode || mode === 'login'
                ? 'Kirish'
                : 'Ro‘yxatdan o‘tish'
            }
            onPress={handleSubmit}
            loading={submitting}
            style={{ marginTop: 6 }}
          />
        </View>

        {allowDemo ? (
          <View style={styles.demoWrap}>
            <Pressable
              onPress={() => setDemoExpanded((v) => !v)}
              style={styles.demoToggle}
            >
              <Text
                style={[styles.demoToggleText, { color: colors.textTertiary }]}
              >
                Sinov hisobidan foydalanish
              </Text>
              <Ionicons
                name={demoExpanded ? 'chevron-up' : 'chevron-down'}
                size={14}
                color={colors.textTertiary}
              />
            </Pressable>

            {demoExpanded ? (
              <View
                style={[
                  styles.demoCard,
                  { backgroundColor: colors.surface },
                ]}
              >
                {!isBusinessMode ? (
                  <Pressable
                    onPress={() =>
                      void handleDemoLogin(
                        CUSTOMER_DEMO.phone,
                        CUSTOMER_DEMO.pass
                      )
                    }
                    disabled={submitting}
                    style={styles.demoRow}
                  >
                    <Ionicons
                      name="person-outline"
                      size={17}
                      color={colors.primary}
                    />
                    <Text
                      style={[
                        styles.demoLabel,
                        { color: colors.textPrimary, flex: 1 },
                      ]}
                    >
                      {CUSTOMER_DEMO.label}
                    </Text>
                    <Ionicons
                      name="arrow-forward"
                      size={16}
                      color={colors.textTertiary}
                    />
                  </Pressable>
                ) : (
                  BUSINESS_DEMOS.map((acc, idx) => (
                    <Pressable
                      key={acc.phone}
                      onPress={() => void handleDemoLogin(acc.phone, acc.pass)}
                      disabled={submitting}
                      style={[
                        styles.demoRow,
                        idx > 0 && {
                          borderTopWidth: StyleSheet.hairlineWidth,
                          borderTopColor: colors.border,
                        },
                      ]}
                    >
                      <Ionicons
                        name={acc.icon}
                        size={17}
                        color={colors.primary}
                      />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.demoLabel,
                            { color: colors.textPrimary },
                          ]}
                        >
                          {acc.label}
                        </Text>
                        <Text
                          style={[
                            styles.demoSub,
                            { color: colors.textTertiary },
                          ]}
                        >
                          {acc.sub}
                        </Text>
                      </View>
                      <Ionicons
                        name="arrow-forward"
                        size={16}
                        color={colors.textTertiary}
                      />
                    </Pressable>
                  ))
                )}
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  topBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    alignItems: 'flex-end',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 18,
  },
  headerBlock: { gap: 6 },
  title: { fontSize: 30, fontWeight: '700', letterSpacing: -0.7 },
  subtitle: { fontSize: 15, lineHeight: 21 },
  segment: {
    flexDirection: 'row',
    borderRadius: 10,
    borderCurve: 'continuous',
    padding: 3,
    gap: 2,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderCurve: 'continuous',
    alignItems: 'center',
  },
  segText: { fontSize: 13 },
  form: { gap: 14 },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '500' },
  inputWrap: {
    height: componentSpecs.inputHeight,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  input: { flex: 1, fontSize: 16, paddingVertical: 0 },
  demoWrap: { marginTop: 8, gap: 8 },
  demoToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
  },
  demoToggleText: { fontSize: 12, fontWeight: '500' },
  demoCard: {
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  demoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  demoLabel: { fontSize: 13, fontWeight: '600' },
  demoSub: { fontSize: 11 },
});
