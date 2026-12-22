---
name: shift-tracker-master
description: >-
  Unified workspace master skill for developing, refactoring, auditing, debugging,
  testing, and deploying the Shift Tracker application (React 19 + TypeScript +
  Tailwind CSS v4 + Vite 6 + Express 4 + Neon Serverless PostgreSQL + Vercel).
  Consolidates 31 global skills covering clean architecture, React 19 UI & CMIS
  data tables, Tailwind v4 & print layouts, Node/Express thin controllers & services,
  Neon Serverless PostgreSQL schema & batch optimization, PascalCase RBAC/IDOR
  security & audit logging, systematic debugging, Puppeteer E2E testing, and
  mandatory verification before completion. Always read and apply this single skill
  instead of calling individual global skills for Shift Tracker tasks.
risk: safe
source: self
date_added: "2026-12-22"
---

# Shift Tracker Master (`shift-tracker-master`)

This single workspace master skill consolidates all **31 global skills** required for developing, refactoring, auditing, debugging, testing, and deploying **Shift Tracker** (`c:\Users\Programmer\Desktop\shift-tracker`). Read this file once per Shift Tracker task; do **not** call the individual constituent skills separately.

---

## 1. Consolidated Global Skills Roster (31 Skills)

1. **Planning & Clean Architecture (4)**
   - `concise-planning` — Atomic, reviewable file-and-test checklists before multi-file changes.
   - `writing-plans` — Structured execution plans with clear verification steps for complex features.
   - `software-architecture` — Clean Architecture & DDD boundaries isolating domain logic from UI and HTTP layers.
   - `clean-code` — Single-responsibility functions, early returns, shallow nesting, and clear domain naming.
2. **Frontend UI, Tailwind v4 & Data Tables (6)**
   - `react-patterns` — Container/presentational separation, custom hooks, and clean state ownership.
   - `react-best-practices` — Memoization and render hygiene for dense grids and calendars.
   - `tailwind-patterns` — Tailwind CSS v4 CSS-first `@import "tailwindcss"` and dark/print variants.
   - `tailwind-design-system` — Consistent color coding for shift types, holidays, and status badges.
   - `cmis-table-patterns` — 300–350ms debounced search, whitelisted sortable headers, dynamic pagination, and exact count summaries.
   - `cc-skill-frontend-patterns` — Modal lifecycle hygiene, accessible form controls, and resilient UI composition.
3. **Backend, REST APIs & TypeScript (6)**
   - `nodejs-backend-patterns` — Express 4 route modularization, middleware ordering, and error handling.
   - `nodejs-best-practices` — Safe async flows, ESM compatibility, and serverless-friendly lifecycle design.
   - `cc-skill-backend-patterns` — Thin controllers delegating domain rules to dedicated `server/services/*.ts`.
   - `api-patterns` — Consistent RESTful contracts, query parameters, and clean HTTP status semantics.
   - `typescript-pro` — Strict end-to-end TypeScript interfaces across DB rows, API payloads, and UI types.
   - `typescript-expert` — Zero `any` in new code, type guards, and discriminated unions for domain states.
4. **Database & Neon Serverless PostgreSQL (6)**
   - `neon-postgres` — `@neondatabase/serverless` tagged templates, cold-start resilience, and branching safety.
   - `using-neon` — Serverless query execution and connection lifecycle practices.
   - `database-design` — 3NF relational integrity, foreign keys, `UNIQUE` constraints, and safe schema evolution.
   - `sql-pro` — Accurate PostgreSQL quoting, JSONB handling, and idempotent `ON CONFLICT` upserts.
   - `sql-optimization-patterns` — N+1 elimination via JOINs, `ANY(...)`, and chunked `unnest(...)` batches.
   - `postgresql-optimization` — Index-friendly predicates and bounded date-range queries.
5. **Security, RBAC & Auth (5)**
   - `security-auditor` — Privilege hierarchy enforcement and audit-trail verification.
   - `cc-skill-security-review` — Diff-level review for IDOR, mass assignment, data leaks, and auth bypasses.
   - `auth-implementation-patterns` — JWT verification, Bcrypt salting/rounds, and middleware guards.
   - `broken-authentication` — Preventing role escalation, weak session checks, and improper impersonation.
   - `web-security-testing` — Parameterized SQL injection defense, XSS hygiene, and input validation.
6. **Debugging, E2E Testing & Verification (4)**
   - `systematic-debugging` — Root-cause reproduction before patching; 3-fix architectural stop rule.
   - `verification-before-completion` — Mandatory fresh exit-code `0` checks before claiming completion.
   - `webapp-testing` — Browser automation patterns for multi-step UI workflows.
   - `e2e-testing` — End-to-end verification using Puppeteer (`test-e2e-verification.ts`).

---

## 2. Shift Tracker Architecture & Domain Profile

- **Frontend Stack**: React 19, TypeScript 5.8, Tailwind CSS v4 (`@tailwindcss/vite`), Vite 6, `react-router-dom` v7, Framer Motion, Lucide React, `date-fns`, `papaparse`, `react-hot-toast`.
  - **Core Files**: `src/types.ts`, `src/index.css`, `src/context/AuthContext.tsx`, `src/context/ModalContext.tsx`.
  - **Key Components**: `ScheduleGrid.tsx`, `Calendar.tsx`, `ShiftTracker.tsx`, `UsersTable.tsx`, `ActivityLogsView.tsx`, `ScheduleRequestsAdminView.tsx`, `AdminDashboard.tsx`, `Pagination.tsx`.
  - **Domain Utils**: `src/utils/MonthlyScheduleGenerator.ts`, `src/utils/philippineHolidays.ts`, `src/utils/date.ts`, `src/utils/hours.ts`.
- **Backend & Deployment**: Express 4 (`server/index.ts`), Vercel serverless adapter (`api/index.ts`, `vercel.json`), ESM (`"type": "module"`).
  - **Core Files**: `server/db.ts`, `server/auth.ts`, `server/utils/activityLogger.ts`.
  - **Routes**: `server/routes/scheduleRequests.ts`, `server/routes/activityLogs.ts`, `server/routes/holidays.ts`.
  - **Services**: `server/services/dashboardMetricsService.ts`, `server/services/scheduleDenialService.ts`, `server/services/shiftSwapService.ts`.

---

## 3. Frontend Engineering Standards (React 19, Tailwind v4, Tables & Print)

- **Component & Render Performance**: Split container data-fetching from presentational cells/rows. Prevent unnecessary re-renders in `ScheduleGrid.tsx`, `Calendar.tsx`, and `ShiftTracker.tsx` when toggling months, modals, or filters.
- **Tailwind CSS v4 & Print Layout**:
  - Maintain CSS-first configuration in `src/index.css` (`@import "tailwindcss";` and `@custom-variant dark (&:is(.dark *));`).
  - Preserve landscape legal print rules (`@page { size: 13in 8.5in; }`, `.print-dept-header`, `.signatories-container`, and borderless print tables).
- **Data Tables (`cmis-table-patterns`)**:
  - Use 300–350ms debounced search on text filters.
  - Provide whitelisted sortable headers with visual sort direction indicators.
  - Use dynamic pagination (`Pagination.tsx`) and reset to page 1 whenever search or filters change.
  - Display exact record count summary: `"Showing {from} to {to} of {total} entries"`.
- **Modals & Safe Dates**:
  - Manage dialogs cleanly through `ModalContext.tsx` without memory leaks or unhandled backdrop state.
  - Anchor `YYYY-MM-DD` date strings at noon (`new Date(\`${date}T12:00:00\`)`) before formatting to prevent timezone day-shift bugs.

---

## 4. Backend Architecture, REST APIs & Strict TypeScript

- **Thin Controllers & Domain Services**: Keep route handlers in `server/index.ts` and `server/routes/*.ts` focused on auth, validation, and HTTP mapping. Place business logic (swaps, denials, dashboard metrics, schedule generation) in `server/services/*.ts`.
- **CRITICAL ESM Import Rule**: Because `package.json` uses `"type": "module"` and Vercel runs `api/index.ts`, **all** relative imports in `server/` and `api/` **must** include `.js` extensions (e.g., `import sql from './db.js'`).
- **Strict TypeScript & Validation**: Define explicit row/request/response interfaces instead of `any`. Validate inputs early with clear HTTP status codes (`400`, `401`, `403`, `404`, `500`), and never leak internal stack traces or raw DB diagnostics in production responses.
- **Audit Logging**: Record all shift updates, bulk updates, swap/change approvals or denials, and sensitive admin mutations through `logActivity(...)` in `server/utils/activityLogger.ts`.

---

## 5. Neon Serverless PostgreSQL Schema & Optimization Guardrails

- **Schema Tables (`server/db.ts`)**: `departments`, `users`, `shifts`, `schedule_requests`, `activity_logs`, `notifications`. Keep `initDB()` idempotent for serverless cold starts.
- **CRITICAL Identifier Quoting**: `users."firstName"` and `users."lastName"` are camelCase and **must always** be double-quoted in PostgreSQL queries.
- **`shifts` Contract**:
  - `UNIQUE(user_id, date)` with `date` stored as `VARCHAR(20)` (`YYYY-MM-DD`).
  - Separates private `notes` from shared `public_notes`. Bulk shift updates and clears **must** preserve existing `notes` and `public_notes` rows.
- **`schedule_requests` Contract**:
  - `type` (`'swap' | 'change'`), `details` (`JSONB`), `target_status`, `admin_status` (`'pending' | 'accepted' | 'denied' | 'partially_accepted'`), `is_archived_by_admin`, and `archived_at` (auto-purged after 30 days).
- **Query Safety & Batch Performance**:
  - Always use parameterized `sql\`...\`` tagged templates. `sql.unsafe(...)` is permitted **only** after a strict allowlist lookup (such as sort column/direction).
  - Avoid N+1 queries using `JOIN`s, `ANY(${ids}::int[])`, and chunked `unnest(...)` batch operations (chunk size `100`).
  - Never execute destructive `DROP`, `TRUNCATE`, or unrestricted `DELETE` commands without explicit user confirmation.

---

## 6. Security, RBAC & IDOR Prevention

- **Exact PascalCase Roles**: `'Developer'` > `'Admin'` > `'User'`, enforced via `authenticateToken`, `requireDeveloper`, and `requireAdminOrDeveloper` in `server/auth.ts`.
- **Mandatory Privilege Invariants**:
  - `'User'` cannot directly edit shifts (`POST /api/shifts` returns `403`), cannot self-approve swap/change requests, and can only edit own notes (`PUT /api/shifts/notes`) and own profile (`PUT /api/auth/profile`).
  - `'Admin'` cannot view, create, edit, promote to, or delete `'Developer'` accounts, and cannot create, edit, or delete `'Admin'` accounts.
  - `'Developer'` accounts cannot be deleted through the app. `/api/auth/impersonate` requires `'Developer'` and forbids impersonating `'Admin'`.
  - **Notes Privacy (CRITICAL)**: Private `notes` must **never** be returned by `/api/public/shifts`, `/api/users/:id/shifts`, or `/api/shifts/all` — return `public_notes` only.
- **Auth & Secret Hygiene**: Use Bcrypt (`10` salt rounds), 24h JWT expiration, and never commit `.env` files or hardcoded production secrets.

---

## 7. Systematic Debugging, Planning & Differential Review

- **Atomic Planning**: For any multi-file change, produce a concise, reviewable checklist of affected files and verification steps before editing.
- **The Iron Law & 3-Fix Stop Rule**:
  - Never patch symptoms without reproducing and proving root cause first.
  - After **3 failed consecutive fixes**, stop patching and re-evaluate architecture, schema state, or runtime boundaries.
- **Differential Review Checklist (Before Finalizing)**:
  - [ ] All relative imports in `server/` and `api/` use `.js` extensions?
  - [ ] All SQL references to `firstName` / `lastName` are double-quoted?
  - [ ] Private `notes` are preserved on bulk updates and never leaked on shared/public endpoints?
  - [ ] Every modified endpoint enforces exact PascalCase RBAC and IDOR invariants?
  - [ ] Significant mutations invoke `logActivity(...)` and avoid N+1 queries?

---

## 8. Windows PowerShell Execution & Mandatory Verification Gate

- **Windows PowerShell 5.1**: Use `;` and check `$LASTEXITCODE` (never bash `&&` or `||` chaining, and avoid POSIX-only commands like `rm -rf`).
- **Verification Before Completion (MANDATORY GATE)**:
  - Never claim a task, feature, bugfix, or refactor is complete without running applicable checks after the final edit and observing exit code `0`:
    1. TypeScript check / lint: `npm run lint` (`tsc --noEmit`)
    2. Production build: `npm run build` (`vite build`)
    3. E2E verification (when touching auth, routes, or UI flows): `npx tsx test-e2e-verification.ts` — if skipped because no local server or database is running, state that explicitly and honestly.
  - Report exact commands executed and their real pass/fail output.
