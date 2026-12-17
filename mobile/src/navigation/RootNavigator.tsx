import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  createNavigationContainerRef,
  NavigationContainer,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React, { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LiquidGlassTabBar } from '../components/LiquidGlassTabBar';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { subscribePushNotificationTaps } from '../services/pushService';
import { AdminBusinessesScreen } from '../screens/admin/AdminBusinessesScreen';
import { AdminCatalogScreen } from '../screens/admin/AdminCatalogScreen';
import { AdminDashboardScreen } from '../screens/admin/AdminDashboardScreen';
import { AdminDebtsScreen } from '../screens/admin/AdminDebtsScreen';
import { AdminPromoCodesScreen } from '../screens/admin/AdminPromoCodesScreen';
import { AdminPromotionsScreen } from '../screens/admin/AdminPromotionsScreen';
import { AdminServicesScreen } from '../screens/admin/AdminServicesScreen';
import { AdminSupportScreen } from '../screens/admin/AdminSupportScreen';
import { AuthScreen } from '../screens/auth/AuthScreen';
import { PartnerCatalogScreen } from '../screens/partner/PartnerCatalogScreen';
import { PartnerDashboardScreen } from '../screens/partner/PartnerDashboardScreen';
import { PartnerDebtHistoryScreen } from '../screens/partner/PartnerDebtHistoryScreen';
import { PartnerOrdersScreen } from '../screens/partner/PartnerOrdersScreen';
import { AddressesScreen } from '../screens/user/AddressesScreen';
import { BusinessDetailScreen } from '../screens/user/BusinessDetailScreen';
import { BusinessListScreen } from '../screens/user/BusinessListScreen';
import { CartCheckoutScreen } from '../screens/user/CartCheckoutScreen';
import { HomeScreen } from '../screens/user/HomeScreen';
import { OrderDetailScreen } from '../screens/user/OrderDetailScreen';
import { OrdersScreen } from '../screens/user/OrdersScreen';
import { ProfileScreen } from '../screens/user/ProfileScreen';
import { SupportScreen } from '../screens/user/SupportScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const navigationRef = createNavigationContainerRef<any>();

function useAndroidTabScreenOptions() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  return {
    headerShown: false,
    tabBarActiveTintColor: colors.primary,
    tabBarInactiveTintColor: colors.textSecondary,
    tabBarLabelStyle: { fontSize: 11, fontWeight: '600' as const },
    tabBarStyle: {
      backgroundColor: colors.surface,
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      height: 58 + Math.max(insets.bottom, 8),
      paddingBottom: Math.max(insets.bottom, 8),
      paddingTop: 6,
      elevation: 0,
    },
  };
}

function PartnerTabs() {
  const { t } = useLanguage();
  const androidOptions = useAndroidTabScreenOptions();
  const useGlassTabs = Platform.OS === 'ios' || Platform.OS === 'web';

  return (
    <Tab.Navigator
      screenOptions={useGlassTabs ? { headerShown: false } : androidOptions}
      tabBar={useGlassTabs ? (props) => <LiquidGlassTabBar {...props} /> : undefined}
    >
      <Tab.Screen
        name="PartnerDashboard"
        component={PartnerDashboardScreen}
        options={{
          tabBarLabel: t.tabs.dashboard,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="stats-chart-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="PartnerOrders"
        component={PartnerOrdersScreen}
        options={{
          tabBarLabel: t.tabs.orders,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="receipt-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="PartnerCatalog"
        component={PartnerCatalogScreen}
        options={{
          tabBarLabel: t.tabs.catalog,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="grid-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="PartnerProfile"
        component={ProfileScreen}
        options={{
          tabBarLabel: t.tabs.profile,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-outline" size={size} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

function AdminTabs() {
  const { t } = useLanguage();
  const androidOptions = useAndroidTabScreenOptions();
  const useGlassTabs = Platform.OS === 'ios' || Platform.OS === 'web';

  return (
    <Tab.Navigator
      screenOptions={useGlassTabs ? { headerShown: false } : androidOptions}
      tabBar={useGlassTabs ? (props) => <LiquidGlassTabBar {...props} /> : undefined}
    >
      <Tab.Screen
        name="AdminDashboard"
        component={AdminDashboardScreen}
        options={{
          tabBarLabel: t.tabs.dashboard,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="shield-checkmark-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="AdminBusinesses"
        component={AdminBusinessesScreen}
        options={{
          tabBarLabel: t.tabs.businesses,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="storefront-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="AdminServices"
        component={AdminServicesScreen}
        options={{
          tabBarLabel: t.tabs.services,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="cut-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="AdminDebts"
        component={AdminDebtsScreen}
        options={{
          tabBarLabel: t.tabs.debts,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="wallet-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="AdminProfile"
        component={ProfileScreen}
        options={{
          tabBarLabel: t.tabs.profile,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-outline" size={size} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const { user, isLoading } = useAuth();
  const { colors, navigationTheme } = useTheme();

  useEffect(() => {
    return subscribePushNotificationTaps((data) => {
      if (!navigationRef.isReady()) return;

      if (data.type === 'ORDER_STATUS' && data.orderId && (!user || user.role === 'USER')) {
        navigationRef.navigate('OrderDetail', { orderId: data.orderId });
      } else if (data.type === 'SUPPORT_REPLY' && (!user || user.role === 'USER')) {
        navigationRef.navigate('Support');
      } else if (
        data.type === 'NEW_ORDER' &&
        (user?.role === 'SELLER' || user?.role === 'CAFE')
      ) {
        navigationRef.navigate('PartnerMain', { screen: 'PartnerOrders' });
      }
    });
  }, [user]);

  if (isLoading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.background,
        }}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const stackScreenOptions = {
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.textPrimary,
    headerTitleStyle: { color: colors.textPrimary, fontWeight: '600' as const },
    headerShadowVisible: false,
    contentStyle: { backgroundColor: colors.background },
  };

  return (
    <NavigationContainer ref={navigationRef} theme={navigationTheme}>
      {user?.role === 'ADMIN' ? (
        <Stack.Navigator key="admin-stack" screenOptions={stackScreenOptions}>
          <Stack.Screen
            name="AdminMain"
            component={AdminTabs}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="AdminCatalog"
            component={AdminCatalogScreen}
            options={{ title: 'Katalog' }}
          />
          <Stack.Screen
            name="AdminPromotions"
            component={AdminPromotionsScreen}
            options={{ title: 'Yangiliklar va Aksiyalar' }}
          />
          <Stack.Screen
            name="AdminPromoCodes"
            component={AdminPromoCodesScreen}
            options={{ title: 'Promokodlar' }}
          />
          <Stack.Screen
            name="AdminSupport"
            component={AdminSupportScreen}
            options={{ title: 'Murojaatlar (Support)' }}
          />
        </Stack.Navigator>
      ) : user?.role === 'SELLER' || user?.role === 'CAFE' ? (
        <Stack.Navigator key="partner-stack" screenOptions={stackScreenOptions}>
          <Stack.Screen
            name="PartnerMain"
            component={PartnerTabs}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="PartnerDebtHistory"
            component={PartnerDebtHistoryScreen}
            options={{ title: 'Tizim qarzdorligi tarixi' }}
          />
          <Stack.Screen
            name="Support"
            component={SupportScreen}
            options={{ title: 'Qo‘llab-quvvatlash' }}
          />
        </Stack.Navigator>
      ) : (
        /* Yandex Go style clean User/Guest flow: Home -> top-left Menu (Profile), Catalog, Orders, Checkout */
        <Stack.Navigator key="customer-stack" screenOptions={stackScreenOptions}>
          <Stack.Screen
            name="HomeTab"
            component={HomeScreen}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="ProfileMenu"
            component={ProfileScreen}
            options={{
              headerShown: false,
              animation: 'slide_from_left',
            }}
          />
          <Stack.Screen
            name="Addresses"
            component={AddressesScreen}
            options={{ title: 'Manzillarim' }}
          />
          <Stack.Screen
            name="Support"
            component={SupportScreen}
            options={{ title: 'Qo‘llab-quvvatlash' }}
          />
          <Stack.Screen
            name="CatalogTab"
            component={BusinessListScreen}
            options={{ title: 'Katalog' }}
          />
          <Stack.Screen
            name="BusinessList"
            component={BusinessListScreen}
            options={({ route }: any) => ({
              title: route.params?.title || 'Katalog',
            })}
          />
          <Stack.Screen
            name="BusinessDetail"
            component={BusinessDetailScreen}
            options={{ title: 'Biznes' }}
          />
          <Stack.Screen
            name="CartCheckout"
            component={CartCheckoutScreen}
            options={{ title: 'Buyurtmani rasmiylashtirish' }}
          />
          <Stack.Screen
            name="OrdersTab"
            component={OrdersScreen}
            options={{ title: 'Buyurtmalar' }}
          />
          <Stack.Screen
            name="OrderDetail"
            component={OrderDetailScreen}
            options={{ title: 'Buyurtma holati' }}
          />
          <Stack.Screen
            name="AuthModal"
            component={AuthScreen}
            options={{
              presentation: 'modal',
              headerShown: false,
            }}
          />
        </Stack.Navigator>
      )}
    </NavigationContainer>
  );
}
