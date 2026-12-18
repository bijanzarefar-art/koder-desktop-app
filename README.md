# Koder Desktop

Native desktop application for **macOS** (`.dmg` / `.zip`, `arm64` & `x64`) and **Windows** (NSIS `.exe` & `.msi`) built on **Electron + React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui** over the bundled `koder` (`foldrun 61.1.1`) engine.

## Features

- **Chat & Code Modes:** Streaming turns via `koder` `--input-format stream-json` / `--output-format stream-json`, offline searchable SQLite history, file attachments, `@skill` invocation, `koder assistant` toggle, and crash recovery (`--continue`).
- **Ask-by-Default Diff & Approval Drawer:** Unified diffs (Git and non-Git folder snapshots with `CRLF`/`LF` normalization) reviewed in a slide-over drawer with **Approve & Apply** / **Reject & Revert** before committing to changes. Opt-in `Auto-approve` (`--yes`) requires explicit confirmation.
- **Native RTL & BiDi:** First-class Persian (`dir="rtl"`) and English (`dir="ltr"`) support using Tailwind v4 logical properties (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`), `dir="auto"` prose, `<bdi dir="ltr">` isolated inline tokens, and strictly `dir="ltr"` code blocks, diffs, paths, and cron inputs.
- **Connectors / MCP & Skills:** Local MCP connector management (`stdio`, `SSE`, `Streamable HTTP`), OAuth via `koder connect --mcp`, local `SKILL.md` editor, cloud gallery, and `koder import --dry-run` security inspection.
- **Flows (Stepper) & Inbox:** Sequential Stepper flow editor/runner, run history, and unified Inbox approvals/questions via Foldrun OpenAPI 3.1 (`/v1/*`).
- **Hybrid Local + Cloud Scheduling:** Background System Tray scheduler (`croner` + SQLite + `powerMonitor` sleep/wake `skip` / `run_once` policies + single-flight locks + timeouts) alongside Foldrun Cloud schedules.

## Development Setup

```bash
pnpm install
pnpm rebuild:native
```

### Validation & Packaging Commands

| Command | Purpose |
| :--- | :--- |
| `pnpm dev` | Start Electron + Vite in development mode |
| `pnpm check:licenses` | Verify all dependencies are MIT/Apache-2.0/BSD/ISC (no GPL/AGPL) |
| `pnpm typecheck` | Type-check shared, main/preload, and renderer TypeScript projects |
| `pnpm lint` | Run ESLint with `--max-warnings 0` |
| `pnpm test` | Run Vitest unit & integration suite inside Electron Node ABI |
| `pnpm build` | Build main, CJS preload, and renderer bundles into `out/` |
| `pnpm test:e2e` | Run Playwright Electron E2E and RTL/LTR layout verification |
| `pnpm dist:mac:dir` | Stage `resources/koder` and build unpacked macOS `.app` bundle |

## Documentation

- [Architecture & Security](docs/architecture.md)
- [Packaging, Signing & Release](docs/packaging-and-release.md)
