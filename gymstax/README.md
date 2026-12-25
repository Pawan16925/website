# GymStax — Complete Gym Management System (Web & Android)

A production-ready Gym Management SaaS and Native Android application built for gym owners to manage their fitness centers easily from one simple application.

Both clients (**Web App** and **Android App**) share the exact same **Supabase backend, database, authentication, multi-tenant security (RLS), business logic, and user data**.

---

## 🚀 Key Features

### 1. Minimal & Fast UI Philosophy
- **Primary Actions Always Obvious**: `+ Add Member`, `+ Collect Payment`, `+ Add Plan`.
- Minimal text, clean cards, large buttons, fast interactions, mobile-first design.
- **Zero fake data / Zero demo mode**: Shows real Supabase data or clean empty states.
- **Zero seat functionality**: Strictly designed for gym management (workouts, memberships, trainers, batches).

### 2. Multi-Tenant Architecture & Security
- **Row Level Security (RLS)**: Enforced at the Supabase database level. Gym A can never see or modify Gym B's data.
- **Core Entities**:
  - `gyms` (Tenant organizations)
  - `profiles` (Owners / staff linked to gyms)
  - `members` (Gym athletes with batch, gender, biometric stats)
  - `membership_plans` (Tiered packages: 1 Month, 3 Months, 6 Months, 12 Months)
  - `memberships` (Subscriptions with validity, fees, discounts, dues)
  - `payments` (Real financial transactions with invoices, Cash & Online modes)
  - `reminder_templates` (Configurable WhatsApp messages with dynamic variables)

### 3. Real-Time Payment Calculations
- **Formula**:
  - `Amount Payable = Admission Amount + Membership Fee - Discount`
  - `Due Amount = Amount Payable - Amount Collected`
- Prevents negative dues, supports full, partial, and pending payments.

### 4. 3-Step Streamlined Member Enrollment
- **Step 1**: Basic info (Name, Phone, Gender, Batch: Morning / Noon / Evening / Night).
- **Step 2**: Membership plan selection & auto expiry date calculation.
- **Step 3**: Fee breakdown, discount, amount collected, payment mode.
- Instant WhatsApp welcome message trigger upon enrollment.

### 5. Membership Expiry Automation
- Automatic status calculation:
  - `Active`
  - `Expiring Soon` (Within 7 days)
  - `Expired`
- Real-time filters by status and workout batch.

### 6. WhatsApp Reminders
- Modular integration (`services/whatsappService.ts`) ready for WhatsApp Cloud API.
- Dynamic variable replacement:
  - `{member_name}`, `{gym_name}`, `{plan_name}`, `{amount}`, `{due_amount}`, `{expiry_date}`
- One-click trigger for Welcome, Due Reminders, Expiring Alerts, and Renewal Confirmations.

### 7. Invoices & Receipts
- Printable, professional receipt with Gym branding, invoice number, fee breakdown, and payment mode.
- Direct share to member via WhatsApp.

### 8. Analytics & Reports
- **Revenue**: Today, This Week, This Month, Custom Date Range.
- **Members**: Total, Active, Expired, New This Month, Plan-wise distribution.
- **Payments**: Cash vs Online collection, total pending balance.
- 100% computed from real Supabase data.

### 9. Bulk CSV Import & Export
- Import members in bulk with validation of headers, phones, batches, and gender.
- One-click CSV export of all members, payments, and financial summaries.

---

## 🛠️ Tech Stack

- **Frontend**: React 18, TypeScript, Tailwind CSS, Lucide Icons, Date-fns
- **Backend / Database**: Supabase PostgreSQL with Row Level Security (RLS)
- **Authentication**: Supabase Auth (Email + Password session persistence)
- **Mobile Engine**: Capacitor 6 with native Android Studio Gradle project (`android/`)
- **Native Plugins**: `@capacitor/app`, `@capacitor/status-bar`, `@capacitor/share`, `@capacitor/haptics`

---

## 📁 Directory Structure

```text
gymstax/
├── android/                   # Native Android Studio Gradle Project
│   ├── app/
│   │   ├── src/main/
│   │   │   ├── AndroidManifest.xml
│   │   │   └── res/values/strings.xml
│   └── build.gradle
├── public/                    # Logos, SVG assets
├── src/
│   ├── components/
│   │   ├── common/            # Button, Input, Modal, Badge, EmptyState, Loader, ReceiptModal
│   │   ├── layout/            # Navbar, Sidebar, BottomNav
│   │   ├── members/           # AddMemberModal, EditMemberModal, MemberDetailsModal
│   │   ├── payments/          # CollectPaymentModal
│   │   ├── plans/             # PlanModal
│   │   └── reminders/         # ReminderModal
│   ├── context/
│   │   ├── AuthContext.tsx    # Supabase session management & profile loading
│   │   └── GymContext.tsx     # Gym state, modals, quick action triggers, notifications
│   ├── lib/
│   │   └── supabase.ts        # Supabase client singleton
│   ├── pages/
│   │   ├── LoginPage.tsx
│   │   ├── SignupPage.tsx
│   │   ├── DashboardPage.tsx
│   │   ├── MembersPage.tsx
│   │   ├── PlansPage.tsx
│   │   ├── PaymentsPage.tsx
│   │   ├── RemindersPage.tsx
│   │   ├── ReportsPage.tsx
│   │   ├── ImportExportPage.tsx
│   │   └── SettingsPage.tsx
│   ├── services/              # Clean API & Data Access Layer
│   │   ├── authService.ts
│   │   ├── gymService.ts
│   │   ├── memberService.ts
│   │   ├── planService.ts
│   │   ├── paymentService.ts
│   │   ├── reminderService.ts
│   │   ├── reportService.ts
│   │   ├── whatsappService.ts
│   │   └── exportImportService.ts
│   ├── types/
│   │   └── index.ts           # Domain models & TypeScript definitions
│   └── utils/
│       ├── calculations.ts    # Real-time fee & status formulas
│       ├── formatters.ts      # Currency, dates, template variable replacements
│       └── validators.ts      # Phone, email, CSV parser
├── supabase/
│   └── schema.sql             # Full PostgreSQL DDL, Triggers, Functions, & RLS Policies
├── capacitor.config.ts        # Capacitor configuration
├── tailwind.config.js         # Theme styling & gym color palette
├── vite.config.ts             # Bundler configuration
└── package.json
```

---

## ⚡ Quick Start

### 1. Database Setup
1. Open your Supabase Dashboard: [https://supabase.com/dashboard](https://supabase.com/dashboard)
2. Go to the **SQL Editor**.
3. Copy and run the entire SQL script from `supabase/schema.sql`.

### 2. Environment Configuration
Verify your `.env` file in the root directory:
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```

### 3. Run Web App Locally
```bash
# Start development server
pnpm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 4. Build for Production
```bash
pnpm run build
```

### 5. Run & Sync Android App
```bash
# Sync web bundle and Capacitor plugins to Android project
pnpm run cap:sync

# Open Android Studio to build APK or run on connected device/emulator
pnpm run cap:android
```

Or build the debug APK directly via command line:
```bash
cd android
./gradlew assembleDebug
```
The output APK will be generated at `android/app/build/outputs/apk/debug/app-debug.apk`.
