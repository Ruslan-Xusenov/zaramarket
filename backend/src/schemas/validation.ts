import { z } from 'zod';

export const businessTypeSchema = z.enum(['SHOP', 'CAFE', 'SERVICE']);
export const orderStatusSchema = z.enum([
  'PENDING',
  'ACCEPTED',
  'PREPARING',
  'DELIVERING',
  'COMPLETED',
  'CANCELLED',
]);
export const paymentMethodSchema = z.enum(['CASH', 'CARD_ON_DELIVERY']);

export const imageUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('/uploads/') ||
      /^https?:\/\/.+/i.test(val),
    { message: 'Rasm manzili yaroqsiz' }
  )
  .nullable()
  .optional();

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(9).max(20),
  email: z.string().trim().email().max(120).optional().or(z.literal('')),
  password: z.string().min(6).max(128),
});

export const loginSchema = z.object({
  phone: z.string().trim().min(5).max(120),
  password: z.string().min(1).max(128),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(20).max(2048),
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1).max(128),
});

export const createOrderSchema = z.object({
  businessId: z.string().trim().min(1).max(80),
  items: z
    .array(
      z.object({
        catalogItemId: z.string().trim().min(1).max(80),
        quantity: z.number().int().min(1).max(99),
      })
    )
    .min(1)
    .max(50),
  deliveryAddress: z.string().trim().min(3).max(250),
  customerPhone: z.string().trim().min(7).max(20).optional(),
  scheduledFor: z.string().trim().max(80).optional(),
  paymentMethod: paymentMethodSchema.default('CASH'),
  promoCode: z.string().trim().max(32).optional(),
  note: z.string().trim().max(300).optional(),
});

export const transitionOrderSchema = z.object({
  status: orderStatusSchema,
  cancelReason: z.string().trim().max(250).optional(),
});

export const upsertCatalogItemSchema = z.object({
  categoryName: z.string().trim().min(1).max(60).default('Asosiy'),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).default(''),
  price: z.number().int().min(0).max(500_000_000),
  unit: z.string().trim().min(1).max(24).default('dona'),
  stockQty: z.number().int().min(0).max(1_000_000).nullable().optional(),
  prepMinutes: z.number().int().min(1).max(600).default(15),
  imageUrl: imageUrlSchema,
  isAvailable: z.boolean().default(true),
});

export const updateCatalogItemSchema = upsertCatalogItemSchema.partial();

export const updatePartnerBusinessSchema = z.object({
  description: z.string().trim().max(400).optional(),
  address: z.string().trim().min(2).max(200).optional(),
  phone: z.string().trim().min(7).max(20).optional(),
  imageUrl: imageUrlSchema,
  telegramChatId: z.string().trim().max(40).nullable().optional(),
  isOpen: z.boolean().optional(),
});

export const createServiceCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  description: z.string().trim().max(300).default(''),
  icon: z.string().trim().min(1).max(50).default('sparkles-outline'),
  sortOrder: z.number().int().min(0).max(1000).default(10),
  isActive: z.boolean().default(true),
});

export const updateServiceCategorySchema = createServiceCategorySchema.partial();

export const createBusinessSchema = z.object({
  type: businessTypeSchema,
  serviceCategoryId: z.string().trim().min(1).max(80).nullable().optional(),
  ownerId: z.string().trim().min(1).max(80).nullable().optional(),
  ownerAccount: z
    .object({
      fullName: z.string().trim().min(2).max(100),
      phone: z.string().trim().min(9).max(20),
      password: z.string().min(6).max(128),
    })
    .optional(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).default(''),
  address: z.string().trim().min(2).max(200),
  phone: z.string().trim().min(7).max(20).default('+998900000000'),
  commissionRate: z.number().min(0).max(100).default(1),
  deliveryFee: z.number().int().min(0).max(1_000_000).default(0),
  estimatedMinutes: z.number().int().min(1).max(600).default(30),
  imageEmoji: z.string().trim().min(1).max(12).default('M'),
  imageUrl: imageUrlSchema,
  telegramChatId: z.string().trim().max(40).nullable().optional(),
  accentColor: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).default('#EFF6FF'),
  isOpen: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const updateBusinessSchema = z.object({
  serviceCategoryId: z.string().trim().min(1).max(80).nullable().optional(),
  ownerId: z.string().trim().min(1).max(80).nullable().optional(),
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(400).optional(),
  address: z.string().trim().min(2).max(200).optional(),
  phone: z.string().trim().min(7).max(20).optional(),
  commissionRate: z.number().min(0).max(100).optional(),
  deliveryFee: z.number().int().min(0).max(1_000_000).optional(),
  estimatedMinutes: z.number().int().min(1).max(600).optional(),
  imageEmoji: z.string().trim().min(1).max(12).optional(),
  imageUrl: imageUrlSchema,
  telegramChatId: z.string().trim().max(40).nullable().optional(),
  accentColor: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  isOpen: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const promotionKindSchema = z.enum(['PROMO', 'NEWS']);
export const promotionToneSchema = z.enum(['cobalt', 'emerald', 'amber', 'slate']);

export const createPromotionSchema = z.object({
  kind: promotionKindSchema.default('PROMO'),
  title: z.string().trim().min(2).max(120),
  subtitle: z.string().trim().max(240).default(''),
  badgeText: z.string().trim().max(24).default('AKSIYA'),
  businessId: z.string().trim().min(1).max(80).nullable().optional(),
  accentTone: promotionToneSchema.default('cobalt'),
  sortOrder: z.number().int().min(0).max(1000).default(10),
  isActive: z.boolean().default(true),
});

export const updatePromotionSchema = createPromotionSchema.partial();

export const updateCommissionSchema = z.object({
  commissionRate: z.number().min(0).max(100),
});

export const settleDebtSchema = z.object({
  amount: z.number().int().min(1).max(1_000_000_000),
  description: z.string().trim().min(2).max(200).default('Tizimga qarzdorlik to‘lovi qabul qilindi'),
});

export const discountTypeSchema = z.enum(['PERCENT', 'FIXED']);

export const promoCodeValidateSchema = z.object({
  code: z.string().trim().min(2).max(32),
  subtotal: z.number().int().min(0).max(500_000_000),
});

export const createPromoCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, 'Promokod faqat harf, raqam va _/- dan iborat bo‘lsin'),
  title: z.string().trim().max(120).default(''),
  discountType: discountTypeSchema.default('PERCENT'),
  discountValue: z.number().int().min(1).max(500_000_000),
  minOrderAmount: z.number().int().min(0).max(500_000_000).default(0),
  maxDiscountAmount: z.number().int().min(1).max(500_000_000).nullable().optional(),
  usageLimit: z.number().int().min(1).max(1_000_000).nullable().optional(),
  expiresAt: z.string().trim().max(64).nullable().optional(),
  isActive: z.boolean().default(true),
});

export const updatePromoCodeSchema = createPromoCodeSchema.partial();

export const createOrderReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(400).default(''),
});

export const createUserAddressSchema = z.object({
  label: z.string().trim().min(1).max(40).default('Uy'),
  addressLine: z.string().trim().min(3).max(250),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  note: z.string().trim().max(200).default(''),
  isDefault: z.boolean().default(false),
});

export const updateUserAddressSchema = createUserAddressSchema.partial();

export const registerPushTokenSchema = z.object({
  token: z.string().trim().min(10).max(300),
  platform: z.enum(['ios', 'android', 'web']).default('android'),
  deviceName: z.string().trim().max(120).default(''),
});

export const unregisterPushTokenSchema = z.object({
  token: z.string().trim().min(10).max(300),
});

export const createSupportTicketSchema = z.object({
  orderId: z.string().trim().min(1).max(80).nullable().optional(),
  contactPhone: z.string().trim().min(5).max(30).optional(),
  subject: z.string().trim().min(2).max(120),
  message: z.string().trim().min(5).max(1000),
});

export const updateSupportTicketSchema = z.object({
  status: z.enum(['OPEN', 'REPLIED', 'RESOLVED']).optional(),
  adminReply: z.string().trim().max(1000).optional(),
});
