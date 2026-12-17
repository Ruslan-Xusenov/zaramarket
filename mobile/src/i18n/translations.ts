export type AppLanguage = 'uz' | 'ru' | 'en';

export interface Translations {
  appName: string;
  tagline: string;
  tabs: {
    home: string;
    orders: string;
    profile: string;
    dashboard: string;
    catalog: string;
    businesses: string;
    services: string;
    debts: string;
  };
  home: {
    deliveryAddress: string;
    searchPlaceholder: string;
    shops: string;
    shopsSub: string;
    cafes: string;
    cafesSub: string;
    services: string;
    servicesSub: string;
    serviceCategories: string;
    popularTitle: string;
    activeOrderBanner: string;
  };
  orderStatus: {
    PENDING: string;
    ACCEPTED: string;
    PREPARING: string;
    DELIVERING: string;
    COMPLETED: string;
    CANCELLED: string;
  };
  debt: {
    cardTitle: string;
    systemDebtBadge: string;
    commissionRateLabel: string;
    currentDebtLabel: string;
    totalSalesLabel: string;
    paidToSystemLabel: string;
  };
  theme: {
    title: string;
    light: string;
    dark: string;
    system: string;
  };
}

export const dictionaries: Record<AppLanguage, Translations> = {
  uz: {
    appName: 'ZaraMarket',
    tagline: 'Do‘konlar, Kafelar va Xizmatlar — yagona ilovada',
    tabs: {
      home: 'Asosiy',
      orders: 'Buyurtmalar',
      profile: 'Profil',
      dashboard: 'Kabinet',
      catalog: 'Katalog',
      businesses: 'Bizneslar',
      services: 'Xizmatlar',
      debts: 'Qarzdorlik',
    },
    home: {
      deliveryAddress: 'Toshkent sh., Yetkazib berish',
      searchPlaceholder: 'Do‘kon, taom yoki xizmat qidiring...',
      shops: 'Do‘konlar',
      shopsSub: 'Oziq-ovqat va marketlar',
      cafes: 'Kafelar',
      cafesSub: 'Issiq taom va ichimliklar',
      services: 'Xizmatlar',
      servicesSub: 'Sartarosh, salon va ustalar',
      serviceCategories: 'Xizmat turlari',
      popularTitle: 'Tanlangan do‘konlar',
      activeOrderBanner: 'Faol buyurtmangiz',
    },
    orderStatus: {
      PENDING: 'Kutilmoqda',
      ACCEPTED: 'Qabul qilindi',
      PREPARING: 'Tayyorlanmoqda',
      DELIVERING: 'Yetkazilmoqda',
      COMPLETED: 'Yakunlandi',
      CANCELLED: 'Bekor qilindi',
    },
    debt: {
      cardTitle: 'ZaraMarket tizimi oldidagi qarzdorlik',
      systemDebtBadge: 'TIZIM QARZDORLIGI',
      commissionRateLabel: 'Belgilangan tizim ulushi',
      currentDebtLabel: 'Tizimga to‘lanishi kerak',
      totalSalesLabel: 'Jami yakunlangan savdo',
      paidToSystemLabel: 'Tizimga to‘langan',
    },
    theme: {
      title: 'Tizim mavzusi',
      light: 'Oq',
      dark: 'Qora',
      system: 'Tizimli',
    },
  },
  ru: {
    appName: 'ZaraMarket',
    tagline: 'Магазины, Кафе и Услуги — в одном приложении',
    tabs: {
      home: 'Главная',
      orders: 'Заказы',
      profile: 'Профиль',
      dashboard: 'Кабинет',
      catalog: 'Каталог',
      businesses: 'Бизнесы',
      services: 'Услуги',
      debts: 'Долг системе',
    },
    home: {
      deliveryAddress: 'Ташкент, Доставка',
      searchPlaceholder: 'Поиск магазина, еды или услуги...',
      shops: 'Магазины',
      shopsSub: 'Продукты и маркеты',
      cafes: 'Кафе',
      cafesSub: 'Горячие блюда и кофе',
      services: 'Услуги',
      servicesSub: 'Барбершоп, салоны, сервис',
      serviceCategories: 'Категории услуг',
      popularTitle: 'Все партнёры',
      activeOrderBanner: 'Активный заказ',
    },
    orderStatus: {
      PENDING: 'Ожидает',
      ACCEPTED: 'Принят',
      PREPARING: 'Готовится',
      DELIVERING: 'Доставляется',
      COMPLETED: 'Завершён',
      CANCELLED: 'Отменён',
    },
    debt: {
      cardTitle: 'Задолженность перед системой ZaraMarket',
      systemDebtBadge: 'ДОЛГ СИСТЕМЕ',
      commissionRateLabel: 'Ставка комиссии системы',
      currentDebtLabel: 'К оплате системе',
      totalSalesLabel: 'Выручка с завершённых заказов',
      paidToSystemLabel: 'Выплачено системе',
    },
    theme: {
      title: 'Тема оформления',
      light: 'Светлая',
      dark: 'Тёмная',
      system: 'Системная',
    },
  },
  en: {
    appName: 'ZaraMarket',
    tagline: 'Shops, Cafes & Services — all in one Super-App',
    tabs: {
      home: 'Home',
      orders: 'Orders',
      profile: 'Profile',
      dashboard: 'Dashboard',
      catalog: 'Catalog',
      businesses: 'Businesses',
      services: 'Services',
      debts: 'System Debt',
    },
    home: {
      deliveryAddress: 'Tashkent, Delivery',
      searchPlaceholder: 'Search shops, food or services...',
      shops: 'Shops',
      shopsSub: 'Groceries & markets',
      cafes: 'Cafes',
      cafesSub: 'Hot meals & coffee',
      services: 'Services',
      servicesSub: 'Barbers, salons & pros',
      serviceCategories: 'Service Categories',
      popularTitle: 'All Partners',
      activeOrderBanner: 'Active Order',
    },
    orderStatus: {
      PENDING: 'Pending',
      ACCEPTED: 'Accepted',
      PREPARING: 'Preparing',
      DELIVERING: 'Delivering',
      COMPLETED: 'Completed',
      CANCELLED: 'Cancelled',
    },
    debt: {
      cardTitle: 'Debt owed to ZaraMarket System',
      systemDebtBadge: 'SYSTEM DEBT',
      commissionRateLabel: 'Assigned system fee %',
      currentDebtLabel: 'Owed to system',
      totalSalesLabel: 'Completed sales volume',
      paidToSystemLabel: 'Settled to system',
    },
    theme: {
      title: 'Appearance',
      light: 'Light',
      dark: 'Dark',
      system: 'System',
    },
  },
};

export function formatSom(amount: number): string {
  const safe = Math.round(amount || 0);
  return `${safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so‘m`;
}