# Plan — Phase 1: RBAC cleanup (ready for selling)

| Stage | Status | Output |
|---|---|---|
| Analysis | Done | This document |
| Approval | Done | Decisions in section 9 |
| Build | Done | backend + frontend + migration 0020 (branch `feature/rbac-phase1`) |

Phase order (agreed): **1 RBAC cleanup** → 2 Owner self-service → 3 Plans & features → 4 Billing.

---

## 1. Goal

Make every access decision come from **permissions** (not role names), and make custom roles **belong to one business**.

After Phase 1:
- A custom role works exactly like its ticked permissions say.
- One business can never see another business's custom roles.
- Phase 3 (plans) can plug in with one extra check: "plan has this feature".

**Rule for Phase 1: no behaviour change for today's users.** Super Admin, Business Owner and Salesperson keep doing exactly what they do now. Tests prove it.

---

## 2. What is wrong today (from the code)

| # | Problem | Evidence |
|---|---|---|
| P1 | Roles are global | `roles` table has no `company_id`; `name` is unique across the whole CRM |
| P2 | Access is decided by role **names** | 13 backend modules check names (`team` 15, `users` 11, `leads` 4, `kpis` 4, `pipeline` 3, `projects` 3, …). Only API entry points check permissions |
| P3 | Custom roles are broken | A custom role gets only its permission keys, but services still ask "are you SALESPERSON / BUSINESS_OWNER?" → it fails on Projects, Pipeline, Team, KPIs |
| P4 | Permission list is too small | 14 keys only: `leads.*`, `users.*`, `roles.*`, `features.read` (unused). Nothing for projects, pipeline, reports, templates, lead fields, team, dashboard, AI |
| P5 | Data scope is tied to names | `access/scope.py`: SUPER_ADMIN/BUSINESS_OWNER = see all, others = own records |
| P6 | Frontend menus use role names | `nav.ts` (9), `UsersPage` (11), `TeamPage` (7), `RolesPage` "Works like" exists only in the UI, the backend ignores it |

Today's data: SUPER_ADMIN 1 user, BUSINESS_OWNER 4, SALESPERSON 7, MARKETING 0, **custom roles 0** → low migration risk.

---

## 3. Design

### 3.1 Roles get two new fields

| Field | Values | Meaning |
|---|---|---|
| `company_id` | empty = **system role** (shared template) · set = **custom role of that business** | Fixes P1 |
| `data_scope` | `business` · `team` · `own` | Which records the role sees. Replaces name checks in `scope.py` (P5) |

- Role name unique **per business** (`company_id + name`). System names (SUPER_ADMIN, BUSINESS_OWNER, SALESPERSON) are reserved.
- System roles stay global and cannot be edited by a business.

### 3.2 One allowed name check: the platform boundary

`is_platform_admin(user)` = has SUPER_ADMIN **and** no `company_id`.
Kept in **one helper only** (`access/platform.py`). It marks "the CRM seller" vs "a customer" — that is not a tenant permission. Every other name check goes away.

### 3.3 New permission catalogue

Each key is tagged with the feature it will belong to in Phase 3 (plans).

| Module (future plan feature) | Keys | Notes |
|---|---|---|
| Platform (Super Admin only) | `businesses.read`, `businesses.manage` | Never given to a business role |
| Users | `users.read`, `users.create`, `users.update`, `users.delete` | exist |
| Roles | `roles.read`, `roles.create`, `roles.update`, `roles.assign` | exist |
| Projects | `projects.read`, `projects.create`, `projects.update`, `projects.delete` | new |
| Team | `team.manage` | assign people to projects; new |
| Leads | `leads.read`, `leads.create`, `leads.update`, `leads.delete`, `leads.assign` | exist |
| Leads | `leads.work` | "can own leads / be picked as a salesperson"; replaces "is SALESPERSON" checks; new |
| Leads | `leads.export` | **skipped** — no CSV export exists yet; add with the feature |
| Pipeline | `pipeline.read`, `pipeline.manage` | new |
| Lead fields | `lead_fields.manage` | new |
| Follow-ups & reminders | `followups.read` | new |
| Follow-ups & reminders | `reminders.read` | new (Reminders menu is salesperson-only today) |
| Templates | `templates.read`, `templates.manage` | new |
| Dashboard | `dashboard.read` | new (KPIs page) |
| Reports | `reports.read` | new |
| NEXUS AI | `assistant.use` | new |
| — | `features.read` | **remove** (unused) |

### 3.4 System roles = today's behaviour, written as permissions

| Key | Super Admin | Business Owner | Salesperson |
|---|---|---|---|
| data_scope | all businesses | business | own |
| businesses.* | ✓ | – | – |
| users.* / roles.* | ✓ | – *(Phase 2)* | – |
| projects.read | ✓ | ✓ | ✓ |
| projects.create/update/delete | ✓ | – *(Phase 2)* | – |
| team.manage | ✓ | ✓ | – |
| leads.read | ✓ | ✓ | ✓ |
| leads.create/update/delete | ✓ | – | ✓ |
| leads.assign | ✓ | ✓ | – |
| leads.work | – | – | ✓ |
| pipeline.read | ✓ | ✓ | ✓ |
| pipeline.manage | ✓ | ✓ | – |
| lead_fields.manage | ✓ | ✓ | ✓ |
| followups.read | – | ✓ | ✓ |
| templates.read/manage | – | ✓ | ✓ |
| dashboard.read | ✓ | ✓ | ✓ |
| reports.read | ✓ | ✓ | – |
| assistant.use | ✓ | ✓ | ✓ |

> Every ✓/– above mirrors a current name check. Build step B1 verifies each one against the code before the migration is written; any mismatch is fixed toward **current behaviour**.

### 3.5 Safety rules (built in Phase 1, used in Phase 2)

- **No privilege escalation:** a user can only grant permissions they have themselves.
- **Platform keys** (`businesses.*`) can never be ticked on a business role.
- **Business boundary:** a custom role can only be assigned to users of the same business.
- **Last admin guard** stays as today.
- **Only Super Admin** can create a Business Owner or give the BUSINESS_OWNER role (decision 1).

---

## 4. Build steps

### Backend
| Step | Work |
|---|---|
| B1 | Map every name check (list in §6) to its permission; confirm the matrix in §3.4 |
| B2 | Migration `0020_rbac_permissions`: delete MARKETING role (0 users); add `roles.company_id`, `roles.data_scope`; swap unique(name) → unique(company_id, name); insert new keys; grant per §3.4; delete `features.read`. Downgrade path included |
| B3 | `access/platform.py` (`is_platform_admin`) + `access/scope.py` reads `data_scope` |
| B4 | Replace name checks module by module: projects → pipeline → lead_fields → templates → leads → team → users → kpis → reports → assistant → businesses |
| B5 | API routes: add `require_permission(...)` for the new keys (projects, pipeline, reports, templates, dashboard, AI) |
| B6 | Roles API: create/list custom roles inside the actor's business; Super Admin can view/edit any business's roles (audited); block escalation and platform keys |
| B7 | `/auth/me` already returns `permissions` — add `data_scope` |

### Frontend
| Step | Work |
|---|---|
| F1 | `nav.ts`: menu items use `permission` instead of `roles`; remove Campaigns menu and MARKETING from role lists/labels |
| F2 | Route guards use permissions (most already use `PermissionRoute`) |
| F3 | Users, Team, Leads, KPIs, Pipeline, Projects pages: role-name checks → permission checks |
| F4 | Roles page: replace "Works like" with **Data scope** + permission ticks grouped by module |

---

## 5. Tests

| Test | Proves |
|---|---|
| Parity matrix (each system role × each endpoint) | No behaviour change (rule in §1) — written **before** the refactor, must pass before and after |
| Custom role works | A custom "Sales Manager" (team scope + leads.assign) can do exactly its ticks |
| Business isolation | Business A cannot list, use or assign Business B's custom roles |
| No escalation | Granting a key you don't have → 403 |
| Platform keys blocked | `businesses.manage` on a business role → 422 |
| Migration up/down | `alembic upgrade` / `downgrade` clean on a copy of local DB |
| Existing suites | All 80 backend + 21 frontend tests still pass |

---

## 6. Name checks to replace (from code)

| File | Checks | Becomes |
|---|---|---|
| access/scope.py | ALL vs OWN by name | `data_scope` |
| auth/dependencies.py | `require_admin_permission` | `is_platform_admin` |
| businesses/service.py | Super Admin only | `businesses.*` |
| projects/service.py | view roles, create = Super Admin | `projects.*` |
| pipeline/service.py | read/manage roles | `pipeline.*` |
| lead_fields/service.py | manage roles | `lead_fields.manage` |
| message_templates/service.py | owner/salesperson | `templates.*` |
| leads/service.py | salesperson rules (4) | `leads.work` + `data_scope` |
| team/service.py | owner / salesperson lists (15) | `team.manage` + `leads.work` |
| users/service.py | Super Admin guards (11) | `users.*` + `is_platform_admin` |
| kpis/service.py, reports/service.py | admin/owner/salesperson view | `dashboard.read` / `reports.read` + `data_scope` |
| auth/service.py | default SALESPERSON on signup | unchanged (system role) |
| assistant/service.py | role labels only | `assistant.use` |

---

## 7. Risks

| Risk | Handling |
|---|---|
| Hidden behaviour change | Parity tests first; refactor one module at a time |
| Someone loses access after migration | Grants copied from current behaviour; verify each local user logs in and sees the same menus |
| Big diff | One module per commit; checks run after each |
| Rollback | Migration has a downgrade; branch kept separate until approved |

## 8. Not in Phase 1

- Owner managing users/projects/roles in the UI → **Phase 2** (the permissions are ready, just not granted).
- Plans, features, limits → **Phase 3**.
- Payments → **Phase 4**.

## 9. Decisions (all answered)

1. ~~May a Business Owner create another Business Owner?~~ **Decided: only Super Admin** creates Business Owners. Owners can create salespeople and custom roles only.
2. ~~Keep MARKETING?~~ **Decided: remove** the MARKETING role and the unbuilt Campaigns menu (0 users). A business can make its own Marketing role later.
3. ~~Super Admin on custom roles?~~ **Decided: view and edit** any business's custom roles (for support). Every change is written to the audit log.
