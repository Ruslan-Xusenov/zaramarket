import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { radius } from '../theme/tokens';
import { BusinessType, OrderStatus } from '../types/models';

const STEPS: Array<{
  key: Exclude<OrderStatus, 'CANCELLED'>;
  labelByType: Record<BusinessType, string>;
}> = [
  {
    key: 'PENDING',
    labelByType: {
      SHOP: 'Buyurtma yuborildi',
      CAFE: 'Buyurtma yuborildi',
      SERVICE: 'So‘rov yuborildi',
    },
  },
  {
    key: 'ACCEPTED',
    labelByType: {
      SHOP: 'Do‘kon qabul qildi',
      CAFE: 'Kafe qabul qildi',
      SERVICE: 'Tasdiqlandi',
    },
  },
  {
    key: 'PREPARING',
    labelByType: {
      SHOP: 'Yig‘ilmoqda',
      CAFE: 'Tayyorlanmoqda',
      SERVICE: 'Jarayonda',
    },
  },
  {
    key: 'DELIVERING',
    labelByType: {
      SHOP: 'Yetkazib berilmoqda',
      CAFE: 'Yetkazib berilmoqda',
      SERVICE: 'Xizmat ko‘rsatilmoqda',
    },
  },
  {
    key: 'COMPLETED',
    labelByType: {
      SHOP: 'Yakunlandi',
      CAFE: 'Yakunlandi',
      SERVICE: 'Yakunlandi',
    },
  },
];

export function OrderStatusStepper({
  status,
  businessType,
}: {
  status: OrderStatus;
  businessType: BusinessType;
}) {
  const { colors } = useTheme();

  if (status === 'CANCELLED') {
    return (
      <View
        style={[
          styles.cancelledBox,
          { backgroundColor: colors.dangerSoft },
        ]}
      >
        <Ionicons name="close-circle-outline" size={20} color={colors.danger} />
        <Text style={[styles.cancelledText, { color: colors.danger }]}>
          Buyurtma bekor qilingan
        </Text>
      </View>
    );
  }

  const activeIdx = STEPS.findIndex((s) => s.key === status);

  return (
    <View style={styles.container}>
      {STEPS.map((step, index) => {
        const done = index <= activeIdx;
        const isCurrent = index === activeIdx;
        return (
          <View key={step.key} style={styles.stepRow}>
            <View style={styles.railCol}>
              <View
                style={[
                  styles.dot,
                  done
                    ? {
                        backgroundColor: isCurrent
                          ? colors.primary
                          : colors.success,
                      }
                    : {
                        backgroundColor: colors.surfaceSubtle,
                        borderWidth: 1,
                        borderColor: colors.border,
                      },
                ]}
              >
                {done ? (
                  <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                ) : null}
              </View>
              {index < STEPS.length - 1 ? (
                <View
                  style={[
                    styles.line,
                    {
                      backgroundColor:
                        index < activeIdx ? colors.success : colors.border,
                    },
                  ]}
                />
              ) : null}
            </View>
            <View style={styles.labelCol}>
              <Text
                style={[
                  styles.label,
                  {
                    color: done ? colors.textPrimary : colors.textTertiary,
                    fontWeight: isCurrent ? '700' : done ? '600' : '400',
                  },
                ]}
              >
                {step.labelByType[businessType]}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingVertical: 6 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', minHeight: 34 },
  railCol: { alignItems: 'center', width: 26 },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: { width: 2, flex: 1, minHeight: 16 },
  labelCol: { flex: 1, paddingLeft: 10, paddingTop: 1, paddingBottom: 12 },
  label: { fontSize: 14 },
  cancelledBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: radius.md,
    borderCurve: 'continuous',
  },
  cancelledText: { fontWeight: '600', fontSize: 14 },
});
