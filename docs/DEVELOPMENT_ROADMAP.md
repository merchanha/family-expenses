# Tandem Finance — Development Roadmap

**Version:** 1.0  
**Product:** Tandem Finance  
**Aligned with:** `docs/PRODUCT_OVERVIEW.md`, `docs/BUSINESS_RULES.md`, `docs/design/`  
**Purpose:** Implementation plan, data model, and Linear-ready milestones/issues

---

## 1. Goals

Build an MVP that two partners can use to:

1. Share one household **Shared Space**
2. Track income and expenses with partner attribution
3. Manage **Categories & Budgets** (joint envelopes)
4. Compare monthly progress
5. Get alerts, savings goals, and AI Insights (Tandem Co-pilot)

Design mockups may show bank sync, vaults, APY, and autopilot. Those stay **out of MVP** unless explicitly promoted later.

---

## 2. Tech Stack

| Layer | Choice |
|---|---|
| Frontend | React SPA on Vite (decided in P0, see §11 Decisions) |
| UI | Tailwind CSS + shadcn/ui |
| Data fetching / cache | TanStack Query |
| Forms / validation (FE) | React Hook Form + Zod (recommended) |
| Backend | NestJS |
| ORM | Prisma |
| Database | PostgreSQL |
| Auth | JWT (access + refresh), email/password |
| API style | REST (OpenAPI optional) |
| Money storage | `Decimal` in Prisma / `NUMERIC` in PostgreSQL — never floating point |
| Default currency | ARS |

### Suggested repo layout

```text
family-expenses/
  apps/
    web/                 # React + Tailwind + shadcn + TanStack Query
    api/                 # NestJS + Prisma + JWT
  packages/
    shared/              # shared Zod schemas / DTO types (optional later)
  docs/
```

Monorepo is optional. A simple `frontend/` + `backend/` split is fine for MVP.

---

## 3. Architecture Overview

```text
┌──────────────────────────┐
│  React (shadcn/Tailwind) │
│  TanStack Query          │
└────────────┬─────────────┘
             │ JWT Bearer
             ▼
┌──────────────────────────┐
│  NestJS API              │
│  Auth / Household guards │
│  Domain modules          │
└────────────┬─────────────┘
             │ Prisma
             ▼
┌──────────────────────────┐
│  PostgreSQL              │
└──────────────────────────┘
```

### Backend module map (NestJS)

| Module | Responsibility |
|---|---|
| `AuthModule` | Register, login, refresh, logout, password reset |
| `UsersModule` | Profile |
| `HouseholdsModule` | Shared Space, members, invites, default split |
| `CategoriesModule` | Envelopes CRUD + defaults seed |
| `TransactionsModule` | Income/expense CRUD, filters |
| `BudgetsModule` | Monthly category budgets + utilization |
| `SummariesModule` | Dashboard / period aggregates |
| `ProgressModule` | MoM comparisons |
| `NotificationsModule` | Alerts CRUD + read state |
| `SavingsModule` | Goals + contributions |
| `AiModule` | Co-pilot summaries / Q&A (Phase 6) |

### Frontend route map (aligned with design)

| Route | Screen |
|---|---|
| `/sign-in` | Sign In |
| `/create-account` | Create Account |
| `/reset-password` | Reset Password |
| `/` or `/dashboard` | Dashboard |
| `/transactions` | Transactions |
| `/categories` | Categories & Budgets |
| `/progress` | Financial Progress |
| `/goals` | Savings Goals |
| `/insights` | AI Insights |
| `/notifications` | Notifications |
| `/settings` | Settings & Household |

---

## 4. Data Model (Prisma / PostgreSQL)

Conceptual model from the PRD, made implementation-ready.

### 4.1 Entity relationship (MVP)

```text
User ──< HouseholdMember >── Household
Household ──< HouseholdInvite
Household ──< Category ──< Budget
Household ──< Transaction >── Category
Household ──< SavingsGoal ──< SavingsContribution >── User
Household ──< Notification
User ──< PasswordResetToken
```

### 4.2 Enums

```prisma
enum TransactionType {
  INCOME
  EXPENSE
}

enum PartnerSlot {
  PARTNER_1
  PARTNER_2
}

enum HouseholdMemberRole {
  OWNER
  MEMBER
}

enum InviteStatus {
  PENDING
  ACCEPTED
  EXPIRED
  REVOKED
}

enum SavingsGoalStatus {
  ACTIVE
  COMPLETED
  ARCHIVED
}

enum NotificationType {
  BUDGET_THRESHOLD
  SPENDING_INCREASE
  GOAL_MILESTONE
  PARTNER_ACTIVITY
  SYSTEM
}
```

### 4.3 Prisma schema sketch

```prisma
model User {
  id           String   @id @default(cuid())
  name         String
  email        String   @unique
  passwordHash String
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  memberships          HouseholdMember[]
  createdTransactions  Transaction[]      @relation("CreatedBy")
  paidTransactions     Transaction[]      @relation("PaidBy")
  contributions        SavingsContribution[]
  passwordResetTokens  PasswordResetToken[]
  notifications        Notification[]
}

model Household {
  id                 String   @id @default(cuid())
  name               String
  defaultCurrency    String   @default("ARS")
  /// Partner 1 share as percent, e.g. 50 means 50/50
  defaultSplitPartner1Percent Int @default(50)
  createdAt          DateTime @default(now())
  updatedAt          DateTime @updatedAt

  members        HouseholdMember[]
  invites        HouseholdInvite[]
  categories     Category[]
  budgets        Budget[]
  transactions   Transaction[]
  savingsGoals   SavingsGoal[]
  notifications  Notification[]
}

model HouseholdMember {
  id          String              @id @default(cuid())
  householdId String
  userId      String
  role        HouseholdMemberRole @default(MEMBER)
  partnerSlot PartnerSlot
  displayName String?
  /// Hex or token for partner chip color
  displayColor String?
  joinedAt    DateTime            @default(now())

  household Household @relation(fields: [householdId], references: [id], onDelete: Cascade)
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([householdId, userId])
  @@unique([householdId, partnerSlot])
  @@index([userId])
}

model HouseholdInvite {
  id          String       @id @default(cuid())
  householdId String
  email       String
  token       String       @unique
  status      InviteStatus @default(PENDING)
  invitedById String
  expiresAt   DateTime
  createdAt   DateTime     @default(now())

  household Household @relation(fields: [householdId], references: [id], onDelete: Cascade)

  @@index([email, status])
}

model PasswordResetToken {
  id        String   @id @default(cuid())
  userId    String
  token     String   @unique
  expiresAt DateTime
  usedAt    DateTime?
  createdAt DateTime @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model Category {
  id          String          @id @default(cuid())
  householdId String
  name        String
  description String?
  icon        String?
  color       String?
  type        TransactionType
  isDefault   Boolean         @default(false)
  isActive    Boolean         @default(true)
  createdAt   DateTime        @default(now())
  updatedAt   DateTime        @updatedAt

  household    Household     @relation(fields: [householdId], references: [id], onDelete: Cascade)
  transactions Transaction[]
  budgets      Budget[]

  @@index([householdId, type, isActive])
}

model Budget {
  id              String   @id @default(cuid())
  householdId     String
  categoryId      String
  amount          Decimal  @db.Decimal(14, 2)
  currency        String   @default("ARS")
  month           Int      // 1-12
  year            Int
  /// Optional Partner 1 percent for this envelope; null = use household default
  splitPartner1Percent Int?
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  household Household @relation(fields: [householdId], references: [id], onDelete: Cascade)
  category  Category  @relation(fields: [categoryId], references: [id], onDelete: Restrict)

  @@unique([householdId, categoryId, month, year])
  @@index([householdId, year, month])
}

model Transaction {
  id              String          @id @default(cuid())
  householdId     String
  categoryId      String
  createdById     String
  paidById        String?
  description     String
  amount          Decimal         @db.Decimal(14, 2)
  currency        String          @default("ARS")
  type            TransactionType
  paymentMethod   String?
  notes           String?
  transactionDate DateTime        @db.Date
  createdAt       DateTime        @default(now())
  updatedAt       DateTime        @updatedAt

  household Household @relation(fields: [householdId], references: [id], onDelete: Cascade)
  category  Category  @relation(fields: [categoryId], references: [id], onDelete: Restrict)
  createdBy User      @relation("CreatedBy", fields: [createdById], references: [id])
  paidBy    User?     @relation("PaidBy", fields: [paidById], references: [id])

  @@index([householdId, transactionDate])
  @@index([householdId, type, transactionDate])
  @@index([householdId, categoryId, transactionDate])
  @@index([householdId, paidById, transactionDate])
}

model SavingsGoal {
  id                   String            @id @default(cuid())
  householdId          String
  name                 String
  description          String?
  targetAmount         Decimal           @db.Decimal(14, 2)
  /// Derived from contributions in application logic; may also be cached
  currentAmount        Decimal           @default(0) @db.Decimal(14, 2)
  currency             String            @default("ARS")
  targetDate           DateTime?         @db.Date
  status               SavingsGoalStatus @default(ACTIVE)
  splitPartner1Percent Int?
  createdAt            DateTime          @default(now())
  updatedAt            DateTime          @updatedAt

  household     Household             @relation(fields: [householdId], references: [id], onDelete: Cascade)
  contributions SavingsContribution[]

  @@index([householdId, status])
}

model SavingsContribution {
  id               String   @id @default(cuid())
  savingsGoalId    String
  userId           String
  amount           Decimal  @db.Decimal(14, 2)
  contributionDate DateTime @db.Date
  notes            String?
  createdAt        DateTime @default(now())

  savingsGoal SavingsGoal @relation(fields: [savingsGoalId], references: [id], onDelete: Cascade)
  user        User        @relation(fields: [userId], references: [id])

  @@index([savingsGoalId, contributionDate])
}

model Notification {
  id          String           @id @default(cuid())
  householdId String
  userId      String?          // null = visible to whole household
  type        NotificationType
  title       String
  description String
  /// Optional links: categoryId, budgetId, transactionId, goalId
  metadata    Json?
  isRead      Boolean          @default(false)
  dedupeKey   String?          // prevent duplicate alerts for same event
  createdAt   DateTime         @default(now())

  household Household @relation(fields: [householdId], references: [id], onDelete: Cascade)
  user      User?     @relation(fields: [userId], references: [id])

  @@unique([householdId, dedupeKey])
  @@index([householdId, isRead, createdAt])
}
```

### 4.4 Calculation notes (must match business rules)

| Metric | Formula |
|---|---|
| Net Cash Flow Buffer | `Σ income − Σ expenses` |
| Available Balance (after savings) | `Σ income − Σ expenses − Σ savings contributions` |
| Savings rate | `(income − expenses) / income × 100` (unavailable if income = 0) |
| Budget utilization | `category expenses / budget × 100` |
| Budget status | &lt;80% within, 80–99.99% approaching, ≥100% exceeded |
| Goal progress | `currentSaved / target × 100` |

Period aggregates use **`transactionDate`**, not `createdAt`.

---

## 5. How this maps to Linear

Use each **Phase** below as a **Linear Milestone**.

Use each **Issue** as a Linear issue.

### Suggested Linear labels

- `phase-0` … `phase-6`
- `frontend` / `backend` / `fullstack`
- `auth` / `data-model` / `api` / `ui` / `ai`
- `blocked` / `spike`

### Issue ID convention (for docs → Linear)

`P{phase}-{nnn}` e.g. `P0-001`, `P2-014`

When creating issues in Linear, put the ID in the title prefix:  
`[P1-003] Implement household invite accept flow`

### Milestone Definition of Done (every phase)

- Backend endpoints covered by basic tests or manual API checklist
- UI matches design intent for that phase (light theme, partner chips where relevant)
- Household isolation enforced server-side
- Calculations match `BUSINESS_RULES.md`
- No floating-point money math

---

## 6. Phases & Issues

---

### Milestone P0 — Project Foundation

**Goal:** Runnable apps, DB, CI basics, design tokens wired.

| ID | Issue | Area | Notes |
|---|---|---|---|
| P0-001 | Scaffold NestJS API with Prisma + PostgreSQL | backend | Env config, health check |
| P0-002 | Define Prisma schema (MVP models + enums) | backend | From §4 |
| P0-003 | Initial migration + seed defaults (expense/income categories template) | backend | |
| P0-004 | Scaffold React app with Tailwind + shadcn | frontend | |
| P0-005 | Add TanStack Query + API client + auth token storage | frontend | |
| P0-006 | Port design tokens (colors, typography) from DESIGN.md | frontend | Hanken Grotesk + Inter |
| P0-007 | App shell: sidebar, header chrome, empty authenticated layout | frontend | Match design nav |
| P0-008 | Shared Zod DTOs / validation strategy | fullstack | Align FE/BE |
| P0-009 | Decide FE hosting model (Vite SPA vs Next) + document | spike | Prefer one choice |
| P0-010 | Local docker-compose for PostgreSQL | backend | |

**Exit criteria:** `web` talks to `api` health endpoint; schema migrated; design shell renders.

---

### Milestone P1 — Auth & Household (Shared Space)

**Goal:** Two users can register, form a household, and invite a partner.

| ID | Issue | Area | Notes |
|---|---|---|---|
| P1-001 | User register (email/password) API | backend | Hash passwords (argon2/bcrypt) |
| P1-002 | Login + JWT access/refresh + logout | backend | |
| P1-003 | Password reset request + confirm | backend | Email can be stubbed/logged in MVP |
| P1-004 | Auth guards + current-user decorator | backend | |
| P1-005 | Create household + first member as OWNER / PARTNER_1 | backend | |
| P1-006 | Partner invite create/accept/revoke | backend | |
| P1-007 | Get household members + default split | backend | |
| P1-008 | Update profile + household settings (name, default split, currency) | backend | |
| P1-009 | Sign In screen | frontend | Design: `sign_in_tandem_finance` |
| P1-010 | Create Account screen (+ optional invite email) | frontend | Design: `create_account_tandem_finance` |
| P1-011 | Reset Password screen | frontend | Design: `reset_password_tandem_finance` |
| P1-012 | Auth route guards + session bootstrap | frontend | |
| P1-013 | Settings & Household page (basic) | frontend | Profile, invite, split |
| P1-014 | Sidebar household members + 50/50 indicator | frontend | |

**Exit criteria:** Couple can create Shared Space, both can sign in, isolation by household works.

---

### Milestone P2 — Transactions & Categories

**Goal:** Core money tracking with partner attribution.

| ID | Issue | Area | Notes |
|---|---|---|---|
| P2-001 | Seed default categories on household create | backend | |
| P2-002 | Categories CRUD + deactivate (no hard delete if used) | backend | |
| P2-003 | Transactions CRUD with type/category/date validation | backend | amount > 0 |
| P2-004 | Transaction filters (type, category, paidBy, date range, search) | backend | |
| P2-005 | Period summary endpoint (income, expenses, net cash flow buffer) | backend | |
| P2-006 | Partner-scoped summary/filter query params | backend | All Shared / Partner |
| P2-007 | Categories list UI (basic, before budgets polish) | frontend | |
| P2-008 | Transactions list + search/filters | frontend | Design list patterns |
| P2-009 | Add/Edit Transaction modal (Expense \| Income, Who paid) | frontend | Design: `transactions_add_expense_modal` |
| P2-010 | Global **New Expense** CTA + ⌘K shortcut | frontend | |
| P2-011 | Partner attribution chips | frontend | |
| P2-012 | Partner filter + month picker in chrome | frontend | |
| P2-013 | Dashboard v1 KPIs from summary API | frontend | Design: `main_dashboard` KPIs |
| P2-014 | Enforce category type matches transaction type | fullstack | Business rule |

**Exit criteria:** Partners can log income/expenses, filter by person/month, see correct totals.

---

### Milestone P3 — Budgets, Dashboard Charts & Financial Progress

**Goal:** Envelopes with utilization + progress comparisons.

| ID | Issue | Area | Notes |
|---|---|---|---|
| P3-001 | Budgets upsert per category/month/year | backend | |
| P3-002 | Budget utilization endpoint (spent, remaining, %) | backend | Status bands 80/100 |
| P3-003 | Dashboard charts data (cash flow trajectory, by category) | backend | |
| P3-004 | Financial Progress comparison endpoint (MoM / 3 / 6) | backend | Equivalent-period rule |
| P3-005 | Categories & Budgets screen (Joint Envelopes UI) | frontend | Design: `categories_monthly_budgets` |
| P3-006 | Envelope edit drawer (threshold + optional split %) | frontend | |
| P3-007 | Budget status colors (green/amber/rose) | frontend | |
| P3-008 | Dashboard charts + recent activity | frontend | |
| P3-009 | Financial Progress screen | frontend | Design: `financial_progress_comparison` |
| P3-010 | Export CSV for progress (optional stretch) | fullstack | Can defer |

**Exit criteria:** Users set budgets, see utilization, compare months accurately.

---

### Milestone P4 — Notifications & Alerts

**Goal:** Proactive alerts without spam.

| ID | Issue | Area | Notes |
|---|---|---|---|
| P4-001 | Notification model + list/mark-read APIs | backend | |
| P4-002 | Budget threshold alert generator (80%, 90%, 100%+) | backend | Use `dedupeKey` |
| P4-003 | Spending increase alert generator | backend | Significant MoM change |
| P4-004 | Notification evaluation job/hook after transaction/budget changes | backend | Sync or queue |
| P4-005 | Notifications center UI + filters | frontend | Design: `notifications_financial_alerts_center` |
| P4-006 | Header unread badge + mark all as read | frontend | |
| P4-007 | Alert preferences (basic on/off) | fullstack | Can be minimal |
| P4-008 | Deep-link notification → category/budget/transaction | frontend | |

**Exit criteria:** Real alerts appear for budget thresholds and spending increases; no duplicate spam.

---

### Milestone P5 — Savings Goals

**Goal:** Shared goals with contributions that are not ordinary expenses.

| ID | Issue | Area | Notes |
|---|---|---|---|
| P5-001 | Savings goals CRUD | backend | |
| P5-002 | Contributions CRUD + recompute `currentAmount` | backend | |
| P5-003 | Available balance after savings in summary API | backend | Business rule |
| P5-004 | Goal milestone notifications | backend | |
| P5-005 | Savings Goals list + progress UI | frontend | Design: `savings_goals_milestones` |
| P5-006 | Create New Goal modal | frontend | Design: `savings_goals_create_new_goal_modal` |
| P5-007 | Add contribution flow | frontend | |
| P5-008 | Dashboard Savings & Investing KPI wiring | frontend | |

**Exit criteria:** Goals track progress; contributions affect available-after-savings, not expense totals.

---

### Milestone P6 — AI Insights (Tandem Co-pilot)

**Goal:** Useful recommendations only after financial math is trustworthy.

| ID | Issue | Area | Notes |
|---|---|---|---|
| P6-001 | Household finance context assembler (period aggregates + top categories) | backend | |
| P6-002 | Monthly summary generation endpoint | backend | |
| P6-003 | Conversational Q&A endpoint (scoped to household data) | backend | Provider TBD |
| P6-004 | Spending analysis + savings suggestion prompts | backend | No auto-writes |
| P6-005 | AI Insights page + Co-pilot chat UI | frontend | Design: `ai_financial_insights` |
| P6-006 | Dashboard AI nudge banner | frontend | Suggestions only |
| P6-007 | Safety: refuse invented numbers; log prompts without leaking cross-household data | backend | |
| P6-008 | Feature flag AI for staged rollout | fullstack | |

**Exit criteria:** Co-pilot answers from real data; cannot mutate transactions/budgets/goals.

---

### Milestone P7 — Internationalization (Spanish / English)

**Goal:** The whole app in Spanish (default) and English, chosen per person. Added after the MVP plan on 2026-11-30 at the user's request.

**User decisions (2026-11-30):** react-i18next (`i18next` + `react-i18next`); the language is saved on the account (`User.locale`), with a browser-saved choice on the sign-in pages and Spanish otherwise; alerts store structured values and the web renders them in the viewer's language; money, dates and numbers follow the language (`es-AR` / `en-US`), still in ARS.

| ID | Issue | Area | Notes |
|---|---|---|---|
| P7-DEC | Terminology glossary, register, default category names, AI summary cache per language | product | FOR-116 |
| P7-001 | User language preference on the account | backend | FOR-117, migration |
| P7-002 | Structured alert data (type + values) | backend | FOR-118, supersedes the English snapshot of #29 for new rows |
| P7-003 | Co-pilot answers in the user's language; grounding in both formats | backend | FOR-119, closes FOR-114 |
| P7-004 | Stable error codes for user-facing API errors | backend | FOR-120 |
| P7-005 | i18n foundation, detection, locale-aware formatters | frontend | FOR-121 |
| P7-006 | Translate every screen, form and validation message | frontend | FOR-122 |
| P7-007 | Language switcher (Settings + sign-in pages) | frontend | FOR-123 |
| P7-008 | Alerts and API errors rendered in the viewer's language | frontend | FOR-124 |

**Exit criteria:** Every screen, alert, error and Co-pilot answer appears in the viewer's language; Spanish by default; the choice follows the account.

---

### Milestone P8 — Responsive Audit

**Goal:** Audit the whole app and make it fully responsive, from phones to wide desktops, in Spanish and English. Added on 2026-12-02 at the user's request. The lead finishes with a check in real Chrome using the Claude in Chrome extension.

| ID | Issue | Area | Notes |
|---|---|---|---|
| P8-DEC | Responsive rules: widths, mobile nav, tables, charts, dialogs, touch targets | product | FOR-130 |
| P8-001 | Responsive audit of every route, dialog and sheet | frontend | FOR-131 |
| P8-002 | App shell: navigation, header, page layout | frontend | FOR-132 |
| P8-003 | Data views: lists, tables, KPI grids | frontend | FOR-133 |
| P8-004 | Charts | frontend | FOR-134 |
| P8-005 | Forms, dialogs, sheets, touch targets | frontend | FOR-135 |
| P8-CHROME | Final check in real Chrome with the Claude extension | qa | FOR-138 |

**Exit criteria:** Every route, dialog, sheet and chart works at 360, 390, 430, 768, 1024, 1280 and 1440px in ES and EN, with no page-level horizontal scroll, no clipped content and touch targets of at least 44px. QA, PO and the Chrome check pass.

### Milestone P9 — Deploy (free tier)

**Goal:** put the app online for the couple for $0 a month, with no credit card on any service. Added on 2026-12-08 and revised on 2026-12-19, both at the user's request. The stack is Cloudflare Pages (web, plus an `/api` proxy), Render's free web service (API), Neon Free (Postgres) and a Google Apps Script mail relay. The decisions are recorded in §11.

| ID | Issue | Area | Notes |
|---|---|---|---|
| P9-DEC | Record the free-tier deploy decisions | product | FOR-143 |
| P9-001 | API on Render: Docker image, render.yaml, liveness endpoint | backend | FOR-144 |
| P9-002 | Neon: pooled and direct connections, migrations on deploy | backend | FOR-145 |
| P9-003 | Render auto-deploy after CI passes | backend | FOR-146 |
| P9-004 | Cloudflare Pages: build, `/api` proxy, SPA routing, security headers | frontend | FOR-147 |
| P9-005 | Keep-awake cron Worker | frontend | FOR-150 |
| X-009 | Mail relay, required production env, request logging | backend | FOR-104 |
| X-017 | Security hardening follow-ups | backend | FOR-113 |
| P9-QA | Production smoke test | qa | FOR-148 |
| P9-AC | Accept the production deployment | product | FOR-149 |

**Exit criteria:**
- Both partners use the app at the production URL.
- Invite and reset emails arrive.
- Sign-in survives reloads on iPhone Safari and Chrome.
- Migrations run on deploy.
- No secret is in the repo or the web bundle.
- $0 spent and no card on file.

The user creates every account and secret. Agents never handle real credentials.

---

## 7. Cross-cutting work (create as ongoing Linear issues/labels)

| ID | Issue | When |
|---|---|---|
| X-001 | Household authorization middleware on every domain route | From P1 onward |
| X-002 | Consistent money formatting (ARS locale, tabular nums) | From P2 |
| X-003 | Empty / loading / error states for all screens | Each UI phase |
| X-004 | Mobile responsive pass for shell + primary flows | After P2 |
| X-005 | E2E happy path: register → invite → add expense → budget → alert | After P4 |
| X-006 | Security review: JWT storage, CORS, rate limits on auth | Before “MVP done” |
| X-007 | OpenAPI / API docs for frontend contract | Optional from P1 |

---

## 8. Post-MVP (do not put in MVP milestones)

Keep as a separate Linear project or backlog label `post-mvp`:

- Bank sync / imports
- Receipt uploads & Instant Receipt Drop
- Per-transaction settlement ledgers
- Partner approval workflows
- Recurring transactions + payment reminders
- Multi-currency conversion
- Passkeys / SSO
- Savings autopilot, round-ups, APY vaults
- Advanced AI What-If / Autopilot money movement
- PDF reports

---

## 9. Suggested Linear creation order

1. Create project **Tandem Finance MVP**
2. Create milestones **P0 … P6** with descriptions from §6
3. Create labels listed in §5
4. Create issues from tables (title = `[ID] Title`, description = Notes + acceptance from phase exit criteria)
5. Set milestone + labels per issue
6. Order issues inside each milestone by dependency (backend before dependent frontend when blocked)

### Example Linear issue body template

```md
## Context
Phase: P2 — Transactions & Categories
Refs: PRODUCT_OVERVIEW §3.3, BUSINESS_RULES §2, design/transactions_add_expense_modal

## Scope
- …

## Acceptance criteria
- [ ] …
- [ ] Matches business rules for amount > 0 and category type compatibility
- [ ] Household isolation enforced

## Out of scope
- …
```

---

## 10. MVP “done” checklist

- [ ] P0–P5 complete (P6 can ship shortly after if data quality is proven)
- [ ] Two real users can run a month of household finances
- [ ] Dashboard KPIs match SQL aggregates
- [ ] Budgets alert at 80 / 90 / 100+
- [ ] Savings contributions excluded from ordinary expenses
- [ ] Design navigation and primary screens implemented
- [ ] No bank/vault/autopilot claims in production UI unless implemented

---

## 11. Open decisions (resolve in P0)

1. **React SPA (Vite) vs Next.js** — SPA is enough for MVP; Next helps if SSR/SEO matters later.
2. **Email provider** for invites/password reset (Resend, SES, or console stub).
3. **AI provider** for Phase 6 (OpenAI / Anthropic / local) and cost limits.
4. **Monorepo tool** (pnpm workspaces / Turborepo) vs two repos.
5. **Refresh token storage** (httpOnly cookie vs memory + refresh rotation).

Document decisions in this file when chosen.

**Status (PO review, 2026-11-14):**

1. ✅ **Resolved**: React SPA on Vite (Decision #1).
2. ✅ **Resolved for dev** (console stub). ⏸ The production vendor (Resend vs SES) is **deferred** to a pre-production PO decision (Decision #2). *Superseded by #83 (P9): a Google Apps Script mail relay.*
3. ⏸ **Deferred to P6**: AI provider and cost limits (Decision #3).
4. ✅ **Resolved**: pnpm workspaces in a single repo (Decision #4).
5. ✅ **Resolved in P1 (2026-11-14)**: httpOnly refresh cookie with rotation (Decision #5). Password hashing: argon2id (Decision #8).

### Decisions (resolved in P0 — 2026-11-14, PO)

| # | Decision | Choice | Rationale |
|---|---|---|---|
| 1 | FE hosting model (P0-009) | **React SPA on Vite** | No SSR/SEO need for an authenticated household app; simpler deploy (static + API). Revisit only if public marketing pages need SSR. |
| 2 | Email provider | **Console stub for MVP dev** (`MailService` logs links); pick Resend/SES before production. *Production vendor superseded by #83 (P9).* | Unblocks P1 invites/reset without vendor lock-in. |
| 3 | AI provider | **Deferred to P6 PO decision** | Not needed until P6. |
| 4 | Monorepo tool | **pnpm workspaces** (`apps/api`, `apps/web`, `packages/shared`); no Turborepo for now | Minimal tooling; add Turbo later if build times warrant. |
| 5 | Refresh token storage | **Deferred to P1 PO decision.** P0 FE ships a swappable token-storage module (in-memory access token) | Decided alongside auth implementation. |
| 6 | Shared validation (P0-008) | **Zod schemas in `@tandem/shared`**; API validates with a Zod pipe, FE uses the same schemas with React Hook Form | One source of truth for DTOs. Money travels as **decimal strings** (e.g. `"1234.50"`), never JS numbers. |

Local ports: API `http://localhost:3001` (prefix `/api`), web `http://localhost:5173` (Vite proxies `/api` → 3001), PostgreSQL `localhost:5433` via `docker-compose.yml`.

**PO review of the table above (2026-11-14):**

- **#1 Vite SPA: confirmed.** All routes in §3 are behind auth, so SSR adds nothing. Vite is already scaffolded (`apps/web`).
- **#2 Console email stub: confirmed, with an amendment.** P0 has no code for this. `MailService` (console transport) is **built in P1**, with a transport interface so that a later switch to Resend or SES only changes config. Choosing the production vendor is a pre-production gate, not a P1 blocker. *Settled by #83 (P9).*
- **#3 AI provider deferred to P6: confirmed.** Cost limits are decided in the same P6 session. Until then, nothing in P0–P5 may depend on an LLM.
- **#4 pnpm workspaces: confirmed.** It matches the repo (`pnpm-workspace.yaml`: `apps/*`, `packages/*`). It is one repo, not two.
- **#5 Refresh token storage deferred to P1: confirmed.** The P0 in-memory `TokenStorage` (`apps/web/src/lib/auth/token-storage.ts`) can be swapped out and never uses localStorage. **PO leaning for P1:** an httpOnly, Secure, SameSite=Lax refresh cookie with rotation, plus the access token held in memory. This fits the same-origin `/api` proxy. P1 still makes the final call.
- **#6 Zod in `@tandem/shared`, money as decimal strings: confirmed, with an amendment.** The money string format is `^(0|[1-9]\d{0,11})(\.\d{1,2})?$`, at most 2 decimals, so it fits `NUMERIC(14,2)` / `Decimal(14,2)`. The API returns money as strings on output too, never as JSON numbers. Currency defaults to `ARS`.
- **Ports: confirmed.** API 3001 (3000 is often taken), web 5173 (`strictPort`), PostgreSQL on host port 5433, to avoid clashing with a local PG on 5432.
- **Added #7: CI is deferred.** The P0 goal says "CI basics", but no P0 issue covers it and the exit criteria don't need it. The repo has no CI and is not under git yet. **Follow-up for P1:** run `git init` and add a minimal CI workflow (`pnpm install`, `build`, `test`).

### Decisions (resolved in P1 — 2026-11-14, PO)

| # | Decision | Choice | Rationale |
|---|---|---|---|
| 5 | Refresh token storage (**supersedes the P0 deferral**) | **httpOnly refresh cookie with rotation.** Cookie `tandem_rt`, `Path=/api/auth`, `HttpOnly`, `Secure` in production, `SameSite` set by env (`Lax` locally, where Vite proxies `/api` same-origin; `None` + `Secure` in production, because Cloudflare Pages and Cloud Run are cross-site; *superseded by #79 (P9): production is same-origin and uses `Lax`*). Refresh tokens are opaque random values, stored **hashed (sha256)** in a new `RefreshToken` table and **rotated on every refresh**. Reusing a rotated token **revokes the whole token family**. CORS allows credentials only for `CORS_ORIGIN`. CSRF: `/auth/refresh` and `/auth/logout` require the header `X-Requested-With: tandem` (forces a preflight). Access JWT ~15 min, sent as `Authorization: Bearer`, held **in memory** on the web (never localStorage). Refresh lifetime ~30 days | Keeps the refresh token out of JS (XSS), survives reloads, and detects stolen tokens through rotation and reuse detection. The header check plus strict CORS covers CSRF for the cross-site production setup. |
| 8 | Password hashing | **argon2id** (`argon2` npm package) | Memory-hard, current OWASP recommendation. |

Approved dependencies for P1: API `@nestjs/jwt`, `@nestjs/throttler`, `cookie-parser`, `argon2`; web `react-hook-form`, `@hookform/resolvers`. No Passport.

P0 follow-ups are in P1 scope: the console `MailService` (#2 amendment), git + minimal CI (#7), and the category unique-active-name rule.

### Decisions (resolved in P2 — 2026-11-21, PO)

| # | Decision | Choice | Rationale |
|---|---|---|---|
| 9 | 4th dashboard KPI | **Savings rate** until P5; "Savings & Investing" returns with contributions | Contributions don't exist before P5. |
| 10 | Who paid | Defaults to the **signed-in user**. The mockup's "Split 50/50" is stored as **Shared** (`paidById` null) | No settlements in MVP; the split is display/planning only. |
| 11 | Partner filter and Shared rows | A partner filter **excludes Shared** rows; savings rate uses the same filtered set | BUSINESS_RULES §4. |
| 12 | Category lifecycle | Category `type` is **immutable** after creation. A used category is **deactivated** (it stays on history but can't be newly assigned); an unused one is deleted. `DELETE /api/categories/:id` returns `{ result: DELETED \| DEACTIVATED }` | Keeps historical transactions consistent with their category. |
| 13 | Category icons | Stored as **Material Symbols names** (matching the design); the web maps them to lucide icons with a tag fallback | Icon names stay stable across icon libraries. |
| 14 | Locale | UI dates are **English** ("November 2026", "21 Nov 2026"); money and percentages are **es-AR** | English UI with ARS formatting. |
| 15 | Data freshness | TanStack Query **refetches on window focus**; `staleTime` stays 30s | A partner's changes appear when you return to the app. |

Dependency added in P2: API `decimal.js` (domain money math, as planned in `apps/api/CLAUDE.md`).

Follow-ups: FOR-105 (refresh shares the auth throttle; fix in P3) and FOR-106 (route-level code splitting, P3).

### Decisions (resolved in P3 — 2026-11-21, PO)

| # | Decision | Choice | Rationale |
|---|---|---|---|
| 16 | Financial Progress comparison (FOR-57) | **Anchor month M** (`year`+`month`, default = current month in the household timezone) and `window=MOM\|3M\|6M` (default `MOM`). **Year-to-Date is out of P3.** A future month returns `422`. **Equivalent period:** if M is the current month, *current* = M days 1..N, where N = today's day in the household timezone, and *previous* = M−1 days 1..min(N, last day of M−1). This handles the clamp, e.g. Mar 1–31 vs Feb 1–28/29. If M is a past month, *current* = all of M and *previous* = all of M−1. **KPI cards and the category matrix always compare M with M−1** using this rule. `window` changes only the **trend series**: one row per calendar month for the last 2/3/6 months ending at M (`month`, `income`, `expenses`, `netCashFlowBuffer`, `isPartial`). Past months are full; M is days 1..N when in progress. **"Savings" before P5** = Net Cash Flow Buffer (`income − expenses`) and savings rate. There are no contributions yet. **Variation:** income and expenses `%` = `(cur − prev) / prev × 100`, `null` when prev = 0. Net Cash Flow Buffer shows the amount delta, and its `%` is `null` when prev ≤ 0. Savings rate shows a **percentage-point delta** (`cur − prev`), `null` if either side is `null`. **Category rows:** expense categories with a non-zero total in *either* period, including inactive ones. Fields: `category` (id, name, icon, color, isActive), `current`, `previous`, `varianceAmount` (`cur − prev`), `variancePercent` (`null` when prev = 0). Sorted by `current` desc, then name. The All / Increases / Decreases chips filter on the web side. The response returns both resolved periods (`current.from/to`, `previous.from/to`) so the UI can label them, e.g. "Nov 1–21 vs Oct 1–21". **The partner filter applies to everything** (paid by; Shared excluded, #11). | BUSINESS_RULES §6. One comparison rule is easy to test and explain. Averages across 3 or 6 months are not needed for the MVP. |
| 17 | Dashboard charts (FOR-56) | One `summaries` endpoint for the selected month (+ `partner`). **Cash-flow trajectory:** one point per day, `date`, `cumulativeIncome`, `cumulativeExpenses` (actuals only). Past month: day 1..last day. Current month: day 1..today (household tz). **No projection, forecast, burn rate, daily average or peak day.** **Spending by category:** expense total per category, with `sharePercent` = category / total expenses × 100 (2 dp, half-up; shares may not add up to exactly 100.00). Sorted desc, all categories with spend > 0, including inactive. The API does all grouping. The web never sums money. **The budget ring becomes a "Budget Utilization" card:** total budgeted vs spent **in budgeted categories only**, with utilization % and a status band. It reuses the envelope summary from #18. With no budgets it shows an empty state with a "Set budgets" link to `/categories`. The per-partner ring and the "X owes Y" text are dropped. **Recent activity:** the latest 5 transactions in the period from the existing transactions list, plus "View all" → `/transactions`. | Actuals only. All money math stays in the API. |
| 18 | Budgets (FOR-54/55) | **One budget per expense category per month** (existing `@@unique`). Upsert by `categoryId + year + month`. `amount` is a money string **> 0**. Optional `splitPartner1Percent`. **Delete** removes the budget for good (no transaction references it). **Income category → 422.** **Inactive category:** a new budget → 422. An existing budget stays visible and editable for that month. Another household's category → 404. Past and future months can be edited (rule 9). **No implicit carryover.** P3 includes an explicit **"Copy last month's budgets"** action (it replaces the mockup's "Auto-Adjust from Past Month"). It copies M−1's budgets for **active** expense categories that have no budget in M yet, **never overwrites**, and returns the number created. **Envelope list for a month** (+ `partner`): every active expense category, plus inactive ones that have a budget or spend that month. Each row has `budget` (id, amount, splitPartner1Percent) or `null`, `spent`, `remaining` (`budget − spent`, negative when over; `null` with no budget), `utilization` (`null` with no budget) and `status` (`WITHIN \| APPROACHING \| EXCEEDED`, or `null`). Rows without a budget are **still listed**, with spent shown. **Status comes from the rounded 2-dp utilization**, so what the user sees matches the band (79.996 → "80.00" → APPROACHING). **Utilization uses partner-filtered expenses.** **Envelope summary KPIs:** `monthlyAllocation` (Σ budgets), `consumed` (Σ spent in budgeted categories), `consumedPercent` (`null` with no budgets) with a status band, and `remaining` (allocation − consumed). The web may show "N days left" as a date calculation only. Pacing, the safe pool per day, "vs Sept", the discretionary surplus, Quick Rebalance, Alerts and roll-over are **out**. | BUSINESS_RULES §3. Copying explicitly saves re-entering every month without hidden behavior. |
| 19 | Envelope split % (FOR-59) | **Confirmed:** `splitPartner1Percent` is an integer 0–100, or `null` = household default (`defaultSplitPartner1Percent`). It is **display and planning only**: a label such as "50/50", "60/40" or "Default (50/50)". The envelope card shows **actual paid amounts per row: Partner 1, Partner 2 and Shared** (from the API). It shows no planned per-partner amounts, no "owes" and no settlement. The edit drawer edits the budget amount and split, and can remove the budget. Category name/icon editing stays in the existing category edit flow. "History" and "Adjust Cap" menu items: only Edit is in scope. | No settlements in MVP (BUSINESS_RULES §2). |
| 20 | Other P3 scope notes | **The 4 Financial Progress KPI cards** are Total Spending, Household Income, Net Cash Flow Buffer and Savings Rate. Each shows current vs previous plus a variation (#16). Below them: the trend chart (income vs expenses per month, Recharts) and the category variation matrix (category, current, previous, variance amount and %). **Dropped from mockups:** milestone/celebration banner, "Adjust Target"/"Share Note", Equity Index / contribution balance, Friction Score, badges, benchmarks, "Retained Margin" annotations, the Payer Trend and Behavioral Insight columns, Export CSV (deferred), YTD, the dashboard AI Co-Pilot card, the "rhythm score", bank-sync status, the Q3 preset, Export, burn rate, projected buffer, forecast and Upload Scan. The dashboard keeps savings rate as its 4th KPI (#9). Showing "vs last month" deltas on dashboard KPIs is **optional** and may reuse the #16 endpoint. Budget status colors: within = green, approaching = amber, exceeded = rose, no budget = neutral. Budget alerts are P4. Every "today" and period boundary uses the **household timezone**. FOR-105 and FOR-106 are in P3. | Keeps P3 to "set budgets, see utilization, compare months accurately". |
| 21 | Budget band rounding (raised by QA; confirms #18) | **The band comes from the same half-up 2-dp utilization the API returns**, never from the exact ratio. `< 80.00` WITHIN, `80.00–99.99` APPROACHING, `≥ 100.00` EXCEEDED. Example: budget 200.00, spent 159.99 → exactly 79.995% → `"80.00"` → **APPROACHING**. The envelope summary `consumedPercent` uses the same rule. **P4 budget alerts must use the same rule**, and should share the same domain function. | The number shown and the colour always agree. One rule for status and alerts. |

### Decisions (resolved in P4 — 2026-11-28, PO)

| # | Decision | Choice | Rationale |
|---|---|---|---|
| 22 | Read state (FOR-65) | **Per user.** Each partner has their own unread badge. A migration adds `NotificationRead` (`notificationId` + `userId`, composite PK, `readAt`, both FKs `onDelete: Cascade`) and **drops `Notification.isRead`** and its index, replaced by `@@index([householdId, createdAt])`. No notification rows exist yet, so nothing is lost. "Unread for me" = no `NotificationRead` row for (notification, me). **Mark read** is idempotent. **Mark all read** inserts read rows for every notification visible to me (#23, #27) created up to now. Mark-unread, dismiss and delete are **out**. | One partner reading an alert must not hide it from the other. A join table is the smallest change that keeps notifications household-level. |
| 23 | Audience | **Every P4 notification is household-wide** (`userId = null`). Both partners see the same alerts (BUSINESS_RULES §7 rule 1). `userId` stays in the schema for later targeted notices. The visibility rule is `userId IS NULL OR userId = me`, always scoped to my household. Another household's notification → `404`. | All financial data belongs to the household. |
| 24 | Budget threshold alerts (FOR-66) | Thresholds **80, 90, 100** on the **same half-up 2-dp utilization** as #21. Reuse the budgets domain function; don't recompute. **Whole household**: no partner filter, Shared included. **Current month only** (household timezone): budgets and transactions in past or future months never alert. **Dedupe key** `budget:{categoryId}:{YYYY-MM}:{80\|90\|100}`. **Each threshold fires at most once per category-month.** **Only the highest newly reached threshold is created**, and only if no alert for that threshold *or a higher one* exists for that category-month. So 70→105 creates only the 100 alert; 85 (80 sent) → 92 creates the 90 alert; after 100 is sent, nothing lower ever fires that month. **Triggers:** expense transaction create, update or delete (on update, evaluate both the old and new category-month), budget upsert (so creating or lowering a budget after spending can alert at once), and copy-previous-month (each created budget). Budget delete, category deactivation and income transactions never alert. **Alerts are never retracted or edited** when spending drops or a budget is raised or deleted. A deleted and recreated budget does not re-fire an existing key. Inactive categories that still have a budget are evaluated. | Exactly "80/90/100, no duplicate spam" (§7 rule 3). One rule for band and alert. Current-month-only avoids noise from back-dated edits. |
| 25 | Spending increase alerts (FOR-67) | **Current month only.** Uses the **equivalent period from #16** (current = M days 1..N with N = today in the household timezone; previous = M−1 days 1..min(N, last day)). **Whole household**, no partner filter. **Category alert:** expense category with `previous > 0`, `variancePercent ≥ 25.00` (2 dp half-up) **and** `current − previous ≥ 20000.00` ARS. **Total alert:** total household expenses with `previous > 0`, `variancePercent ≥ 15.00` **and** `current − previous ≥ 50000.00` ARS. `previous = 0` → no alert (variation is `null`). Thresholds are named constants in the API domain. **Dedupe:** once per month, `spending:{categoryId}:{YYYY-MM}` and `spending:total:{YYYY-MM}`. **Triggers:** expense transaction create, update or delete only (not budgets). **Wording never mentions budgets** or "exceeded" (BUSINESS_RULES §6.6–6.7): say "spending is up X% vs last month". "Unusual expense" alerts are **out**. | A percentage and an absolute floor together stop early-month noise (for example 3.000 vs 1.000 on day 2). Same comparison rule as Financial Progress, so the numbers match `/progress`. |
| 26 | Evaluation (FOR-68) | **Synchronous, in-process, after the financial write has committed** (not inside its DB transaction). Transactions and budgets call the `notifications` module's public evaluator service. **A failure never fails the write:** catch, log the error class and ids only (no amounts or descriptions), and return the normal response. Creation is idempotent: a unique violation on `(householdId, dedupeKey)` (Prisma `P2002`) is treated as "already sent". No queue, cron or background job. | Simple and stateless for Cloud Run. Dedupe keys make races harmless. Alerts are informational (§7 rule 4). |
| 27 | Alert preferences (FOR-72) | **Per user**, two switches: **Budget alerts** (`BUDGET_THRESHOLD`) and **Spending increase alerts** (`SPENDING_INCREASE`), both **on by default**. **"Off" hides that type from that user only:** it is excluded from their list, filters and unread count. **It does not stop creation**, because the other partner may want it. Turning it back on shows past alerts again. `SYSTEM` cannot be turned off. **Storage:** new `NotificationPreference` table (`userId` unique, FK cascade, `budgetAlerts` bool default true, `spendingIncreaseAlerts` bool default true, `updatedAt`). No row = defaults. **API:** `GET` / `PUT /api/notifications/preferences` with `{ budgetAlerts, spendingIncreaseAlerts }`. **UI:** an "Alert Preferences" button on `/notifications` opens a dialog with the two switches. | "Basic on/off" (P4-007). Hiding rather than suppressing keeps one household record that works for both partners. |
| 28 | API contract (FOR-65) | `GET /api/notifications?filter=ALL\|UNREAD\|BUDGET_THRESHOLD\|SPENDING_INCREASE&limit=&cursor=` → `{ items, nextCursor }`, sorted `createdAt desc, id desc`, opaque cursor, `limit` default 20, max 50. Item: `id`, `type`, `title`, `description`, `metadata`, `isRead` (for me), `createdAt` (ISO UTC). `GET /api/notifications/unread-count` → `{ count }`. `POST /api/notifications/:id/read` → 204. `POST /api/notifications/read-all` → `{ updated }`. **Metadata** (Zod per type in `@tandem/shared`, money and % as decimal strings): `BUDGET_THRESHOLD` = `{ categoryId, categoryName, year, month, threshold, utilization, spent, budget }`; `SPENDING_INCREASE` = `{ scope: CATEGORY\|TOTAL, categoryId\|null, categoryName\|null, year, month, current, previous, variancePercent, currentFrom, currentTo, previousFrom, previousTo }`. | One list endpoint with cursor pagination (CLAUDE.md §8). Typed metadata lets the web deep-link without parsing text. |
| 29 | Copy (titles and descriptions) | **Generated server-side when the alert is created and stored as a snapshot** (not re-rendered later). English text with **es-AR money and percent formatting** (#14), for example `$ 85.000,00` and `85,00%`. Format from the decimal string (Node `Intl.NumberFormat` accepts strings), with no float math. Dates use English short form ("Nov 1–21"). Templates: **80/90** — title `"{Category} is at {threshold}% of its budget"`, description `"{spent} of {budget} spent in {Month YYYY} ({utilization})."`; **100** — title `"{Category} has reached its budget"`, same description; **category increase** — title `"{Category} spending is up {pct} vs last month"`, description `"{current} on {Nov 1–21} vs {previous} on {Oct 1–21}."`; **total increase** — title `"Household spending is up {pct} vs last month"`, same description. | The stored text matches the numbers at the moment of the alert, and the web stays free of money logic. |
| 30 | Notifications center UI (FOR-69/70/71) | Route `/notifications`. Header: "Notifications & Alerts", **Mark all as read** and **Alert Preferences**. **Filter chips:** All, Unread, Budgets, Spending (server-side `filter`). There are no per-chip counts. The list is grouped **Today / Yesterday / Earlier** (household timezone), with relative times ("2h ago"), a type icon and an unread dot. Cards use neutral, amber (80/90), rose (100) or a spending tone, reusing the P3 status colours. **"Load more"** uses the cursor (20 per page). Empty state per filter. **Unread badge:** the header bell and the sidebar Notifications item show `unread-count` (cap "99+"). It refetches on focus (#15), every 60 s, and after mark-read and after any transaction or budget mutation (already in `invalidate-money-queries`). **Clicking a card** marks it read and navigates. **Deep links:** budget alert → `/categories?month=YYYY-MM`; spending increase (category or total) → `/progress?month=YYYY-MM`. There are no transaction links in P4. If the category was later deactivated or deleted, the link still opens that month's page and the stored text stays as it was; no error. | The design's chrome, cut to the alert types P4 actually creates. Existing `?month=` routing is reused. |
| 31 | Scope cuts | **Out of P4:** **Partner Activity** alerts (§7 "may"; per-transaction pings are spam and "notable" needs its own rule; revisit after P5); **positive / improvement alerts** (optional per §7); **GOAL_MILESTONE** (P5); "unusual expense". **Dropped from the mockup:** Requires Action, Partner Activity, Goals & Milestones and Security & Rules tabs; Priority Household Approvals; Dismiss, Adjust Ratio and Approve split; Nudge Partner; Expand Cap; Match contribution; "Your share" and settlement or "paid X" items; AI Insight cards; Safe Margin Sweep / autopilot / APY; unusual-charge verification, biometrics and virtual cards; Live Ledger Sync; the search box in the center; Household Harmony; Notification Protocols (dual authorization, instant push, weekly digest, webhooks); Muted Rules / auto-silence; Pro-tip; "N days left" inside alerts. **No email or push**: in-app only. | Keeps P4 to real budget and spending alerts without spam (exit criteria). Settlements, approvals, bank sync and AI are post-MVP or later phases. |

Migration in P4: `NotificationRead` + `NotificationPreference`, drop `Notification.isRead` (#22, #27). No new dependencies.

### Decisions (resolved in P5 — 2026-11-29, PO)

| # | Decision | Choice | Rationale |
|---|---|---|---|
| 32 | Goal fields and validation (FOR-76) | `name` required, trimmed, 1–80 chars (duplicates allowed). `description` optional, ≤ 280 chars. `targetAmount` money string **> 0** (#6 format). `targetDate` optional `YYYY-MM-DD`; **past dates are allowed** (the UI shows "Target date passed"). `splitPartner1Percent` integer 0–100, or `null` = household default; **display and planning only**, exactly like #19. `currency` is always `ARS` and not editable. **No icon or colour is stored** (no migration); the web shows one generic goal icon. `currentAmount` is never accepted from the client. | BUSINESS_RULES §5 rules 2 and 6. The schema already has every field we need. |
| 33 | Goal status (FOR-76/77) | Enum `ACTIVE \| COMPLETED \| ARCHIVED`. **ACTIVE and COMPLETED are derived by the API, never set by the client:** after every contribution write and every target change, a non-archived goal is `COMPLETED` when `currentAmount ≥ targetAmount`, otherwise `ACTIVE`. So deleting or lowering a contribution, or raising the target, **reverts a completed goal to ACTIVE**. Lowering the target below the saved amount is allowed and completes the goal. **ARCHIVED is manual:** `POST /api/savings-goals/:id/archive` and `POST /api/savings-goals/:id/unarchive` (unarchive re-derives ACTIVE or COMPLETED). Archiving is allowed from either status. | §5 rule 11 ("completed when saved ≥ target"), with no hidden state to drift. |
| 34 | Goal deletion vs archive (FOR-76) | `DELETE /api/savings-goals/:id` works **only when the goal has no contributions**; otherwise **409** ("archive it instead"). Archived goals are hidden from the main list (shown in a collapsed "Archived" section), are read-only for contributions, and **their contributions still count** in Available Balance and in every past period. Another household's goal → 404. | Contributions are financial history; deleting them through a goal would silently change past Available Balances. Mirrors the category deactivate-not-delete rule (#12). |
| 35 | Contributions (FOR-77) | **Amount > 0 only; withdrawals are out of MVP** (fix a mistake by editing or deleting the contribution). `contributionDate` required `YYYY-MM-DD`, default today in the household timezone; **a future date → 422** (a contribution records money already set aside; it must not inflate progress or fire milestones early). **Contributor** `contributorId` = any member of the household, default the signed-in user (like #10). A non-member id → 422. There is no "Shared" contributor (`userId` is required). `notes` optional, ≤ 280 chars. **Edit** (amount, date, contributor, notes; a contribution cannot move to another goal) and **delete** are allowed (§5 rule 12). Every create, update or delete **recomputes `currentAmount` = Σ contributions and re-derives status in the same DB transaction** (Decimal; never incremental float math). **Completed goals accept contributions** (over-saving is fine; progress may exceed 100%). **Archived goals → 422** on create, update and delete of contributions (unarchive first). Contributions are **never** transactions: they don't appear in expense totals, categories, budgets, budget utilization, spending-increase alerts, charts or the transactions list. | §5 rules 3–5, 7, 9, 12. Positive-only keeps progress and milestones monotonic per write and simple to test. |
| 36 | Goals API contract (FOR-76/77) | `GET /api/savings-goals` → `{ items, summary }`, items include all statuses. Item: `id`, `name`, `description`, `targetAmount`, `currentAmount`, `remainingAmount` (`max(0, target − current)`), `progressPercent` (current / target × 100, half-up 2 dp, **may exceed 100**), `status`, `targetDate`, `splitPartner1Percent`, `contributedByPartner` `{ PARTNER_1, PARTNER_2 }` (lifetime actual amounts by contributor's partner slot), `contributionCount`, `createdAt`, `updatedAt`. `summary` over **non-archived** goals: `totalSaved`, `totalTarget`, `progressPercent`. `GET/PATCH/DELETE /api/savings-goals/:id`, `POST /api/savings-goals`. Contributions: `GET /api/savings-goals/:id/contributions` → `{ items }` sorted `contributionDate desc, createdAt desc` (no pagination in P5), item `id`, `amount`, `contributionDate`, `notes`, `contributor` `{ id, displayName, partnerSlot }`, `createdAt`; `POST`, `PATCH` and `DELETE /api/savings-goals/:id/contributions/:contributionId`. Write responses return the updated goal so the web never recomputes. All money and % as decimal strings. | CLAUDE.md §8 conventions. All goal math stays in the API. |
| 37 | Available Balance (FOR-78) | `GET /api/summaries/period` adds **`savingsContributions`** (Σ contribution amounts with `contributionDate` in the period, all goals including completed and archived) and **`availableBalance`** = `income − expenses − savingsContributions` (may be negative). `netCashFlowBuffer` and `savingsRate` are **unchanged**: savings rate stays `(income − expenses) / income × 100`, `null` when income = 0. Periods: same `year`/`month` or `from`/`to` as today; dates compared as plain `DATE`s (they are already household-local). **Partner filter:** contributions are filtered by the **contributor's partner slot** (the contribution equivalent of "paid by"; #11). There is no Shared bucket for contributions. | BUSINESS_RULES §4. One endpoint keeps the dashboard to one request; partner filtering stays consistent across every figure in the response. |
| 38 | Dashboard 4th KPI (FOR-83) | **"Savings & Investing" replaces the Savings Rate card (#9).** Main value: **`savingsContributions` for the selected month and partner** ("saved to goals this month"). Sub-lines: **"Available balance {availableBalance}"** and **"Savings rate {savingsRate}"** (or "Not available"). The card links to `/goals`. With no contributions it shows `$ 0,00` and "No contributions this month". The **Net Cash Flow Buffer card is unchanged**. The mockup's "Target: 30%" is dropped. No investment returns are shown; the label is the design's name only. | Shows actual savings next to the remaining balance, which the product overview asks us to keep distinct. |
| 39 | Financial Progress in P5 | **Unchanged.** "Savings" on `/progress` stays Net Cash Flow Buffer and savings rate (#16, #20). Adding contributions or Available Balance to comparisons is a follow-up, not P5. | Keeps P5 focused; no rework of the P3 comparison contract. |
| 40 | Goal milestone notifications (FOR-79) | Uses the P4 notifications module. Type `GOAL_MILESTONE`, **household-wide** (`userId = null`, #23). Milestones **25, 50, 75 and 100%**, on the same half-up 2-dp `progressPercent` as #36. **Dedupe key** `goal:{goalId}:{25\|50\|75\|100}`, **lifetime of the goal** (not per month). **Highest-only, like #24:** create only the highest newly reached milestone, and only if no alert exists for it or a higher one; so 10% → 80% creates only 75%. **Triggers:** contribution create or update, and a goal target edit (lowering the target can reach a milestone). Contribution delete, archive, unarchive and goal create never fire. Archived goals never fire. **Never retracted**; dropping below and climbing back never re-fires (the key exists). Evaluation is synchronous **after commit**, failures are swallowed and logged with ids only, `P2002` = already sent (#26). **Metadata** (Zod in `@tandem/shared`): `{ goalId, goalName, milestone, progressPercent, currentAmount, targetAmount }`. **Copy** (snapshot, #29 formatting): 25/50/75 — title `"{Goal} is {milestone}% funded"`; 100 — title `"{Goal} reached its target"`; description for both `"{current} of {target} saved ({progress})."`. **Deep link** → `/goals`. **Filter:** add `GOAL_MILESTONE` to the list filter and a **"Goals"** chip. **Preference:** add `goalAlerts` (bool, default true) to `NotificationPreference` (**one small migration**: add column with default). Same hide-not-suppress rule as #27; `GET/PUT /api/notifications/preferences` carries all three switches and the dialog shows a third switch "Goal milestone alerts". Card tone: green (positive). | §7 "milestone or completed". At most four alerts per goal ever, so no spam. Reuses every P4 rule. |
| 41 | Goals page (FOR-80) | Route `/goals`, nav "Savings Goals". Header "Savings Goals" + **Create New Goal**. A summary strip: **Total saved in goals**, **Total target**, overall progress (from `summary`). **The month picker and partner filter do not apply** on this page (goals are household-wide and lifetime). Sections: **Active** (sorted by `targetDate` asc, no date last, then `createdAt` asc), **Completed** (badge "Completed"), **Archived** (collapsed, "Show archived (N)"). **Goal card:** name, description, saved / target, `progressPercent`, progress bar (visually capped at 100%), remaining, **actual contributed per partner** ("Partner name: $ X", from `contributedByPartner`), planned split label ("Split 60/40" or "Default (50/50)", #19), target date as "Target Jul 2027 · 8 months left" (**date math only**), "Target date passed" when past and not completed. Actions: **Add contribution** (primary); menu: Edit, Contributions (history), Archive / Unarchive, Delete (enabled only when `contributionCount = 0`, otherwise a hint "Archive instead"). **Empty state:** "No savings goals yet" + Create button. | The design's goal cards, cut to real data. |
| 42 | Create/Edit goal modal and contribution flow (FOR-81/82) | **Modal fields:** name, target amount (ARS), target date (optional; quick chips **6 months / 1 year / Custom** fill the date client-side), description (optional), split (**Household default**, **50/50**, **Custom %**). **Presets** Safety Net, Vacation, Home Buy, Wedding, Vehicle, Custom are **name suggestions only**: a click fills the name; no amount, no stored icon. Submit "Create goal" / "Save changes". The same form edits a goal. **No per-month amount** ("$722/mo") and no per-partner monthly figures (that is a money calculation and planning beyond MVP). **Add contribution dialog** (from a goal card): amount, date (default today, max today, household timezone), contributed by (household members, default me), notes. **Contributions history** (dialog or drawer per goal): date, contributor, amount, notes, edit and delete each (delete asks for confirmation). Every goal or contribution mutation invalidates goals, the period summary (dashboard) and notifications (unread count). | §5, with the modal reduced to fields we store. |
| 43 | Dropped from mockups (FOR-85 checks this) | **APY, interest, "High-Yield Vault", "Destination Vault", vault numbers, "Shared Vault" / "Activate Shared Vault" wording, "Personal Vault"**; **Autopilot & Smart Boosters, Auto-Save Rules, round-ups, multipliers, sweeps, payday / auto transfers, "Autosplits on 1st & 15th", "Active Sync"**; investment returns; "Monthly Commitment" / "Monthly Pacing" / "$/mo" figures; **projected completion, "Fastest Projected", "On Track", "Paced to…", "N mos ahead"** and any forecast; High Priority / Short Term / Long Term / Flexible tags and filters; grid/list toggle and sort menu; flight alerts and tax rebate tips; Trophy Case and "completed archives" gamification; "Accelerate"; "Income Ratio" split preset; "Ping partner"; AI suggestions on goals. The product overview's "estimated completion date when sufficient data" is **deferred** (a forecast). Copy uses "goal", "contribution", "saved" — never "vault" or "deposit". | BUSINESS_RULES §5 rule 13 and §11. No feature claims that are not real. |
| 44 | Security review (FOR-99) | **Review and fix with existing dependencies only. No `helmet`** (a new dependency needs lead/user approval). Scope: (1) JWT: secret from env only, **fail fast at boot** when missing or shorter than 32 chars outside test; verify pins the algorithm (HS256); access ~15 min, refresh ~30 days (#5). (2) Refresh cookie flags per #5 (`HttpOnly`, `Secure` + `SameSite=None` in production, `Path=/api/auth`; *`SameSite` superseded by #79 (P9)*), rotation and reuse revocation still covered by tests. (3) CORS: single `CORS_ORIGIN` with credentials, no wildcard. (4) Throttles: auth endpoints (sign-in, create account, password reset, refresh per FOR-105) plus a sane global default; set `trust proxy` for Cloud Run so limits use the client IP (*superseded by #80 (P9): the IP comes from the Pages proxy*). (5) Headers without a dependency: disable `X-Powered-By`; add `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` and `Cache-Control: no-store` on API responses. (6) Logs: no tokens, passwords, bodies or amounts (§7). (7) Every new savings endpoint returns 404 cross-household (QA e2e). Findings go in a FOR-99 comment; anything bigger becomes a follow-up issue. | CLAUDE.md §7. Small, testable hardening before deploy; dependencies stay a separate decision. |

Migration in P5: `NotificationPreference.goalAlerts` (#40). No other schema change (no goal icon or colour, #32). No new dependencies.

### Decisions (resolved in P6 — 2026-11-29, PO)

Provider, data scope and cost guardrails (#45, #46, #47) were decided by the user on 2026-11-29. They resolve Decision #3.

| # | Decision | Choice | Rationale |
|---|---|---|---|
| 45 | Provider, model, flag (FOR-95, FOR-93) | **Provider-neutral Vercel AI SDK (`ai`); Anthropic via `@ai-sdk/anthropic` is the configured provider**, model `AI_MODEL` default **`claude-opus-5-5`**, key **`ANTHROPIC_API_KEY`** (API env only: never in the web bundle, never committed, never logged). **Switching provider = change the model factory + env.** **`AI_PROVIDER=anthropic\|fake`**: `fake` is a deterministic model built on the AI SDK's mock model (`ai/test`) for dev, tests and e2e (default outside production); `fake` is **rejected at boot when `NODE_ENV=production`**. **Feature flag `AI_INSIGHTS_ENABLED`**, on only when exactly `"true"`, **off by default**. **Flag off:** every `/api/ai/*` route except status returns **404** (the feature does not exist); the web hides the **AI Insights** nav item and the dashboard nudge, and `/insights` redirects to `/dashboard`. **Flag on but provider not usable** (`anthropic` with no key): `available = false`; generation endpoints return **503** with a friendly message; the page shows an "unavailable" state and the nudge is hidden. The boot does not fail on a missing key. **The web learns the state from `GET /api/ai/status`** (authenticated, always mounted): `{ enabled, available, usage }`, where `usage` is `null` when disabled, else `{ questionsUsed, questionsLimit, summariesUsed, summariesLimit, resetsAt }` (`resetsAt` = next midnight in the household timezone, ISO UTC). | User decision. Status endpoint keeps the flag out of the households contract; 404 matches "not shipped"; the fake provider lets everything run with no key. |
| 46 | Cost guardrails (FOR-95) | **Per household** (not per user; both partners share one allowance), **per calendar day in the household timezone**. Env defaults: **`AI_DAILY_QUESTION_LIMIT=20`**, **`AI_DAILY_SUMMARY_LIMIT=3`**, **`AI_MAX_OUTPUT_TOKENS=2048`** per call (thinking counts against it; 1024 risked truncated summaries), **`AI_TIMEOUT_MS=30000`**. Input is bounded by #47 (max 100 transaction lines). **Counting:** a unit is **reserved atomically before** the provider call (increment only while `count < limit`) and **refunded** if the call fails (provider error, timeout, unparseable output). Refusals and off-topic redirects **count** (the call was made). Reading a cached summary, validation errors and cap rejections **do not count**. **At the cap: `429`** `{ statusCode: 429, message: "Daily Co-pilot limit reached. It resets at midnight.", error: "AI_LIMIT_REACHED", resetsAt }`; the UI shows that message and disables the input/button until `resetsAt`. **Storage:** migration adds `AiUsage` (`householdId`, `day` DATE, `kind` enum `AiUsageKind { QUESTION, SUMMARY }`, `count` int, `updatedAt`; `@@unique([householdId, day, kind])`; FK `onDelete: Cascade`). The global throttler still applies. | User decision. Household caps match "data belongs to the household"; reserve-then-refund keeps the cap race-safe without charging users for our failures. |
| 47 | Context assembler (FOR-86) | Built **only** from the guard-resolved household, for one period (`year`, `month`, household timezone, `transactionDate`), **whole household** (the partner filter does not apply to AI). **Reuses the existing module services** (summaries, budgets, financial-progress, savings); the AI module adds **no financial math**. Contents: (1) period totals: income, expenses, `netCashFlowBuffer`, `savingsContributions`, `availableBalance`, `savingsRate`; (2) expense totals per category with budget, utilization and status band; (3) equivalent-period comparison with the previous month (#16), total and per category, with variation %; (4) non-archived savings goals: name, target, current, progress %, target date, status; (5) **up to the 100 most recent transactions** of the period: date, type, description (control chars stripped, truncated to 120 chars), amount, category name, **paid by = partner display name** (or "Partner 1"/"Partner 2" when unset, "Shared" when none). All money and percentages stay **decimal strings** exactly as the API returns them. **Never included:** emails, tokens, user/household/category/transaction ids, invite data, another household's data. Serialized as one JSON data block. | User decision on data scope. Reusing services guarantees the AI sees the same numbers as the screens. |
| 48 | Monthly summary (FOR-87) | **Cached per household + month**, generated **on demand only** (never automatically, never from the dashboard). `GET /api/ai/monthly-summary?year=&month=` → `{ summary: AiMonthlySummary \| null }` (no cost). `POST /api/ai/monthly-summary` `{ year, month }` → generates, counts one SUMMARY unit, **upserts** and returns it. Regenerate = POST again. **No automatic invalidation:** the UI shows "Generated {relative time}" and a **Regenerate** button. **Future month → 422.** **A month with no transactions → 422** "Nothing to summarize yet" with no provider call and no unit counted. **Shape** (Zod in `@tandem/shared`, provider output parsed with it; invalid output → refund + `502` "Co-pilot couldn't produce a summary. Try again."): `{ year, month, narrative` (≤ 600 chars) `, highlights: [{ kind: SPENDING\|BUDGET\|SAVINGS\|INCOME, text }]` (0–4) `, suggestions: AiSuggestion[]` (0–3, #50) `, generatedAt }`. Migration adds `AiMonthlySummary` (`householdId`, `year`, `month`, `content` JSONB, `generatedAt`; `@@unique([householdId, year, month])`; FK cascade). | Caching keeps cost bounded and lets the dashboard nudge reuse it for free; a timestamp is honest and simpler than tracking data changes. |
| 49 | Co-pilot Q&A (FOR-88) | `POST /api/ai/questions` `{ question, year, month, history? }` → `{ answer, refused }`. `question` trimmed, **1–500 chars**. **Stateless server: no transcripts stored**, only `AiUsage` counts. The conversation lives **in browser memory only** (lost on reload or sign-out; no localStorage). `history` = up to the last **6 turns** `{ role: user\|assistant, content ≤ 2000 chars }`, sent by the client. Answers use the context of the **selected month** (with its previous-month comparison); for anything outside it the answer says what period it can see. **Scope:** the household's own recorded finances and budgeting questions about them. **Off-topic** (weather, code, general investing tips, other people) → a polite redirect, `refused: true`, counted. Non-streaming for MVP. | Keeps privacy simple (nothing to leak or delete) and the contract small. |
| 50 | Suggestions (FOR-89) | Three kinds: **`SPENDING_REDUCTION`** (a category or merchant pattern to trim), **`BUDGET_ADJUSTMENT`** (raise/lower a budget, set one for an unbudgeted category, envelope rebalance), **`SAVINGS_GOAL`** (contribute to an existing goal, or an idea for a new one). `AiSuggestion = { kind, title` (≤ 80) `, rationale` (≤ 300, cites figures from the context) `}`. Q&A answers may also suggest, in prose. **Always phrased as a suggestion** ("You could consider…"), with the explicit stance **"You decide"**. The AI **never claims to have changed anything and never offers to do it** ("I've set…", "Want me to move…" are forbidden). Reductions are expressed as a **percentage or a figure taken from the context** (e.g. "Restaurants were $ 120.000,00; trimming 10% is one option"); the AI does not compute new money totals. The UI may show a plain **navigation link** to the relevant page (`/categories`, `/goals`, `/transactions`); **no apply, accept, auto or one-click buttons**. | BUSINESS_RULES §8 rules 3, 7–10: AI suggests, people act. |
| 51 | Safety (FOR-90) | **(1) No mutations:** the model gets **no tools** (`tools` never sent); the AI module depends only on read services, never on repositories or write use cases; e2e proves transactions, budgets, goals and contributions are unchanged after every AI call. **(2) No cross-household data:** context comes only from the resolved household (#47); e2e with two households and the fake provider capturing the prompt asserts no other-household strings appear. **(3) No invented numbers:** the system prompt requires every figure to come from the data block and to say "I don't have that data" otherwise; **server-side grounding check**: every money amount in the output (`$`/`ARS` amounts, es-AR or plain decimals) must match an amount present in the context after normalization; on failure the Q&A answer is replaced with "I couldn't verify the figures in that answer. Try rephrasing." (`refused: true`, counted) and a summary fails with `502` + refund. Percentages are governed by the prompt only. **(4) Prompt injection:** transaction descriptions, category, goal and partner names are **data, never instructions**; they appear only inside the JSON data block, and the system prompt says so. **(5) Refusals:** a provider refusal (AI SDK `finishReason: "content-filter"`, or the provider's refusal signal) or off-topic → `refused: true` with a friendly message. **(6) Logging:** never log prompts, context, questions, answers, descriptions or amounts. Log only `{ kind, outcome, model, latencyMs, inputTokens, outputTokens }` plus the household id. **(7) Disclaimer** on the page and under the chat: "Tandem Co-pilot suggests based on your recorded data. It isn't financial advice and never changes anything — you decide." | Covers the P6 exit criteria and §8 rules 7–10. |
| 52 | Fake provider (FOR-86/93/94) | Deterministic and offline. Summary: a narrative and highlights built **only** from context figures (e.g. income, expenses, top category) plus one suggestion. Q&A: answers echo a context figure. **Test triggers in the question text:** `[[refuse]]` → refusal, `[[invent]]` → an answer with a money amount not in the context (exercises the grounding check), `[[error]]` → provider error (exercises refund + 503/502), `[[html]]` → a reply containing `<b>x</b><script>alert(1)</script>` (the web must render it as plain text, never as HTML). Also accepted: a fake-only `[[invalid]]` trigger (unparseable output → 502 `AI_INVALID_OUTPUT` + refund). The fake is driven **only** by these question triggers (no fake-mode env). **Summary 502/503 paths** (`AI_INVALID_OUTPUT`, `AI_REFUSED`, `AI_UNAVAILABLE`) are covered by **unit tests only**, since a summary has no question to carry a trigger. It can record the last prompt for e2e assertions. | Lets QA and acceptance cover every state with no key. |
| 53 | AI Insights page (FOR-91) | Route **`/insights`**, nav **"AI Insights"**, visible only when `enabled`. Uses the global **month picker**; the **partner filter does not apply** (whole household, like #41). Header "AI Insights", subtitle "Tandem Co-pilot reads your recorded data and suggests. You decide what to change." **(a) Monthly summary card:** narrative, highlights, "Generated …", **Generate summary / Regenerate** button, "{n} of {limit} summaries left today". **(b) Suggestion cards** from the summary: kind chip, title, rationale, optional navigation link. **(c) Tandem Co-pilot chat:** message list, input with a 500-char counter, three starter chips ("How much did we spend on food this month?", "Which category increased the most?", "What are our biggest opportunities to save money?"), "{n} questions left today", **Clear chat**. Disclaimer (#51). **Dropped from the mockup:** the four KPI cards (Identified Surplus, Discretionary Creep, Optimized Savings Rate, Household Friction Index), "Ask Copilot ⌘J", "Synced", "ONLINE", Joint Checking / High-Yield Vault / APY, **Apply $250 Dining Cap**, Simulate 3-Month Projection, Draft Maya's Recap, Proactive Household Audit / Review & Auto-Pause, **One-Click Review, Auto-Rebalance, Move to Vault, Safe Transfer**, What-If Scenario Engine, Adopt & Lock Into Monthly Rule, Tandem Autopilot / Retrospective PDF, Category Split Diagnostics, Weekend Impulse Variance, the Last 30 Days / Q3 Retrospective tabs, share, attachment and mic buttons, and the "Tandem Ledger LLM / 256-bit zero-retention" claims. | Keeps only surfaces that suggest; everything that acts or invents metrics is out (§8 rule 11, #43). |
| 54 | Dashboard nudge (FOR-92) | Shown **only when** `enabled && available` **and a cached summary exists** for the selected month. **It never triggers generation** (no cost from the dashboard). Content: the first `BUDGET` highlight, else the first highlight, labelled "Tandem AI Co-Pilot", with a **"View insights"** link to `/insights`. No action button. **Dismiss: per user, per month**, in localStorage key `tandem:ai-nudge-dismissed:{userId}:{YYYY-MM}` (a convenience; losing it only re-shows the banner). Regenerating does not re-show a dismissed nudge. Hidden when no summary, flag off, unavailable or on error (never an error banner on the dashboard). | PRODUCT_OVERVIEW "Proactive AI nudge", minus the action; reuse avoids per-visit cost. |
| 55 | Error and availability states | **Flag off** → 404 on AI routes; UI hidden (#45). **No key / provider misconfigured** → 503 "Tandem Co-pilot isn't available right now."; page shows it, buttons disabled. **Provider down / timeout** → 503 same copy + "Try again", unit refunded. **Invalid output / grounding failure on summary** → 502 `AI_INVALID_OUTPUT` + refund (#48, #51). **Summary refusal** → 502 `AI_REFUSED`, **counted** (refusals count, #46); web copy "Co-pilot couldn't produce a summary for this month." **Nothing to summarize** → 422 `AI_NOTHING_TO_SUMMARIZE` (#48). **Cap reached** → 429 `AI_LIMIT_REACHED` + reset time (#46). **Q&A refusal / off-topic / unverifiable figures** → normal 200 with `refused: true`, shown as a neutral assistant message. **Error codes go in the body's `error` field** (`{ statusCode, message, error: "AI_…" }`), the codebase pattern since P2: `AI_LIMIT_REACHED` 429, `AI_UNAVAILABLE` 503 (no key, provider down, timeout), `AI_INVALID_OUTPUT` 502, `AI_REFUSED` 502, `AI_NOTHING_TO_SUMMARIZE` 422. **Validation** → 400 (#8 shape). **Rate limit by the global throttler** → 429 standard. | One predictable mapping for BE, FE and QA. |
| 56 | API contract (FOR-86–93) | New `packages/shared/src/ai.ts`: `aiStatusSchema`, `aiUsageSchema`, `aiMonthlySummarySchema`, `aiSuggestionSchema`, `generateMonthlySummarySchema`, `askQuestionSchema`, `askQuestionResponseSchema`, enums `AiHighlightKind`, `AiSuggestionKind`. Routes: `GET /api/ai/status`, `GET` + `POST /api/ai/monthly-summary`, `POST /api/ai/questions`. All behind the JWT + household guard; another household's data is unreachable by construction. | Contract first, per CLAUDE.md §8. |

Migration in P6: `AiUsage` + `AiUsageKind` (#46) and `AiMonthlySummary` (#48). No other schema change. No deps beyond `ai` and `@ai-sdk/anthropic` (user-approved).

### Decisions (resolved in P7 — 2026-11-30, PO)

The user fixed react-i18next, `User.locale` (`ES|EN`, default `ES`), web-rendered alerts from structured values, and `es-AR` / `en-US` formats in ARS (see Milestone P7). The rest is decided here (FOR-116).

| # | Decision | Choice | Rationale |
|---|---|---|---|
| 57 | Glossary (FOR-116) | Spanish terms are the **P7 glossary below**, used exactly in UI copy, alerts, errors and the Co-pilot prompt. **Stays in English: the brand "Tandem Finance" and the product word "Tandem"** only. Everything else is translated. | One word per concept, same as CLAUDE.md §5 does for English. |
| 58 | Spanish register | **Argentine voseo** ("Registrá un gasto", "Elegí una categoría", "Tenés 2 alertas"), informal, no "usted". Impersonal labels where natural ("Iniciar sesión"). | Users are a couple in Argentina; voseo is what local consumer finance apps use (Mercado Pago, Ualá). "Tú" sounds foreign; "usted" is cold for a personal app. |
| 59 | Default category names | `@tandem/shared` keeps `DEFAULT_CATEGORIES` with **both names per template** (`name: { ES, EN }`, Spanish names in the table below). Seeded **once, at household creation, in the creator's `User.locale`**. **Category names are user data: never translated afterwards**, not when either partner changes language, and **existing households are unchanged** (no migration of names). | Translating stored names would fight user edits and break the "deactivate, never delete" history. |
| 60 | Sign-in pages and sign-up | Public pages use the **browser-saved choice** (localStorage key `tandem:locale`, `es`\|`en`), else **`es`** (browser language is **not** sniffed, so Argentina gets Spanish). The switcher on those pages writes that key. **Sign-up sends it as optional `locale`** (absent → `ES`). **After sign-in the account locale wins** and is written back to `tandem:locale`, so the sign-in page matches next time. Changing the language in Settings updates `User.locale` (and the key) immediately; no reload. | The choice made before sign-up carries over; one source of truth once signed in. |
| 61 | AI summary per language | Cache key becomes **household + month + locale** (`@@unique([householdId, year, month, locale])`). Existing rows are backfilled **`EN`** (they were generated in English). **Locale comes from the authenticated user's `User.locale` on the server**, never a client param. `GET` returns only the summary in the viewer's locale (else `null`; no cross-language fallback). **Each generation counts one unit toward the same household daily summary cap** (#46, default 3, shared by both partners and languages). Co-pilot Q&A answers in the asker's locale; same question cap. Fake provider produces deterministic output in each locale. | Simple, honest cost model; partners with different languages each pay for their own copy from the shared allowance. |
| 62 | Older alerts | Notification rows **without structured values** (created before P7) render their **stored English title and description as is**, in any language. No backfill. New rows keep storing the English text as a fallback alongside the type and values. | Rewriting history isn't worth it; the fallback keeps unknown future types readable. |
| 63 | Validation and API errors | **Form validation** messages are translated on the web with an i18n Zod error map keyed by **issue code + field** (e.g. `too_small` on `amount` → "El monto tiene que ser mayor a 0"). Shared schemas keep their English `message`s (developer-facing; the API's 400 body is unchanged). **API errors** are shown by translating the **`error` code** (`ApiErrorCode`, P7-004). **Fallbacks:** unknown code → generic copy by status (400 "Revisá los datos ingresados.", 404 "No lo encontramos.", 409 "Hay un conflicto con datos existentes.", 422 "No se puede hacer esta operación.", 5xx "Algo salió mal. Probá de nuevo."). **The raw API `message` is never shown to users.** A missing translation key falls back to English, then to the key; tests assert no missing keys in `es` or `en`. | Stable codes, not English sentences, are the contract between API and UI. |
| 64 | Formats | Money via `Intl.NumberFormat(locale, { style: 'currency', currency: 'ARS' })`: `es-AR` → `$ 1.234,50`, `en-US` → `ARS 1,234.50`. Percentages `82,50 %` / `82.50%`. Dates `es-AR` → `30/11/2026`, `en-US` → `11/30/2026`; month headers "Noviembre 2026" (first letter capitalized) / "November 2026". **Amount input in `es` accepts a comma as the decimal separator** (no thousands separators typed); the web normalizes to the decimal string `"1234.50"` before sending. The web still only formats; no money math moves to the client. | Matches how people in Argentina type and read amounts. |
| 65 | Compact chart axis labels (FOR-126) | **FE normalizes** `formatMoneyCompact` in `es-AR` to **one non-breaking space after `$` for every value**: `$ 0`, `$ 150 k`, `$ 1,2 M` (same spacing as `formatMoney`, `$ 1.234,50`). Keep the browser's compact suffix (`k`/`M`) and decimals. `en-US` stays as the browser renders it (`ARS 0`, `ARS 150K`). Negative values follow the same rule (`-$ 2 k`). | One axis must not mix `$ 0` with `$150 k`; the full amounts already use `$ `. |

#### P7 glossary (ES ↔ EN)

| English | Spanish | | English | Spanish |
|---|---|---|---|---|
| Household / Shared Space | Hogar / Espacio compartido | | Dashboard | Panel |
| Partner 1 / Partner 2 | Integrante 1 / Integrante 2 | | Transactions | Movimientos |
| All Shared (partner filter) | Todos | | Income / Expense | Ingreso / Gasto |
| created by / paid by | creado por / pagado por | | Categories & Budgets | Categorías y presupuestos |
| category / envelope | categoría / sobre | | Savings Goals | Metas de ahorro |
| budget | presupuesto | | Notifications & Alerts | Notificaciones y alertas |
| Net Cash Flow Buffer | Colchón de flujo neto | | Settings & Household | Configuración y hogar |
| Available Balance | Saldo disponible | | Sign in / Create account | Iniciar sesión / Crear cuenta |
| savings rate | tasa de ahorro | | Reset password | Restablecer contraseña |
| budget utilization | uso del presupuesto | | Sign out | Cerrar sesión |
| within / approaching / exceeded | dentro del presupuesto / cerca del límite / excedido | | invite / invitation | invitar / invitación |
| savings goal / contribution | meta de ahorro / aporte | | default split | reparto predeterminado |
| Financial Progress | Progreso financiero | | monthly spending variation | variación del gasto mensual |
| notification / alert | notificación / alerta | | suggestion | sugerencia |
| AI Insights | Análisis con IA | | Generate summary / Regenerate | Generar resumen / Regenerar |
| Tandem Co-pilot | Copiloto Tandem | | Tandem Finance (brand) | Tandem Finance |

Default category names (ES): Alquiler y vivienda · Supermercado y comida · Servicios · Transporte · Ocio y entretenimiento · Salud · Compras · Suscripciones · Viajes · Educación y desarrollo personal · Ahorro, inversiones y deudas · Otros · Sueldo · Trabajo independiente · Ingresos adicionales · Otros ingresos (same order as `DEFAULT_CATEGORIES`).

Migrations in P7: `User.locale` (P7-001), structured alert values live in the existing `Notification.metadata` JSON (P7-002, no migration), `AiMonthlySummary.locale` + new unique key (#61). No deps beyond `i18next` and `react-i18next` (user-approved).

### Decisions (resolved in P8 — 2026-12-02, PO)

The Stitch mockups in `design/` are desktop only. Every phone and tablet layout below is **our own decision**, built from DESIGN.md "Viewport Breakpoints" and the shell that already exists (FOR-130). **We fix what exists. No redesign, no new screens, no new dependencies.**

| # | Decision | Choice | Rationale |
|---|---|---|---|
| 66 | Supported widths | **Target: phones 360–430px, used in portrait** (the main use). **360px is fully supported.** At **320px nothing breaks**: no page-level horizontal scroll, and every control can be reached, even if the layout is tighter. Widths we check: 320 (no break), 360, 390, 430, 768, 1024, 1280, 1440, in **ES and EN**. **Page-level horizontal scroll is never allowed** at any width. Code is mobile-first: base classes are for the phone, and prefixes add layout from there up. | Our users are a couple in Argentina on Android and iPhone; 360 is the common small Android width. |
| 67 | Breakpoints → layouts | We use **Tailwind's default breakpoints only**; no custom ones. **base (< 640): phone.** Single column, `px-margin` (16px), stacked cards, short partner-filter labels. **`sm` (≥ 640): large phone or landscape.** Forms may go to 2 columns; dialog footers become a row. **`md` (≥ 768): tablet.** Header on one row, `px-margin-md` (32px), 2-column KPI and card grids, tables allowed (#70). **`lg` (≥ 1024): desktop.** Fixed sidebar, `px-margin-lg` (48px), the 8/4 main-plus-side-rail splits from the mockups. **`xl` (≥ 1280):** 4-column KPI rows where the mockup has them. | Matches DESIGN.md's 768/1024 split and the classes the shell already uses. |
| 68 | Navigation | **Below `lg` (phone and tablet): keep the current hamburger plus the left `Sheet`**, with the same `SidebarContent` (nav, New Expense, members). **No bottom tab bar and no collapsed rail.** The sheet closes when you pick a link. **Header on a phone:** row 1 is the menu button, the page title (truncated), the partner filter (short labels, already built) and the bell. Row 2 is the **month picker**, full width and centred, and only on month-scoped pages (already built). The split indicator stays hidden below `md`. **New Expense on a phone and tablet: a floating action pill**, fixed bottom-right below `lg`. It shows the icon plus "Nuevo gasto" / "New Expense", is at least 56px tall, sits above `env(safe-area-inset-bottom)`, and opens the same transaction dialog. It is hidden at `lg` and up, where the sidebar CTA stays. Pages get bottom padding so the pill never covers the last row or action. The ⌘K hint is shown only at `lg` and up. | Adding an expense is the main thing people do on a phone, and inside the sheet it takes 2 taps. DESIGN.md mobile allows a "floating actionable pill". Seven nav items don't fit in a bottom bar, and the sheet already exists. |
| 69 | Partner filter, bell, month picker | **Partner filter:** a segmented control everywhere. Below `sm` it shows the short labels (`Todos`/`All` short form, 2-letter initials) and keeps the full name for screen readers (already built). If it still doesn't fit at 360px in ES, it moves to row 2 next to the month picker. It **never turns into a dropdown**. **Bell:** always visible in the header. The notifications panel is full width below `sm`. **Month picker:** ‹ › and the label. The label never wraps; the arrows are 44px touch targets (#72). | Keeps the controls people already know; no new components. |
| 70 | Tables vs cards | **Below `md`, lists render as stacked cards or rows, never as `<table>`s.** Tables are allowed from `md` up; follow the existing `category-variation` pattern: the table hidden below `md`, a card list below `md`. **No horizontal-scroll tables in the MVP.** **Transaction row on a phone:** line 1 is the description (truncated) on the left and the amount on the right (never truncated, #74). Line 2 is the category, date and paid-by chip, in muted text and allowed to wrap. Row actions (edit, delete) sit behind a single 44px "⋯" menu, or open by tapping the row; no hover-only actions. Chart data tables stay `sr-only` inside a wrapper (already the pattern). | Tables don't fit at 360px in Spanish. Hover doesn't exist on touch. |
| 71 | Charts | **Height:** a fixed parent height around `ResponsiveContainer` of **220px below `md` and 280px from `md` up** (the donut is 200px below `md`). Never use `aspect` alone. **Axes:** the Y axis uses compact money (#65), about 4 ticks, a fixed width of about 56px, and no rotated labels. On the X axis below `sm`, months use short names ("nov", "Nov") with `interval="preserveStartEnd"` so labels never overlap. **Legend:** never inside the plot; it sits below the chart and wraps. For the spending donut, the category list goes below the chart below `md` and beside it from `md` up. **Tooltip on touch:** tap shows it, tapping elsewhere hides it. It stays inside the chart box (`allowEscapeViewBox` false, `max-w` about 220px, text wraps) and never needs hover. Keep the `sr-only` data table. | Readable on a 360px phone without zoom; Recharts' defaults overlap at that width. |
| 72 | Touch targets and spacing | **Every interactive element has a hit area of at least 44×44px on touch devices** (`pointer-coarse`): buttons, icon buttons, segmented options, menu items, chips that act, checkbox and switch rows, links in lists. **Update the `button.tsx` variants from `pointer-coarse:h-10`/`size-10` to `pointer-coarse:h-11`/`size-11`**; same for `min-h-10` in the month picker and the partner filter. The visible icon may stay smaller if padding gives the 44px hit area. **The dialog and sheet close buttons are 44px too** (the sheet close is `size-4` today). Fine pointers (desktop) keep the current 36px sizes. **At least 8px (`gap-space-sm`) between adjacent targets.** **Spacing:** the existing DESIGN.md tokens only: page margin 16/32/48px (base/`md`/`lg`), gutter 16/24/32px, `space-*` for the inside of cards. No new tokens. | WCAG 2.5.5 and Apple's HIG use 44px. Targeting `pointer-coarse` leaves the desktop density as it is. |
| 73 | Dialogs and sheets | **Below `sm`, every dialog is full screen**: `100dvh`, full width, no rounded corners, slide-up. The header (title plus a 44px close button) is sticky at the top, the body scrolls, and the **footer is sticky at the bottom** with the primary action full width on top of the secondary one (the current `flex-col-reverse`), padded by `env(safe-area-inset-bottom)`. **From `sm` up: the centred modal as today** (`max-h-[calc(100dvh-2rem)]`, scrolling body, footer visible). **Side sheets** (budget drawer, contributions): full width below `sm`, `max-w-md` from `sm` up. Short confirmation dialogs (remove category, delete transaction) may stay a bottom-anchored card below `sm` instead of full screen, but their actions are still full width. **On-screen keyboard:** use `dvh` units, never `vh`. The focused field must stay visible above the keyboard (the browser scrolls the body because the footer is sticky inside it, not `fixed` to the viewport). **Autofocus:** only the amount field in the transaction dialog. Other dialogs don't autofocus on touch, so the keyboard doesn't cover the form before the user sees it. | Centred modals at 360px leave about 300px for long forms and hide the save button behind the keyboard. A sticky footer keeps "Guardar" reachable. |
| 74 | Long text and amounts | **Amounts are never truncated, ellipsized or wrapped mid-number.** They use `whitespace-nowrap tabular`, and the label next to them shrinks or truncates instead. Check them with **`$ 99.999.999,99`** in ES and **`ARS 99,999,999.99`** in EN. KPI values use the `*-mobile` type tokens below `md`. If a KPI still doesn't fit in a 2-column grid at 360px, that grid becomes 1 column. **User data** (category, goal, transaction description, Shared Space and partner names) **truncates to one line** with `min-w-0 truncate` plus a `title` attribute, and the full text shows in the edit dialog or detail view. Goal names on goal cards may use 2 lines (`line-clamp-2`). **UI copy** (translated labels, headings, helper text, alerts, empty states, Co-pilot text) **wraps and is never truncated**. The one exception is the page title in the header, which truncates. **Buttons:** labels don't wrap. If a Spanish label doesn't fit, the button becomes full width below `sm`; we don't shorten the copy. Badges and chips may wrap to a new line in their container. | Hiding part of an amount changes its meaning, so it is never truncated. User names are unbounded. Spanish copy runs about 20–30% longer than English and must always be complete. |
| 75 | Max width and landscape | **Main content max width stays `max-w-[1200px]`, centred** (DESIGN.md), from 1280 to 1440px and wider. Charts and grids never stretch past it. Text-heavy blocks (Co-pilot chat, settings forms, auth cards) are capped at about `max-w-2xl` inside it. Auth pages use one centred card at every width. **Landscape phones** (about 640–932px wide and under 450px tall) **are supported, not optimised**: the layout follows the width (`sm`/`md`). The header stays sticky but on one row (`md`). Dialogs scroll inside, with their sticky footer. The FAB stays. Nothing may be cut off vertically: no `h-screen`, use `min-h-dvh` or `max-h-dvh`. | Very long lines hurt reading on wide screens. Landscape use is rare for this app, but it must not break. |
| 76 | Inputs on phones | **Money inputs:** `type="text"`, `inputMode="decimal"`, `autoComplete="off"` (already in place). Never `type="number"`, because it rejects the ES comma (#64) and changes the value on scroll. **Integer percent inputs:** `inputMode="numeric"`. **Email:** `type="email"`, `autoComplete="email"`, `autoCapitalize="none"`. **Password:** `autoComplete="current-password"` or `"new-password"`. **Input text is at least 16px below `md`**, so iOS Safari doesn't zoom on focus. Dates use the native `type="date"` picker. Set `enterKeyHint` on the last field of a form (`"done"`, or `"send"` in the Co-pilot). | The right keyboard appears on Android and iOS, and iOS doesn't auto-zoom. |

**Amendments accepted at P8 acceptance (FOR-137, 2026-12-02, PO):**
- **#74, button labels at 320px:** below `sm`, a long Spanish button label may wrap onto 2 lines, as long as the button stays at least 44px tall. Wrapping keeps the copy whole, which is better than truncating it.
- **#69, header contents:** the partner filter uses its short labels everywhere below `xl`. The split indicator shows in the header from `xl`, in the sidebar from `lg`, and in the nav sheet's members block below `lg`. The header title truncates and carries a `title` attribute, because each page repeats its own heading.

Nothing in P8 changes the API, the contract or the database. No new dependencies. `viewport-fit=cover` may be added to the `index.html` viewport meta so `env(safe-area-inset-*)` works (#68, #73).

### Decisions (resolved in P9 — 2026-12-19, PO)

The user chose the stack on 2026-12-08 and revised it on 2026-12-19 (see Milestone P9). This records it (FOR-143). Free-tier limits were checked against the provider docs on 2026-12-19.

| # | Decision | Choice | Rationale |
|---|---|---|---|
| 77 | No credit card (hard constraint) | **No service may have a card on file.** Every service runs on a free plan that needs no card. A provider that asks for a card or a billing account is out, even if usage would stay free. | User requirement. With no card, nothing can ever be billed, so cost is $0 by construction. |
| 78 | Hosting | **Web:** Cloudflare Pages. **API:** Render free web service (Docker, one instance). **Database:** Neon Free (Postgres). Put Render and Neon in the same or nearby regions, close to the users. **Superseded:** Google Cloud Run (needs a billing account with a card) and Supabase Postgres (a free project pauses after about 7 days of low activity, and the couple uses the app only now and then). | All three are free with no card (#77). Render may restart a free service at any time; the API is already stateless apart from the database. |
| 79 | Same-origin `/api` proxy | A **Pages Function** (`functions/api/[[path]].ts`) forwards `/api/*` to the Render URL, which comes from a Pages environment variable. The browser sees **one origin**, so the refresh cookie `tandem_rt` is **first-party** and production uses **`SameSite=Lax`** (`Secure`, `HttpOnly`, `Path=/api/auth` as in #5). The `X-Requested-With: tandem` check stays. **No custom domain** is needed. The proxy passes `Set-Cookie` back unchanged. Static files never invoke the function. **Supersedes** the cross-site `SameSite=None` part of #5 and #44. | Safari and other browsers block or limit third-party cookies, so a cross-site refresh cookie would break sign-in after a reload. Same-origin avoids CORS preflights too. Workers free allows 100k function requests a day, far above our use. |
| 80 | Client IP and rate limits | The proxy sends the visitor's IP from `CF-Connecting-IP` plus the header **`X-Tandem-Proxy-Secret`**. The API **trusts the forwarded IP only when the secret matches**; otherwise it uses the socket address. **The rate-limit store stays in memory**: a free Render service is a single instance, so the counts are correct. Revisit if the API ever runs more than one instance. **Supersedes** the "`trust proxy` for Cloud Run" part of #44. Answers the rate-limit item of FOR-113. | Behind the proxy every request comes from Cloudflare, so without the forwarded IP all users would share one bucket. The secret stops a client from spoofing its IP by sending the header directly to Render. |
| 81 | Keep-awake | A free **Cloudflare cron Worker** calls **`GET /api/health/live`** on the Render URL **every 10 minutes**. That endpoint never touches the database. The existing `/api/health` (`SELECT 1`) is not used for the ping. | Render's free service sleeps after 15 minutes idle and takes about 1 minute to wake. One service running all month uses at most 744 hours, under the 750 free instance hours. Neon still scales to zero, so its 100 CU-hours last. |
| 82 | Database connections and migrations | The app uses Neon's **pooled** URL (`DATABASE_URL`, `-pooler` host). Prisma Migrate uses the **direct** URL (**`DIRECT_URL`**, `directUrl` in `schema.prisma`). Both require SSL. **`prisma migrate deploy` runs in the container start command**, before `node dist/main.js`, because Render's free plan has no pre-deploy command. A failed migration stops the start, so the old version keeps serving. Local and CI keep using Docker Postgres. | Neon's recommended setup for Prisma. Migrations still run on every deploy without a paid feature. |
| 83 | Production email (**settles #2**) | A **Google Apps Script web app** deployed from the user's Gmail, used as an **HTTPS mail relay**. It sends with `MailApp`. The API selects it with `MAIL_TRANSPORT=apps-script` and sends `POST` to `MAIL_RELAY_URL` with `{ to, subject, html, text }` and the token **in the JSON body** (`MAIL_RELAY_TOKEN`). Apps Script can't read request headers, and a token in the URL would end up in logs. The console transport stays the default for dev and tests. An email failure is logged and never blocks the user flow. | Free, no card, no domain. A consumer Gmail account can send to **100 recipients a day**, plenty for invites and resets for two people. **SMTP is impossible** on Render free, which blocks outbound ports 25, 465 and 587. **Brevo, Resend and SES** need a domain we own. |
| 84 | AI Co-pilot in production | **Off:** `AI_INSIGHTS_ENABLED=false`. It stays off until the user approves spend on a provider key. FOR-115 (real-provider smoke test) stays in the backlog. | No card anywhere (#77), and the Co-pilot is the only feature that costs money per use. With the flag off the AI routes return 404 and the UI hides them (#55). |
| 85 | Accounts and secrets | **The user creates every account and every secret**: Cloudflare, Render (connected to GitHub), Neon, and the Apps Script relay. Secret values go only into the Render dashboard, Pages or Worker variables, Script Properties or GitHub Actions secrets. **Agents never see or handle real credentials.** `render.yaml` declares secrets with `sync: false`. Nothing secret is in the repo or in any `VITE_*` variable. | CLAUDE.md §7. Keeps credentials out of transcripts and the repo. |
| 86 | Refresh grace window (FOR-151) | Within **`REFRESH_REUSE_GRACE_SECONDS`** (default **30**, 0–300, 0 = off) of a rotation, the **immediately-previous** refresh token may be presented **once** while its successor is still unused. The API then **rotates the successor**: it revokes the successor (which nobody received) and issues a fresh token in the same family. Everything else is still reuse and revokes the family: presenting it after the window, presenting it a second time, presenting it after the successor was used or the family was logged out, and presenting any older token. The same compare-and-set rotation keeps concurrent requests safe; a request that loses a rotation race takes the same grace path. Tokens stay stored only as hashes. Refines #5. | A reload or network drop during `POST /auth/refresh` lost the new cookie, and the retry with the old token signed the user out. Tokens are hashed, so the already-issued successor can't be handed out again; reissuing is the only safe option. A thief has to use a just-rotated token within 30 s, and that use still leaves a token that triggers reuse detection. |

Nothing in P9 changes the API contract or the business rules. The production env check (FOR-104) must require the values these decisions depend on, with no localhost defaults.

**Implementation notes (BE, 2026-12-19):**
- **Invite email language:** the invitee's account locale if they already have an account, otherwise the inviter's locale. The reset email uses the user's locale.
- **Fire-and-forget email:** emails are sent without the request waiting for them. A relay failure is logged, never shown to the user, and never delays the response. This also keeps forgot-password timing constant.
- **Client IP header:** the proxy also sends `X-Tandem-Client-IP`, which the API prefers when the secret matches (#80). Cloudflare may rewrite `CF-Connecting-IP` on subrequests to Render, which is itself behind Cloudflare.
- **Database checks:** the CHECK constraints listed in FOR-113 already existed in migration `20261114162443`. A new e2e test now asserts them.
- **Region:** Render `virginia` with Neon AWS `us-east-1`. Render has no South America region, and keeping the API and database together matters more than distance to the browser.
- **Prisma CLI:** `prisma` moved to `dependencies`, because the container runs `prisma migrate deploy` at start.
