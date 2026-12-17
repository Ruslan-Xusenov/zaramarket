# ZaraMarket — Production Deploy va Store Build Yo‘riqnomasi

## 1. Serverda HTTPS + PostgreSQL + API ishga tushirish (Docker + Caddy)

1. Serveringiz (VPS) IP manziliga domeningiz (`masalan: api.zaramarket.uz`) uchun DNS **A-record** yo‘naltiring va **80 / 443** portlarni oching.
2. Loyihani serverga yuklab, `deploy/.env.production.example` faylidan `deploy/.env` yarating:
   ```bash
   cd deploy
   cp .env.production.example .env
   ```
3. Kuchli JWT kalitlar generatsiya qilib `.env` ichiga yozing:
   ```bash
   openssl rand -hex 32   # JWT_ACCESS_SECRET uchun
   openssl rand -hex 32   # JWT_REFRESH_SECRET uchun
   ```
4. `API_DOMAIN`, `POSTGRES_PASSWORD` (yoki tashqi `DATABASE_URL`) va Cloudflare R2 / AWS S3 (`S3_BUCKET`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BASE_URL`) qiymatlarini to‘ldiring.
5. Docker Compose bilan ishga tushiring:
   ```bash
   docker compose --env-file .env -f docker-compose.prod.yml up -d --build
   ```
6. HTTPS va bazaga ulanishni tekshiring:
   ```bash
   curl https://api.zaramarket.uz/health
   # Kutiladigan javob: {"ok":true,"service":"zaramarket-api","db":"postgres","storage":"s3",...}
   ```

> **Eslatma (Admin paroli):** Production rejimda `ALLOW_DEMO_ACCOUNTS=false` avtomatik o‘chiriladi. Dastlabki seed qilingan admin (`+998900000001`) parolini darhol o‘zgartiring yoki bazadan yangi admin yarating.

---

## 2. Cloudflare R2 / AWS S3 sozlash (rasmlar uchun)

- **Cloudflare R2** uchun:
  1. R2 da bucket yarating (masalan: `zaramarket-media`) va Public Access / Custom Domain (`https://cdn.zaramarket.uz`) ulang.
  2. API Token (Object Read & Write) olib `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com`, `S3_REGION=auto`, `S3_PUBLIC_BASE_URL=https://cdn.zaramarket.uz` ga yozing.
- **AWS S3** uchun:
  - `S3_ENDPOINT` ni bo‘sh qoldiring, `S3_REGION=eu-central-1` (yoki bucket regioni) va `S3_PUBLIC_BASE_URL` (CloudFront yoki `https://<bucket>.s3.<region>.amazonaws.com`) kiriting.

---

## 3. App Store (.ipa) va Google Play (.aab) buildlari (EAS Build)

1. `mobile/eas.json` ichidagi `EXPO_PUBLIC_API_URL` qiymatini o‘z HTTPS API manzilingizga moslang (`https://api.zaramarket.uz/api/v1`).
2. Expo / EAS CLI ni o‘rnating va hisobingizga kiring:
   ```bash
   npm install -g eas-cli
   cd mobile
   eas login
   eas init
   ```
3. **Android test APK** (telefonda to‘g‘ridan-to‘g‘ri o‘rnatib tekshirish uchun):
   ```bash
   npm run build:android:preview
   ```
4. **Google Play Market (.aab)** va **Apple App Store (.ipa)** production buildlari:
   ```bash
   npm run build:android:prod
   npm run build:ios:prod
   ```
   *(iOS build uchun Apple Developer hisobi, Google Play yuklash uchun esa Google Play Console hisobi va Service Account JSON kerak bo‘ladi.)*
5. Do‘konlarga yuborish:
   ```bash
   npm run submit:android
   npm run submit:ios
   ```
