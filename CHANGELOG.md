# Changelog

All notable changes to this project are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/). Before 1.0 a minor version may
change the workspace format.

## [Unreleased]

### Added
- MIT `LICENSE`.
- Secret scanning of the full git history in CI (gitleaks), with an optional
  pre-commit hook; CodeQL analysis; Dependabot for npm and GitHub Actions.
- `CONTRIBUTING.md`, issue and pull-request templates, `.editorconfig`.
- README screenshots from a local run, a script table and a "what works / what
  is sample data" status section.

### Changed
- CI runs typecheck, lint, test and build as separately named steps.

### Fixed
- The Copilot header's thread picker no longer covers the scope label.

## [0.1.0] — 2026-11-17

First versioned state of the code on `main` (commit `6a13af7`). Not tagged yet.

### Added
- The OS shell: rail, overview strip, command palette and a docked Executive
  Assistant ("Copilot") on every page.
- Companies and a personal space, each rendered from one capability registry
  (`lib/capabilities/registry.ts`): 13 company capabilities, 4 personal.
- Deterministic generation of a company headquarters and a sample workspace
  (two demo companies and a demo personal life), labelled as generated.
- Executive Assistant with a local, no-API-key reasoning path over workspace
  records (`lib/ai/compose.ts`) and optional Anthropic, OpenAI-compatible and
  Ollama providers that phrase the same grounded analysis.
- Specialist routing, delegation plans with evidence, custom agents, meeting
  rooms, Mission Control and Timeline.
- Tool registry with risk tiers and an approval gate: `destructive` and
  `external` calls stop until a human decision is recorded; standing grants
  for MCP tools only.
- MCP client and bridge for connected servers, and a read-only MCP server.
- Encrypted secret vault (AES-256-GCM) kept out of agent context and logs.
- Telegram approvals (fail-closed webhook, chat-bound HMAC).
- Safe Upgrade Pipeline that can reach `awaiting-approval` and no further.
- Brain: three memory scopes and a 3D graph of the workspace.
- Persistence as JSON files per scope, or a single SQLite file
  (`OMNIOS_STORE=sqlite`) with automatic import.
- Optional access key with HMAC session cookies (`proxy.ts`), PWA manifest,
  and a Mac runbook (`ops/`) for tunnel, heartbeat, backup and restore.
- Vitest suite over the logic layer and a CI workflow running
  `npm run verify`.

[Unreleased]: https://github.com/kaiclean/OmniOS/compare/6a13af7...HEAD
[0.1.0]: https://github.com/kaiclean/OmniOS/tree/6a13af745a8c904dcd0251de613d34a953b5f4ed
