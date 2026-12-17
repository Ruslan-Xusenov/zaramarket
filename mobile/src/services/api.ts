import {
  AdminOverviewResponse,
  AuthResponse,
  Business,
  BusinessReview,
  BusinessType,
  CatalogItem,
  DebtLedgerEntry,
  DiscountType,
  Order,
  OrderStatus,
  PartnerDashboardResponse,
  PaymentMethod,
  PromoCodeDto,
  Promotion,
  PromotionKind,
  PromotionTone,
  PromoValidationResult,
  ServiceCategory,
  SupportInfo,
  SupportTicket,
  SupportTicketStatus,
  SystemDebtSummary,
  User,
  UserAddress,
  UserRole,
} from '../types/models';
import { apiRequest, apiUploadImage, UploadImageInput } from './apiClient';

export const api = {
  // --- Auth ---
  register(payload: {
    fullName: string;
    phone: string;
    email?: string;
    password: string;
  }) {
    return apiRequest<AuthResponse>('/auth/register', {
      method: 'POST',
      body: payload,
      auth: false,
    });
  },

  login(payload: { phone: string; password: string }) {
    return apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: payload,
      auth: false,
    });
  },

  logout(refreshToken: string) {
    return apiRequest<{ ok: boolean }>('/auth/logout', {
      method: 'POST',
      body: { refreshToken },
      auth: false,
    });
  },

  deleteAccount(password: string) {
    return apiRequest<{ ok: boolean; mode: 'deleted' | 'anonymized' }>(
      '/auth/me',
      {
        method: 'DELETE',
        body: { password },
      }
    );
  },

  getMe() {
    return apiRequest<{
      user: User;
      partnerOverview: PartnerDashboardResponse | null;
    }>('/auth/me');
  },

  getDemoConfig() {
    return apiRequest<{ allowDemoShortcuts: boolean }>('/auth/demo-config', {
      auth: false,
    });
  },

  // --- Discovery (Public) ---
  getHomeFeed() {
    return apiRequest<{
      promotions: Promotion[];
      featuredBusinesses: Business[];
      serviceCategories: ServiceCategory[];
      shops: Business[];
      cafes: Business[];
      services: Business[];
    }>('/discovery/home', { auth: false });
  },

  getBusinesses(params?: {
    type?: BusinessType;
    serviceCategoryId?: string;
    search?: string;
  }) {
    const query = new URLSearchParams();
    if (params?.type) query.set('type', params.type);
    if (params?.serviceCategoryId)
      query.set('serviceCategoryId', params.serviceCategoryId);
    if (params?.search) query.set('search', params.search);
    const qs = query.toString();
    return apiRequest<{ businesses: Business[] }>(
      `/discovery/businesses${qs ? `?${qs}` : ''}`,
      { auth: false }
    );
  },

  getBusinessDetail(businessId: string) {
    return apiRequest<{
      business: Business;
      items: CatalogItem[];
      reviews: BusinessReview[];
    }>(`/discovery/businesses/${businessId}`, { auth: false });
  },

  validatePromoCode(code: string, subtotal: number) {
    return apiRequest<PromoValidationResult>('/discovery/promo-codes/validate', {
      method: 'POST',
      auth: false,
      body: { code, subtotal },
    });
  },

  searchPlatform(q: string) {
    return apiRequest<{
      businesses: Business[];
      items: Array<
        CatalogItem & { businessName: string; businessType: BusinessType }
      >;
    }>(`/discovery/search?q=${encodeURIComponent(q)}`, { auth: false });
  },

  // --- Customer Orders ---
  getMyOrders() {
    return apiRequest<{ orders: Order[] }>('/orders');
  },

  createOrder(payload: {
    businessId: string;
    items: Array<{ catalogItemId: string; quantity: number }>;
    deliveryAddress: string;
    customerPhone?: string;
    scheduledFor?: string;
    paymentMethod: PaymentMethod;
    promoCode?: string;
    note?: string;
  }) {
    return apiRequest<{ order: Order }>('/orders', {
      method: 'POST',
      body: payload,
    });
  },

  getOrderById(orderId: string) {
    return apiRequest<{ order: Order }>(`/orders/${orderId}`);
  },

  cancelOrder(orderId: string, reason?: string) {
    return apiRequest<{ order: Order }>(`/orders/${orderId}/cancel`, {
      method: 'POST',
      body: { reason },
    });
  },

  submitOrderReview(
    orderId: string,
    payload: { rating: number; comment: string }
  ) {
    return apiRequest<{ order: Order }>(`/orders/${orderId}/review`, {
      method: 'POST',
      body: payload,
    });
  },

  // --- Partner (Seller & Cafe) ---
  getPartnerDashboard(businessId?: string) {
    const qs = businessId ? `?businessId=${encodeURIComponent(businessId)}` : '';
    return apiRequest<PartnerDashboardResponse>(`/partner/dashboard${qs}`);
  },

  getPartnerDebt(businessId: string) {
    return apiRequest<{
      summary: SystemDebtSummary;
      ledger: DebtLedgerEntry[];
    }>(`/partner/businesses/${businessId}/debt`);
  },

  uploadPartnerImage(input: UploadImageInput) {
    return apiUploadImage<{ filename: string; imageUrl: string }>(
      '/partner/upload',
      input
    );
  },

  updatePartnerBusiness(
    businessId: string,
    payload: Partial<{
      description: string;
      address: string;
      phone: string;
      imageUrl: string | null;
      telegramChatId: string | null;
      isOpen: boolean;
    }>
  ) {
    return apiRequest<{ business: Business }>(
      `/partner/businesses/${businessId}`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },

  toggleBusinessOpen(businessId: string, isOpen: boolean) {
    return apiRequest<{ business: Business }>(
      `/partner/businesses/${businessId}/open`,
      {
        method: 'PATCH',
        body: { isOpen },
      }
    );
  },

  getPartnerOrders(businessId: string, status?: OrderStatus) {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<{ orders: Order[] }>(
      `/partner/businesses/${businessId}/orders${qs}`
    );
  },

  transitionPartnerOrder(
    orderId: string,
    status: OrderStatus,
    cancelReason?: string
  ) {
    return apiRequest<{ order: Order }>(`/partner/orders/${orderId}/status`, {
      method: 'PATCH',
      body: { status, cancelReason },
    });
  },

  getPartnerCatalog(businessId: string) {
    return apiRequest<{ items: CatalogItem[] }>(
      `/partner/businesses/${businessId}/catalog`
    );
  },

  createPartnerCatalogItem(
    businessId: string,
    payload: {
      categoryName: string;
      name: string;
      description: string;
      price: number;
      unit: string;
      stockQty?: number | null;
      prepMinutes: number;
      imageUrl?: string | null;
      isAvailable: boolean;
    }
  ) {
    return apiRequest<{ item: CatalogItem }>(
      `/partner/businesses/${businessId}/catalog`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  updatePartnerCatalogItem(
    businessId: string,
    itemId: string,
    payload: Partial<{
      categoryName: string;
      name: string;
      description: string;
      price: number;
      unit: string;
      stockQty: number | null;
      prepMinutes: number;
      imageUrl: string | null;
      isAvailable: boolean;
    }>
  ) {
    return apiRequest<{ item: CatalogItem }>(
      `/partner/businesses/${businessId}/catalog/${itemId}`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },

  deletePartnerCatalogItem(businessId: string, itemId: string) {
    return apiRequest<{ ok: boolean }>(
      `/partner/businesses/${businessId}/catalog/${itemId}`,
      { method: 'DELETE' }
    );
  },

  // --- Admin ---
  getAdminOverview() {
    return apiRequest<AdminOverviewResponse>('/admin/overview');
  },

  getAdminPartnerUsers() {
    return apiRequest<{
      users: Array<{ id: string; fullName: string; phone: string; role: UserRole }>;
    }>('/admin/partner-users');
  },

  getAdminServiceCategories() {
    return apiRequest<{ categories: ServiceCategory[] }>(
      '/admin/service-categories'
    );
  },

  createAdminServiceCategory(payload: {
    name: string;
    description: string;
    icon: string;
    sortOrder?: number;
    isActive?: boolean;
  }) {
    return apiRequest<{ category: ServiceCategory }>(
      '/admin/service-categories',
      { method: 'POST', body: payload }
    );
  },

  updateAdminServiceCategory(
    id: string,
    payload: Partial<{
      name: string;
      description: string;
      icon: string;
      sortOrder: number;
      isActive: boolean;
    }>
  ) {
    return apiRequest<{ category: ServiceCategory }>(
      `/admin/service-categories/${id}`,
      { method: 'PATCH', body: payload }
    );
  },

  deleteAdminServiceCategory(id: string) {
    return apiRequest<{ ok: boolean }>(`/admin/service-categories/${id}`, {
      method: 'DELETE',
    });
  },

  uploadAdminImage(input: UploadImageInput) {
    return apiUploadImage<{ filename: string; imageUrl: string }>(
      '/admin/upload',
      input
    );
  },

  getAdminBusinesses(type?: BusinessType) {
    const qs = type ? `?type=${encodeURIComponent(type)}` : '';
    return apiRequest<{ businesses: Business[] }>(`/admin/businesses${qs}`);
  },

  createAdminBusiness(payload: {
    type: BusinessType;
    serviceCategoryId?: string | null;
    ownerId?: string | null;
    ownerAccount?: { fullName: string; phone: string; password: string };
    name: string;
    description: string;
    address: string;
    phone: string;
    commissionRate: number;
    deliveryFee: number;
    estimatedMinutes: number;
    imageUrl?: string | null;
    telegramChatId?: string | null;
    imageEmoji: string;
    accentColor: string;
    isOpen?: boolean;
    isFeatured?: boolean;
    isActive?: boolean;
  }) {
    return apiRequest<{ business: Business }>('/admin/businesses', {
      method: 'POST',
      body: payload,
    });
  },

  updateAdminBusiness(
    id: string,
    payload: Partial<{
      serviceCategoryId: string | null;
      ownerId: string | null;
      name: string;
      description: string;
      address: string;
      phone: string;
      commissionRate: number;
      deliveryFee: number;
      estimatedMinutes: number;
      imageUrl: string | null;
      telegramChatId: string | null;
      imageEmoji: string;
      accentColor: string;
      isOpen: boolean;
      isFeatured: boolean;
      isActive: boolean;
    }>
  ) {
    return apiRequest<{ business: Business }>(`/admin/businesses/${id}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  updateAdminCommission(id: string, commissionRate: number) {
    return apiRequest<{ business: Business }>(
      `/admin/businesses/${id}/commission`,
      {
        method: 'PATCH',
        body: { commissionRate },
      }
    );
  },

  deleteAdminBusiness(id: string) {
    return apiRequest<{ ok: boolean; softDeleted: boolean }>(
      `/admin/businesses/${id}`,
      { method: 'DELETE' }
    );
  },

  getAdminBusinessCatalog(businessId: string) {
    return apiRequest<{ items: CatalogItem[] }>(
      `/admin/businesses/${businessId}/catalog`
    );
  },

  createAdminCatalogItem(
    businessId: string,
    payload: {
      categoryName: string;
      name: string;
      description: string;
      price: number;
      unit: string;
      stockQty?: number | null;
      prepMinutes: number;
      imageUrl?: string | null;
      isAvailable: boolean;
    }
  ) {
    return apiRequest<{ item: CatalogItem }>(
      `/admin/businesses/${businessId}/catalog`,
      { method: 'POST', body: payload }
    );
  },

  updateAdminCatalogItem(
    businessId: string,
    itemId: string,
    payload: Partial<{
      categoryName: string;
      name: string;
      description: string;
      price: number;
      unit: string;
      stockQty: number | null;
      prepMinutes: number;
      imageUrl: string | null;
      isAvailable: boolean;
    }>
  ) {
    return apiRequest<{ item: CatalogItem }>(
      `/admin/businesses/${businessId}/catalog/${itemId}`,
      { method: 'PATCH', body: payload }
    );
  },

  deleteAdminCatalogItem(businessId: string, itemId: string) {
    return apiRequest<{ ok: boolean }>(
      `/admin/businesses/${businessId}/catalog/${itemId}`,
      { method: 'DELETE' }
    );
  },

  getAdminOrders(params?: { businessType?: BusinessType; status?: OrderStatus }) {
    const query = new URLSearchParams();
    if (params?.businessType) query.set('businessType', params.businessType);
    if (params?.status) query.set('status', params.status);
    const qs = query.toString();
    return apiRequest<{ orders: Order[] }>(
      `/admin/orders${qs ? `?${qs}` : ''}`
    );
  },

  transitionAdminOrder(
    orderId: string,
    status: OrderStatus,
    cancelReason?: string
  ) {
    return apiRequest<{ order: Order }>(`/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: { status, cancelReason },
    });
  },

  getAdminDebts() {
    return apiRequest<{ debts: SystemDebtSummary[] }>('/admin/debts');
  },

  getAdminBusinessLedger(businessId: string) {
    return apiRequest<{ ledger: DebtLedgerEntry[] }>(
      `/admin/businesses/${businessId}/ledger`
    );
  },

  settleAdminDebt(businessId: string, amount: number, description?: string) {
    return apiRequest<{ summary: SystemDebtSummary }>(
      `/admin/businesses/${businessId}/settle-debt`,
      {
        method: 'POST',
        body: { amount, description },
      }
    );
  },

  // --- Admin Promotions & News ---
  getAdminPromotions() {
    return apiRequest<{ promotions: Promotion[] }>('/admin/promotions');
  },

  createAdminPromotion(payload: {
    kind: PromotionKind;
    title: string;
    subtitle: string;
    badgeText: string;
    businessId?: string | null;
    accentTone: PromotionTone;
    sortOrder?: number;
    isActive?: boolean;
  }) {
    return apiRequest<{ promotion: Promotion }>('/admin/promotions', {
      method: 'POST',
      body: payload,
    });
  },

  updateAdminPromotion(
    id: string,
    payload: Partial<{
      kind: PromotionKind;
      title: string;
      subtitle: string;
      badgeText: string;
      businessId: string | null;
      accentTone: PromotionTone;
      sortOrder: number;
      isActive: boolean;
    }>
  ) {
    return apiRequest<{ promotion: Promotion }>(`/admin/promotions/${id}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  deleteAdminPromotion(id: string) {
    return apiRequest<{ ok: boolean }>(`/admin/promotions/${id}`, {
      method: 'DELETE',
    });
  },

  getAdminPromoCodes() {
    return apiRequest<{ promoCodes: PromoCodeDto[] }>('/admin/promo-codes');
  },

  createAdminPromoCode(payload: {
    code: string;
    title: string;
    discountType: DiscountType;
    discountValue: number;
    minOrderAmount?: number;
    maxDiscountAmount?: number | null;
    usageLimit?: number | null;
    expiresAt?: string | null;
    isActive?: boolean;
  }) {
    return apiRequest<{ promoCode: PromoCodeDto }>('/admin/promo-codes', {
      method: 'POST',
      body: payload,
    });
  },

  updateAdminPromoCode(
    id: string,
    payload: Partial<{
      title: string;
      discountType: DiscountType;
      discountValue: number;
      minOrderAmount: number;
      maxDiscountAmount: number | null;
      usageLimit: number | null;
      expiresAt: string | null;
      isActive: boolean;
    }>
  ) {
    return apiRequest<{ promoCode: PromoCodeDto }>(`/admin/promo-codes/${id}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  deleteAdminPromoCode(id: string) {
    return apiRequest<{ ok: boolean }>(`/admin/promo-codes/${id}`, {
      method: 'DELETE',
    });
  },

  // --- Saved User Addresses ---
  getMyAddresses() {
    return apiRequest<{ addresses: UserAddress[] }>('/auth/me/addresses');
  },

  createMyAddress(payload: {
    label: string;
    addressLine: string;
    latitude?: number | null;
    longitude?: number | null;
    note?: string;
    isDefault?: boolean;
  }) {
    return apiRequest<{ address: UserAddress }>('/auth/me/addresses', {
      method: 'POST',
      body: payload,
    });
  },

  updateMyAddress(
    id: string,
    payload: Partial<{
      label: string;
      addressLine: string;
      latitude: number | null;
      longitude: number | null;
      note: string;
      isDefault: boolean;
    }>
  ) {
    return apiRequest<{ address: UserAddress }>(`/auth/me/addresses/${id}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  deleteMyAddress(id: string) {
    return apiRequest<{ ok: boolean }>(`/auth/me/addresses/${id}`, {
      method: 'DELETE',
    });
  },

  // --- Push Tokens ---
  registerPushToken(payload: {
    token: string;
    platform: 'ios' | 'android' | 'web';
    deviceName?: string;
  }) {
    return apiRequest<{ ok: boolean }>('/auth/me/push-token', {
      method: 'POST',
      body: payload,
    });
  },

  unregisterPushToken(token: string) {
    return apiRequest<{ ok: boolean }>('/auth/me/push-token', {
      method: 'DELETE',
      body: { token },
    });
  },

  // --- Support ---
  getSupportInfo() {
    return apiRequest<SupportInfo>('/discovery/support-info', { auth: false });
  },

  submitSupportTicket(payload: {
    orderId?: string | null;
    contactPhone?: string;
    subject: string;
    message: string;
  }) {
    return apiRequest<{ ticket: SupportTicket }>('/discovery/support/tickets', {
      method: 'POST',
      body: payload,
    });
  },

  getMySupportTickets() {
    return apiRequest<{ tickets: SupportTicket[] }>('/auth/me/support-tickets');
  },

  getAdminSupportTickets() {
    return apiRequest<{ tickets: SupportTicket[] }>('/admin/support-tickets');
  },

  updateAdminSupportTicket(
    id: string,
    payload: { status?: SupportTicketStatus; adminReply?: string }
  ) {
    return apiRequest<{ ticket: SupportTicket }>(
      `/admin/support-tickets/${id}`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },
};
