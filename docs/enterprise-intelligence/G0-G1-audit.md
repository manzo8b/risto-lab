# Enterprise Intelligence — G0/G1 audit and design candidate

Date: 2026-12-09. Baseline: `main` commit `b3e5ee89a77b6e4df069808d09a9f6397774800a`. Read-only inspection of the baseline; no application migration, no deployment, no access to actual restaurant data. Candidate is a contract experiment, not Professional Suite 2.0.

## AS-IS: evidence pinned to baseline

| Domain | Source | Observed |
|---|---|---|
| Recipe | public/instructor/recipe-manager/index.html (daa8af7c9874c6c74cd04b1d822bee809713c76d) | recipe-archive/1, stable recipe IDs, nested recipes, manual JSON export |
| Supplier | public/instructor/supplier-manager/index.html (68bf70dee8b617a3bafde20825d8176c86b4d334) | supplier-links/1, EUR net excluding VAT, references recipeId/index/ingredientName/productId |
| Food Cost | public/instructor/food-cost-calculator/adapter.mjs (b3f40b5e1a3ac0e49e680e1c9df5c3ceb536a4dc) | validates legacy links, freshness, snapshots; preserve core.mjs |
| Persistence | public/instructor/food-cost-calculator/storage.mjs (94dd9f437e00612c146cd780a21f71c2c6773349) | IndexedDB ristolab-food-cost/runs, local runs only, not a shared business archive |
| Sales/margins | public/instructor/menu-engineering-dashboard/model.mjs (ebae483a1d0abc1f6a317b24d380000742393489) | explicit null vs zero, recomputation on imported cost run, category/period scope, manual sales; preserve |
| Allergens | public/instructor/menu-engineering/matrice-allergeni/index.html (ce4d96fc0d2de32c4ef926632169e514c1daa205) | separate session format and dictionary; do not infer real composition from names |
| Public menu | public/instructor/menu-design-studio/core.mjs (199305fd1b6dfd8675f9f95f7e823d019a0564f8) | allowlisted projection, validated status/reference/codes, readyForReview is not authorization |
| Scenario | public/instructor/restaurant-simulator/core.mjs (2d13d594e46a75d55716f4eee2ae720e167d1b70) | isolated scenario contract; no automatic changes to actual records |
| AI | src/lib/ai-context.ts; src/lib/ai-provider.ts | explicit context and copy to ChatGPT, not authenticated backend or autonomous execution |

Branch search for 2.0/archive/indexed/activity/workspace returned no matching names at inspection time; this is not proof that no other implementation or local work exists. Do not overwrite another branch based on this finding.

## Risks, priority and acceptance

P0: cross-business contamination if a future shared store reuses unscoped IDs. Require explicit business context and compound identity, empty new business, separate demo, no automatic fallback; prove with A/B equal IDs.
P0: stale allergen approvals after product/composition change. Keep evidence and OSA decision tied to exact version; invalidate dependent menu proposals; public projection remains blocked until human verification. Do not infer allergen absence.
P1: recipe line index/name is not stable identity. Introduce stable ingredient IDs through reviewed migration mapping; preserve originals and reject ambiguous/missing mappings. No name-based automatic remap or destructive write.
P1: cost and margin data may be stale despite valid calculation; retain original inputs, source status, validity and historical snapshot, mark dependent artifacts stale.
P1: disconnected import/export and local stores; inventory existing keys and formats, migrate with dry-run, checksum, backup and restoration test, use one transaction for current records and affected dependencies.
P2: AI remains read-only/proposal by default. No secret/client credentials, public/private data separation and explicit approval for external or critical actions.

## TO-BE decision (proposed, not deployed)
Prefer local-first shared repository adapter before a backend: businessId + entity type + stable ID, optimistic revision, source and validity, dependency snapshot; actual storage implementation must use compound IndexedDB keys and transactional validation. Current model is a pure, isolated contract reference; scope arguments alone do not authenticate users. Alternative: retain file-only exchange while migration and restore are unproven; collaboration across users/devices needs a separately approved authenticated backend. Preserve existing cost engine, menu engineering validation and public-menu allowlist. No changes to existing app or pipeline.

Legacy migration is read-only and requires reviewed stable line mapping, counts and unlinked warning. Never silently attach records to a demo or other business. A later write adapter requires export backup, verification of all legacy formats, date/price normalization, conflict review, explicit scope approval, transaction + rollback, tests with actual fixtures and private operator UAT. Prototype does not implement full legacy schema validation or persistence; approval binding and food safety controls are not demonstrated by this model.

## Gate status
G0: baseline code/document inspection complete for listed files; actual runtime, other workspaces and device state PENDING.
G1: proposed contract and isolated prototype available; full schema mapping, storage ADR and human review PENDING.
G2: 16 reference checks executed in JS isolate on exact function definitions before commit; Node/repository CI, actual migration/integration and nonregression PENDING.
G3: reference scope/conflict/stale tests only; full privacy, access, OSA review and security tests PENDING.
G4: browser/device and operator UAT PENDING. G5: NO-GO, no merge/deploy. No actual user data processed.

Next three priorities: (1) compare confirmed target branch and complete schema inventory; (2) implement transactional shared persistence adapter with non-destructive legacy import and recovery tests; (3) integrate modules one at a time, beginning recipes/suppliers, with full UAT and food-safety gates.
