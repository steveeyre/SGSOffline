# Copilot instructions

Repository guidance lives in [AGENTS.md](../AGENTS.md) and the agent playbook [docs/design/arch-ai-operations.md](../docs/design/arch-ai-operations.md). Read both before making changes.

- Locate a general, skill, or keyword with `npm run where -- <name-or-id>`.
- Fast validation starts with `npm run typecheck` and targeted checks via `npm run check -- <substring>` or `cd client && node scripts/run-engine-checks.mjs <check-file>`. Use `npm run check:plan` (print-only) to plan affected checks from changed files.
- `client/src/engine/generals.ts` is the authoritative skill-text source; text changes require `client/checks/data/skill-spec.tsv`, assertion updates, and `_skill-text-lock-check.ts --accept=<id>`, then `npm run handbook:gen -- --all`.
- Do not auto-commit, revert unrelated work, or hand-edit generated files (`general-tags.ts`, handbook generated sections, trigger anchor table).
- Every commit bumps the SemVer version and updates `CHANGELOG.md`: run `npm run version:bump -- patch|minor|major`, fill in the new changelog entry, and keep `npm run version:check` green; see `docs/design/arch-versioning.md`.
