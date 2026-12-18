# AGENTS.md — Koder Desktop App

## Architecture & Source of Truth
- Read `koder-desktop-design.md` before planning or making architectural changes.
- Target platforms: **macOS** (`.dmg` / `.zip`, `arm64` & `x64`) and **Windows** (NSIS `.exe` / optional `.msi`).
- Stack: **Electron + React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui + Vite (`electron-vite`) + `better-sqlite3` + `croner`**.
- Engine integration:
  - Local chat/code sessions spawn the bundled `koder` CLI (`extraResources/koder`, outside `.asar`) via `ELECTRON_RUN_AS_NODE=1` using `--input-format stream-json` and `--output-format stream-json` (never fragile PTY scraping).
  - Cloud platform views (Workspaces, Flows, Cloud Schedules, Runs, Inbox/Approvals, Library) use a typed OpenAPI 3.1 client derived from `koder api spec`, falling back to `koder` CLI only for local-heavy operations (`import`, `check`, `snapshot`, `connect --mcp`).

## Non-Negotiable Rules
1. **Commercial License Hygiene:** Only add MIT, Apache-2.0, BSD, or ISC dependencies. Never introduce GPL/AGPL packages.
2. **Electron Security:** Keep `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, strict CSP, allowlisted typed IPC channels, and protocol validation (`https:`) before `shell.openExternal`.
3. **Secrets & Permissions:** Store auth tokens only via Electron `safeStorage` (OS Keychain / Windows Credential Manager), inject into child processes via env only, and never write secrets to SQLite or log files. Default workspace & local-schedule permission mode is `Ask` (explicit approval before write/command); `Auto-approve` (`--yes`) must be explicit opt-in.
4. **Native RTL & BiDi:** Use Tailwind logical properties (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`) across all layouts. Support `dir="rtl"` (Persian/Arabic) and `dir="ltr"` (English). Use `dir="auto"` for chat prose, keep code blocks/diffs/paths/terminal/cron strictly `dir="ltr"`, and isolate inline technical tokens with `<bdi>` / `unicode-bidi: isolate`.
5. **Cross-Platform Process Safety:** Handle spaces and non-ASCII/Persian paths in UTF-8 stdio, normalize `CRLF`/`LF` in diffs, and terminate full process trees on cancel/quit (`taskkill /T /F` on Windows; process-group kill on macOS) so no orphan `koder` or MCP processes survive.
6. **Local Scheduler Reliability:** Handle OS sleep/wake via `powerMonitor.on('resume')` with `skip` (default) or `run_once` policy (never burst-run missed jobs), enforce single-flight lock per schedule, and enforce configurable timeouts.
7. **No Reward-Hacking:** Never delete, skip, weaken, or narrow tests to make checks pass. Run an adversarial self-review pass before declaring a milestone complete.

## Standard Validation Commands
Once initialized, keep these scripts working in `package.json`:
- `pnpm typecheck`
- `pnpm lint`
- `pnpm test`
- `pnpm build`
- `pnpm test:e2e`
