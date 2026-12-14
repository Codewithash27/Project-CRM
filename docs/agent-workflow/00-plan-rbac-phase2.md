# Plan — Phase 2: Owner self-service

| Stage | Status | Output |
|---|---|---|
| Analysis | Done | This document |
| Decisions | Done | Section 6 |
| Build | Done (live check pending) | branch `feature/rbac-phase2` (from `feature/rbac-phase1`) |

Phase order: 1 RBAC cleanup (done) → **2 Owner self-service** → 3 Plans & features → 4 Billing.

---

## 1. Goal

A Business Owner runs their own team without calling Super Admin:

- creates **custom roles** for their business (e.g. "Senior Sales", "Telecaller");
- sets what each role can do on a **simple permission mapping page**;
- adds people and gives them a Salesperson or custom role.

Super Admin stays in control of the platform: businesses, owners, built-in roles.

## 2. What already exists (Phase 1)

- Custom roles belong to one business (`roles.company_id`).
- Safety rules in `app/roles/service.py`:
  - no granting a permission you do not have;
  - no platform permissions (`businesses.*`) in a business role;
  - no data scope wider than your own;
  - business users see and edit only their own business's roles;
  - every change is audited.
- Missing: the owner does not have `roles.*`, so none of this is reachable for them yet.
- Team page: the owner can add **Salespeople only** (`team/service.py` `create_salesperson` hard-codes the role).

## 3. Design

### 3.1 Owner gets role rights (migration 0021)
- Grant Business Owner: `roles.read`, `roles.create`, `roles.update` (`roles.assign` not needed: the Team page changes roles under `team.manage`).
- Grant rule: a business user may grant what they hold **plus what the built-in Salesperson holds**, never platform permissions. `GET /roles/grantable` returns that list for the UI.
- Owner can only touch custom roles of their own business. Built-in roles stay read-only for them.

### 3.2 Permission mapping page
- Rows: modules (Leads, Projects, Pipeline, Templates, Reminders, Follow-ups, Dashboard, Reports, Team, AI assistant…).
- Columns: **View / Add / Edit / Delete** (a cell is hidden when the module has no such action).
- One role at a time (role picker at the top), plus its data scope (Own / All).
- Built-in roles: shown read-only (so the owner sees what Salesperson can do).
- Boxes the owner cannot grant (not in their own permissions) are disabled with a tooltip.
- Save = one call to `PATCH /roles/{id}/permissions`.

### 3.3 Add people with any business role
- Team page "Add person" gets a role picker: Salesperson + the business's custom roles.
- Backend: `create_salesperson` → `create_member(role_id)`; role must be Salesperson or a custom role of the same business.
- People with `leads.work` still appear in the lead/assignment lists, whatever the role name.

### 3.4 Menu
- Roles menu becomes visible to the owner (business audience, `roles.read`).

## 4. Build steps (one module per commit)

1. Migration 0021 + parity snapshot update (owner gains roles.*).
2. Backend: add-member with role; tests.
3. Frontend: Roles page for owner + permission mapping page.
4. Frontend: Team page role picker.
5. Checks (pytest, tsc, eslint, vitest) + live check + plan status.

## 5. Tests
- Owner creates/edits/deletes own roles; cannot see or edit another business's roles.
- Owner cannot grant `businesses.*`, cannot widen scope, cannot edit built-ins.
- Owner adds a person with a custom role; that person's menu follows the role.
- Parity: only the intended owner changes.

## 6. Decisions (all answered)
1. Mapping page detail: **View / Add / Edit / Delete** per module.
2. Built-in roles (Salesperson etc.): owner can **only view** them. For something different, the owner creates a custom role (can start as a copy of Salesperson).
3. Data scope options for the owner: **Own and All only**. Team scope waits until there is a page to put people in teams.
4. Team page: owner can **change an existing person's role** too (same role picker in Add and Edit, audited).
