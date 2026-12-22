# Shift Tracker — Mandatory Master Skill Protocol

> **MANDATORY FIRST STEP**: Before planning, creating, editing, refactoring, auditing, debugging, or testing anything in `c:\Users\Programmer\Desktop\shift-tracker`, you **MUST** call `read_file` on:
>
> `c:\Users\Programmer\Desktop\shift-tracker\.agents\skills\shift-tracker-master\SKILL.md`
>
> This consolidated workspace master skill contains all **31 global skills** tailored to Shift Tracker's exact architecture (React 19, TypeScript 5.8, Tailwind CSS v4, Vite 6, Express 4, Neon Serverless PostgreSQL, Vercel). Do **NOT** call the 31 individual global skills separately when `shift-tracker-master` applies—always use `shift-tracker-master` as the single source of truth.

---

## Non-Negotiable Gates Recap

1. **Read Master Skill First**: Always load `.agents/skills/shift-tracker-master/SKILL.md` via `read_file` once per task before making plans or code edits.
2. **Core Technical & Security Invariants**:
   - **RBAC**: Enforce exact PascalCase roles (`'Developer'` > `'Admin'` > `'User'`), IDOR protection, and impersonation limits.
   - **SQL & Notes Privacy**: Double-quote camelCase `users."firstName"` and `users."lastName"`; use parameterized queries; preserve `notes`/`public_notes` on bulk shift changes; never leak private `notes` on shared/public endpoints.
   - **ESM Imports**: All relative imports inside `server/` and `api/` must include `.js` extensions.
3. **Verification Before Completion**: Never claim a task is complete without fresh exit-code `0` verification from `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) — plus `npx tsx test-e2e-verification.ts` when auth, routes, or user flows are touched (report honestly if skipped).
