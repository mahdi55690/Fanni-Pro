# فني برو | Fanni Pro

> **تطبيق ويب تقدمي (PWA) أوفلاين لفنيي صيانة وبرمجة الجوال في السعودية لاحتساب العمولات ومنع النزاعات مع المالك.**
> *A mobile-first, offline-capable PWA for mobile phone repair technicians in Saudi Arabia to track jobs, calculate transparent commissions, and manually send WhatsApp reports.*

---

## 🇸🇦 المميزات الرئيسية (Arabic Highlights)

1. **تسجيل العمل في أقل من 10 ثوانٍ:**
   - واجهة مصممة لإدخال سريع بإصبع الإبهام على الجوال.
   - شرائح سريعة لأنواع الخدمات (سوفتوير، فك حماية، نقل بيانات، فحص، شاشات، بطاريات، إكسسوارات).
   - إكمال تلقائي لموديلات الأجهزة وحساب فوري شفاف لحصة الفني وحصة المحل قبل الحفظ.
   - زر "حفظ وتكرار" لتسجيل أعمال متتالية في 3 نقرات أو أقل.

2. **حسابات مالية دقيقة بالهللة (بدون أخطاء الفاصلة العائمة):**
   - تخزين وحساب جميع المبالغ المالية كأعداد صحيحة بالهللة ($1\text{ SAR} = 100\text{ Halalas}$).
   - محرك عمولة نقي ومختبر بنسبة 100% يدعم:
     - الأساس: صافي الربح (السعر - الخصم - القطع - المصاريف) أو إجمالي السعر.
     - التوقيت: عند التحصيل الفعلي (on_collected) أو عند الفاتورة فوراً (on_invoice).
     - تجميد نسخة من قاعدة العمولة على كل عمل حتى لا تتأثر السجلات السابقة بأي تعديل مستقبلي.

3. **إرسال يدوي 100% لتقارير واتساب (بدون إرسال تلقائي بالخلفية):**
   - معاينة كاملة للتقرير وتعديل النص مع عداد أحرف مخصص (~900 حرف).
   - رابط مباشر `wa.me` لفتح واتساب بمحادثة المالك والنص جاهز للإرسال.
   - دعم المشاركة عبر `navigator.share` والنسخ إلى الحافظة بنقرة واحدة.

4. **كشف حساب ومخالصة شهرية خالية من النزاعات:**
   - المعادلة المعتمدة: **صافي المستحق للفني = العمولات المكتسبة - السلفيات المسحوبة - المصروفات المخصومة**.
   - كشف حساب رسمي قابل للطباعة والحفظ كملف PDF مع خط Cairo وتنسيق RTL.
   - تصدير كامل إلى ملف إكسل (Excel / SheetJS).

5. **يعمل أوفلاين بالكامل (Offline-First PWA):**
   - قاعدة بيانات محلية سريعة `IndexedDB` عبر `Dexie.js`.
   - إمكانية العمل بدون اتصال بالإنترنت والمزامنة لاحقاً عبر معرفات فريدة (UUIDs).
   - متوافق مع معايير حماية البيانات الشخصية السعودية (PDPL).

---

## 🚀 التشغيل والتثبيت المحلي (Quick Start)

### المتطلبات (Prerequisites)
- Node.js >= 18
- npm >= 9

### خطوات التشغيل (Setup Steps)
```bash
# 1. استنساخ المشروع أو الدخول للمجلد
cd Fanni-Pro

# 2. تثبيت الحزم
npm install

# 3. تشغيل خادم التطوير
npm run dev

# 4. تشغيل اختبارات محرك العمولة
npm test

# 5. بناء نسخة الإنتاج
npm run build
```

---

## 🌐 النشر والاستضافة المجانية (Deployment)

### النشر على Vercel:
1. ارفع المشروع إلى مستودع GitHub.
2. ادخل إلى [vercel.com](https://vercel.com) واختر **Add New Project**.
3. استورد المستودع، وسيتم التعرف تلقائياً على إعدادات Vite (`dist`).
4. اضغط **Deploy**.

### النشر على Cloudflare Pages:
1. في لوحة تحكم Cloudflare، اختر **Workers & Pages** > **Create application** > **Pages**.
2. اربط مستودع GitHub الخاص بالمشروع.
3. اضبط إعدادات البناء:
   - **Framework preset**: Vite
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. المشروع مهيأ مسبقاً بملفات التوجيه والأمان:
   - `public/_redirects`: لمنع أخطاء 404 عند تحديث الصفحات في الـ SPA.
   - `public/_headers`: تفعيل كاش الأصول وتحديث الـ PWA فورياً وأمان `X-Frame-Options`.
   - `wrangler.toml`: ضبط إعدادات النشر على شبكة Cloudflare العالمية.
5. اضغط **Save and Deploy**.

---

## ☁️ إعداد المزامنة السحابية الحية (Supabase Cloud Sync)

1. أنشئ مشروعاً مجانياً على [Supabase](https://supabase.com).
2. في قسم **SQL Editor**، انسخ والصق محتوى الملف:
   `supabase/migrations/20261119000000_fanni_pro_schema.sql`
   واضغط **Run** لإنشاء جميع الجداول وسياسات الأمان (RLS).
3. احصل على بيانات الاتصال من **Project Settings** > **API**:
   - `Project URL`
   - `anon public key`
4. يمكنك إدخال البيانات مباشرة داخل التطبيق من صفحة **الإعدادات والبيانات** > **المزامنة والنسخ السحابي الحي** واختبار الاتصال بنقرة واحدة، أو وضعها في ملف `.env`:
   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```
5. بمجرد الربط، يعمل التطبيق بنظام **(Offline-First)**:
   - الحفظ الفوري يتم في الهاتف/الكمبيوتر محلياً (`IndexedDB`).
   - في الخلفية، يقوم محرك المزامنة (`syncEngine`) برفع العمليات إلى Supabase فور توفر الإنترنت.
   - يمكن لصاحب المحل متابعة الإحصائيات لحظياً عبر الإنترنت.

---

## 🗄️ مخطط قاعدة البيانات (Database Schema)
الملف متاح داخل المشروع في:
`supabase/migrations/20261119000000_fanni_pro_schema.sql`

يحتوي على:
- جدول المحلات (`shops`)
- جدول الفنيين والمستخدمين (`users`)
- جدول قواعد العمولة (`commission_rules`)
- جدول أنواع الخدمات (`service_types`)
- جدول العمليات وتذاكر الصيانة (`jobs`)
- جدول السلفيات (`advances`)
- جدول المصروفات (`expenses`)
- جدول إقفال اليومية ومطابقة الصندوق (`daily_closes`)
- جدول سجل التدقيق غير القابل للتعديل (`audit_logs`)
- سياسات الأمان على مستوى الصفوف (Row Level Security - RLS).

---

## 🧪 اختبارات الوحدة (Unit Tests Verification)

تم اختبار محرك العمولة مع القيم الواردة في المواصفات القياسية:
```bash
npm test
```
- **Job A** (200 SAR, paid cash) $\rightarrow$ Net 200, Tech 100, Shop 100.
- **Job B** (350 SAR, 50 disc, 120 parts, 10 other, card) $\rightarrow$ Net 170, Tech 85, Shop 85.
- **Job C** (80 SAR, unpaid) $\rightarrow$ Net 80, Tech 40 (pending on_collected, earned on_invoice).
- Day totals collected A+B: Revenue 500, Costs 130, Net 370, Commission 185, Shop Share 185, Unpaid 80, Pending 40.

---

## 🇬🇧 English Summary

**Fanni Pro** is a mobile-first Progressive Web App built with React 19, TypeScript, Vite, Tailwind CSS (RTL logical properties), Dexie (IndexedDB), and Recharts.

- **Zero-drift Halala integer math**: avoids IEEE-754 floating-point rounding errors.
- **Pure Commission Engine**: snapshots the rule on every ticket; supports net profit or gross base, invoice vs collected timing, and returns.
- **Strictly Manual WhatsApp Dispatch**: Click-to-chat `wa.me` links, Web Share API, and clipboard copy. No automated background triggers.
- **Offline-First**: 100% operable without an internet connection.
- **Dispute-free Statements**: Total Earned Commission minus Advances minus Deductions equals Net Due.
