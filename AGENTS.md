# Shift Tracker — Engineering Standards & Global Skills Protocol

This repository adheres strictly to the following global development skills and engineering standards across all tasks, refactors, features, and bug fixes.

---

## 1. Planning & Execution Gate
* **Active Skills**: `concise-planning`, `writing-plans`, `software-architecture`, `clean-code`
* **Protocol**:
  - For any multi-step task or non-trivial change, always produce an atomic, reviewable checklist before modifying code.
  - Apply Clean Architecture & DDD: isolate business rules (e.g. shift auto-generation, Philippine holiday multipliers, rest period limits) from UI and transport logic.
  - Follow `clean-code`: single-responsibility functions, early returns, clear domain terminology, avoiding deep nesting.

---

## 2. Frontend Development & Design
* **Active Skills**: `react-patterns`, `react-best-practices`, `tailwind-patterns`, `cmis-table-patterns`, `cc-skill-frontend-patterns`
* **Stack**: React 19, Tailwind CSS v4 (`@tailwindcss/vite`), Vite 6, Lucide React, Framer Motion
* **Protocol**:
  - **Component Structure**: Split container and presentational concerns. Keep calendar and grid views (`ScheduleGrid.tsx`, `Calendar.tsx`, `ShiftTracker.tsx`) performant by avoiding unnecessary re-renders.
  - **Styling**: Adhere strictly to Tailwind CSS v4 principles (CSS-first configuration, theme token consistency, accessible form styling).
  - **Data Tables (`cmis-table-patterns`)**:
    - Debounced search (300–350ms) on filters.
    - Sortable table headers with visual sort direction indicators.
    - Dynamic pagination with customizable per-page limits.
    - Exact record count summary: `Showing {from} to {to} of {total} entries`.
  - **Modals & Context**: Manage dialogs cleanly through `ModalContext.tsx` without memory leaks or unhandled backdrop dismissals.

---

## 3. Backend Architecture & REST APIs
* **Active Skills**: `nodejs-backend-patterns`, `cc-skill-backend-patterns`, `api-patterns`, `typescript-pro`
* **Stack**: Node.js, Express 4, TypeScript (`tsx`)
* **Protocol**:
  - Keep controllers thin; extract domain operations into dedicated services (e.g., `scheduleDenialService.ts`, `shiftSwapService.ts`).
  - Standardize REST response formats: `{ success: boolean, data?: T, error?: string }`.
  - Maintain 100% strict TypeScript typing across all request handlers and response types; never use `any`.

---

## 4. Database & Neon Serverless PostgreSQL
* **Active Skills**: `neon-postgres`, `using-neon`, `database-design`, `sql-optimization-patterns`, `postgresql-optimization`
* **Stack**: Neon PostgreSQL (`@neondatabase/serverless`)
* **Protocol**:
  - Ensure 3NF relational integrity for users, departments, shifts, swap requests, and activity logs.
  - Optimize queries for schedule date ranges with composite indexes (e.g. `(user_id, shift_date)`).
  - Prevent N+1 queries during calendar view rendering; batch or join user and department data.
  - Leverage connection pooling and handle serverless connection lifecycles appropriately.

---

## 5. Security, RBAC & Audit Trails
* **Active Skills**: `security-auditor`, `cc-skill-security-review`, `auth-implementation-patterns`, `broken-authentication`, `web-security-testing`
* **Protocol**:
  - **RBAC**: Strictly enforce role verification (`admin` vs `employee`).
  - **IDOR Prevention**: Verify that employees can only view or request modifications for their own shifts; prevent employees from approving their own shift swaps.
  - **Auth Security**: Maintain secure JWT token lifecycle and Bcrypt password hashing rounds.
  - **Injection Prevention**: Always use parameterized SQL queries in Neon client calls.
  - **Audit Logging**: Record significant mutations (swap approvals, schedule generations, user edits) through `activityLogger.ts`.

---

## 6. Systematic Debugging & Verification Gate
* **Active Skills**: `systematic-debugging`, `verification-before-completion`, `webapp-testing`, `e2e-testing`
* **Protocol**:
  - **Systematic Debugging**: When an issue arises, find the root cause via a 4-phase investigation (reproduce, isolate, identify, test fix) instead of applying speculative surface patches.
  - **Mandatory Completion Gate**:
    - Never claim a task is complete without fresh verification evidence.
    - Execute and verify clean exit for:
      1. TypeScript check / lint: `npm run lint` (`tsc --noEmit`)
      2. Production build: `npm run build`
      3. E2E verification test: `test-e2e-verification.ts` (when touching user flows or routes).
