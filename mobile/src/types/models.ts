export type UserRole = 'USER' | 'SELLER' | 'CAFE' | 'ADMIN';
export type BusinessType = 'SHOP' | 'CAFE' | 'SERVICE';
export type OrderStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'DELIVERING'
  | 'COMPLETED'
  | 'CANCELLED';
export type PaymentMethod = 'CASH' | 'CARD_ON_DELIVERY';

export interface User {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  role: UserRole;
  createdAt?: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface ServiceCategory {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  sortOrder: number;
  isActive: boolean;
  businessCount: number;
}

export interface Business {
  id: string;
  ownerId?: string | null;
  ownerName?: string | null;
  type: BusinessType;
  serviceCategoryId: string | null;
  serviceCategoryName: string | null;
  name: string;
  description: string;
  address: string;
  phone: string;
  commissionRate?: number;
  deliveryFee: number;
  estimatedMinutes: number;
  rating: number;
  imageUrl?: string | null;
  imageEmoji: string;
  telegramChatId?: string | null;
  accentColor: string;
  isOpen: boolean;
  isFeatured?: boolean;
  isActive?: boolean;
  itemCount: number;
}

export interface BusinessReview {
  id: string;
  customerName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface OrderReview {
  rating: number;
  comment: string;
  createdAt: string;
}

export type DiscountType = 'PERCENT' | 'FIXED';

export interface PromoCodeDto {
  id: string;
  code: string;
  title: string;
  discountType: DiscountType;
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
  usageLimit: number | null;
  usedCount: number;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface PromoValidationResult {
  id: string;
  code: string;
  title: string;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  finalSubtotal: number;
  description: string;
}

export type PromotionKind = 'PROMO' | 'NEWS';
export type PromotionTone = 'cobalt' | 'emerald' | 'amber' | 'slate';

export interface Promotion {
  id: string;
  kind: PromotionKind;
  title: string;
  subtitle: string;
  badgeText: string;
  businessId: string | null;
  businessName: string | null;
  accentTone: PromotionTone;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
}

export interface CatalogItem {
  id: string;
  businessId: string;
  categoryName: string;
  name: string;
  description: string;
  price: number;
  unit: string;
  stockQty: number | null;
  prepMinutes: number;
  imageUrl?: string | null;
  isAvailable: boolean;
}

export interface OrderItem {
  id: string;
  catalogItemId: string | null;
  itemName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  businessId: string;
  businessName: string;
  businessType: BusinessType;
  businessEmoji: string;
  businessPhone: string;
  businessAddress: string;
  status: OrderStatus;
  subtotal: number;
  deliveryFee: number;
  promoCode: string | null;
  discountAmount: number;
  totalAmount: number;
  commissionRateSnapshot: number;
  commissionAmount: number;
  deliveryAddress: string;
  customerPhone: string;
  scheduledFor: string | null;
  paymentMethod: PaymentMethod;
  note: string;
  cancelReason: string;
  acceptedAt: string | null;
  preparingAt: string | null;
  deliveringAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
  review: OrderReview | null;
}

export interface SystemDebtSummary {
  businessId: string;
  businessName: string;
  businessType: BusinessType;
  commissionRate: number;
  totalSalesAmount: number;
  completedOrdersCount: number;
  totalSystemFeeAccrued: number;
  totalSettledToSystem: number;
  currentSystemDebt: number;
  debtOwnerLabel: string;
  explanation: string;
}

export interface DebtLedgerEntry {
  id: string;
  businessId: string;
  orderId: string | null;
  orderNumber: string | null;
  entryType: 'COMMISSION_CHARGE' | 'SYSTEM_SETTLEMENT';
  amount: number;
  commissionRate: number;
  orderSubtotal: number;
  description: string;
  createdAt: string;
}

export interface PartnerDashboardResponse {
  businesses: Business[];
  selectedBusiness: Business | null;
  debtSummary: SystemDebtSummary | null;
  recentLedger: DebtLedgerEntry[];
  activeOrdersCount: number;
}

export interface AdminOverviewResponse {
  counts: {
    shops: number;
    cafes: number;
    services: number;
    serviceCategories: number;
    totalOrders: number;
    activeOrders: number;
  };
  financials: {
    totalCompletedGmv: number;
    totalSystemDebtOutstanding: number;
    totalSystemFeeAccrued: number;
    totalSystemSettled: number;
  };
  recentAuditLogs: Array<{
    id: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId: string;
    detailsJson: string;
    createdAt: string;
  }>;
}

export interface UserAddress {
  id: string;
  label: string;
  addressLine: string;
  latitude: number | null;
  longitude: number | null;
  note: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SupportInfo {
  phone: string;
  telegramHandle: string;
  telegramUrl: string;
  workingHours: string;
}

export type SupportTicketStatus = 'OPEN' | 'REPLIED' | 'RESOLVED';

export interface SupportTicket {
  id: string;
  userId: string | null;
  senderName: string;
  orderId: string | null;
  orderNumber: string | null;
  contactPhone: string;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  adminReply: string;
  createdAt: string;
  updatedAt: string;
}
