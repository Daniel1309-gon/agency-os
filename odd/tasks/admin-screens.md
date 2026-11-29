# Admin screens with existing backend

Objective: build the web screens whose backend already exists (payroll administration, user password reset and reactivation, station registration, Rocket.Chat channels), so administration no longer needs the API for them. Branch: `feat/admin-screens` (from `main` `c30120f`). Delivery: `ask-on-risk`, one work-unit commit per task. Test runners: vitest (`pnpm --filter agency-os-web test`, backend `vitest run` and `vitest.integration.config.ts`), `node --test test/api-contracts.test.mjs`.

## Specs

- **S1** Payroll administration in the existing Nómina screen (`/app/nomina`): create a period, compute it, lock it, close it, record a manual adjustment on a line, and configure each operator's commission and points-to-COP rate (FR-29: "Tasa de conversión y porcentaje de comisión individuales configurables por el administrador"). Lines show the operator name instead of the first 8 characters of the id. Each action is shown only to roles that hold its permission (`payroll.configure`, `payroll.close`, `payroll.adjust`).
- **S2** Users screen (`/app/usuarios`): the administrator can reset a user's password (existing `POST /auth/password/reset`) and reactivate a disabled user. Reactivation needs a new backend endpoint; it must reuse the existing auth-version bump rules so sessions stay consistent.
- **S3** Security screen (`/app/seguridad`): the administrator can register a new station (existing `POST /devices`, shows the one-time enrollment code) and register its certificate fingerprint (existing `POST /devices/:id/certificate`). Re-approving a revoked station is out of scope (revocation is terminal).
- **S4** Rocket.Chat channels screen: users with `chat.manage` list, create (existing `POST /rocketchat/channels`), edit and deactivate (`PATCH /rocketchat/channels/:id`) channels, and see the read-only membership drift (`GET /rocketchat/channels/:id/drift`).
- **S5** Navigation, help and the user manual reflect S1–S4. Competencias stay out until the client confirms scope (question 5.3).

Assumption: "esas pantallas" means the screens listed in the reply of 2026-11-25 under "Pantallas de administración que faltan" plus the payroll administration screens, excluding competencias.

## Tasks

| ID | Specs | Route | Status | Evidence |
|---|---|---|---|---|
| T1 | S1 | delegated (writer, parallel unit) | done | `d00ccb3` (Risk: none; web vitest 156/156, build/lint/typecheck pass; parent aligned 4/6-col payroll tables & `.management-subpanel` CSS) |
| T2 | S2 | delegated (writer, parallel unit; backend + contracts owner) | done | `e5883cd`, `0d0fc51` (Risk: item 2 — security; independent verifier caught B1 refresh-token resurrection on reactivate; fixed transactionally in `disableUser` + `enableUser`, pinned 3 regression probes; `admin-users.int.spec.ts` 8/8, `admin.controller.spec.ts` 2/2, `test:contracts:run` 10/10, verifier recheck S2 `met`) |
| T3 | S3 | delegated (writer, parallel unit) | done | `49167f4` (Risk: none; web vitest 156/156; parent fixed `certNotAfter` to parse in America/Bogota via `toIsoDateTime`; verifier S3 `met`) |
| T4 | S4 | delegated (writer, parallel unit) | done | `06154d0` (Risk: none; web vitest 156/156; parent replaced `window.confirm` with inline confirm, fixed nav group test & drift layout; verifier S4 `met`) |
| T5 | S5 | inline (parent owns navigation, DashboardPage, index.css, manual) | done | `3311894` (docs + nav/CSS updates verified: `pnpm build && pnpm test:contracts:run && pnpm lint && pnpm typecheck && pnpm test && pnpm test:requirements` exit 0; verifier S5 `met`) |

Route evidence: the user explicitly asked to launch workers; T1–T4 are independent units with disjoint edit surfaces, each several files of work, launched together. Running authored changed lines across T1–T5 + B1 fix exceed 400 lines (~1,850 lines excluding generated snapshot); delivery strategy `ask-on-risk` applies when the user asks to publish (push/PR).

## Log

- **L1** (2026-11-25) User: "haz esas pantallas ya, lanza al worker para que las haga"
- **L2** (2026-11-25) Context: the previous reply listed as buildable now: payroll administration (create, compute, lock, close periods; operator rate and commission, FR-29) and "restablecer contraseñas y reactivar usuarios; alta y reaprobación de estaciones; creación de canales de Rocket.Chat; competencias, si entran en el alcance." Re-approval excluded (no backend, revocation is terminal); competencias excluded (scope open).
- **L3** (2026-11-25) Resumed session ("continua donde lo dejamos"): reviewed T1–T4 working tree output, fixed `workspace-navigation.test.ts` navbar group assertion for `/app/canales`, fixed `station-registration-view.ts` `certNotAfter` timezone to America/Bogota (`toIsoDateTime`), replaced `window.confirm` in `RocketChatChannels.tsx` with inline confirmation, added payroll 4-col/subpanel CSS in `web-app/src/index.css`, updated `docs/manual-usuario.md` for S1–S4 (T5), verified `admin-users.int.spec.ts` (4/4) and full build/contracts/lint/typecheck/unit/requirements suite, and committed T1–T5 (`d00ccb3`, `e5883cd`, `49167f4`, `06154d0`, `3311894`). Launched independent verifier for T2 (Risk: item 2 — security) and S1–S5.
- **L4** (2026-11-26) Independent verifier passed S1, S3, S4, S5 (`met`) and caught Blocker B1 on S2 (OWASP A07): pre-disable unrevoked `refresh_tokens` resurrected on `POST /api/v1/users/:id/enable`. Fixed in `0d0fc51` by adding `AuthVersionService.revokeUserRefreshTokens` and executing it inside the same Drizzle transaction in both `disableUser` and `enableUser`, pinned all 3 verifier regression probes (`admin-users.int.spec.ts` 8/8 against live Postgres/Redis, `admin.controller.spec.ts`, `compensation-view.test.ts`) plus minor advisories A3/A4/A6. Independent verifier recheck confirmed B1 RESOLVED and S1–S5 all `met`. Feature ready locally on `feat/admin-screens`; push/PR awaits user decision (`ask-on-risk`).
