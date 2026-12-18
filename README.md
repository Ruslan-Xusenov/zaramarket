# ZaraMarket Super-App (Android & iOS + Secure Backend)

**ZaraMarket** — Yandex Go uslubidagi yagona mobil super-ilova: **Do‘konlar**, **Kafelar**, **Xizmatlar** (sartaroshxonalar, go‘zallik salonlari va boshqa xizmatlar), hamda **Admin**, **Sotuvchi**, **Kafe** va **Oddiy foydalanuvchi** rollari bilan.

- **Rasmiy sayt:** https://zaramarket.rustamovich.uz
- **Maxfiylik siyosati va hisobni o‘chirish:** https://zaramarket.rustamovich.uz/privacy
- **Android APK:** https://zaramarket.rustamovich.uz/ZaraMarket.apk

---

## Arxitektura

- **`backend/`** — Node.js + TypeScript + Fastify + SQLite (`node:sqlite` WAL rejimida)
  - `scrypt` parol xeshlash + `timingSafeEqual`
  - JWT Access (`15m`) + rotating Refresh tokenlar (SHA-256 xesh ko‘rinishida bazada saqlanadi, qayta ishlatish aniqlansa barcha sessiyalar bekor qilinadi)
  - Qat’iy RBAC (`USER`, `SELLER`, `CAFE`, `ADMIN`) va biznes egasi tekshiruvi
  - `zod` validatsiya, `@fastify/helmet`, `@fastify/cors`, `@fastify/rate-limit`, `audit_logs`
  - Aniq integer valyuta va basis-point (`1% = 100 bps`) komissiya hisob-kitobi; buyurtma `COMPLETED` bo‘lganda atomar tranzaksiya ichida `system_debt_ledger` jadvaliga yoziladi (`order_id UNIQUE` himoyasi bilan).

- **`mobile/`** — React Native (Expo SDK 58 + TypeScript)
  - Android & iOS uchun moslashtirilgan UI (`SafeAreaView`, `Platform.OS` soyalar/elevation/ripple, `KeyboardAvoidingView`, `expo-haptics`)
  - `expo-secure-store` (iOS Keychain / Android Keystore) orqali tokenlarni shifrlangan saqlash + avtomatik single-flight token yangilash
  - Virtualizatsiyalangan `FlatList`, `React.memo` kartochkalar, debounced qidiruv (300ms), i18n (`uz` asosiy + `ru`/`en`)

---

## Ishga tushirish

### 1. Backend API
```bash
cd backend
cp .env.example .env
npm install
npm test
npm run dev
```
Server standart tarzda `http://0.0.0.0:4000` portda ishlaydi va birinchi ishga tushganda namuna ma’lumotlar bilan to‘ldiriladi.

### 2. Mobil Ilova (iOS va Android)
```bash
cd mobile
npm install
npm run typecheck
npx expo start
```
- **iOS Simulator**: terminalda `i` bosing (`npm run ios`)
- **Android Emulator**: terminalda `a` bosing (`npm run android`)
- **Haqiqiy telefon (Expo Go)**: ilova avtomatik ravishda Mac LAN IP manzili (`:4000`) orqali backendga ulanadi (yoki `EXPO_PUBLIC_API_URL` orqali ko‘rsatish mumkin).

---

## Namuna (Demo) Hisoblar

| Rol | Telefon | Parol | Imkoniyatlar |
| :--- | :--- | :--- | :--- |
| **Admin** | `+998900000001` | `Admin123!` | Biznes/xizmat qo‘shish, `%` belgilash, Xizmatlar CRUD, qarzdorliklarni yopish |
| **Do‘kon Sotuvchisi (1%)** | `+998900000002` | `Seller123!` | Mahsulotlar CRUD, buyurtma boshqaruvi, profilda **Tizim qarzdorligi (1%)** |
| **Kafe (10% / 8%)** | `+998900000003` | `Cafe123!` | Menyu CRUD, Qabul qilish -> Tayyorlash -> Yetkazib berish -> Yakunlash |
| **Oddiy Foydalanuvchi** | `+998900000004` | `User123!` | Do‘kon, kafe va xizmatlardan buyurtma berish va jonli holatini kuzatish |
