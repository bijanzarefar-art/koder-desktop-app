# Architecture & Security

Koder Desktop implements decisions **D1–D7** from `koder-desktop-design.md`.

## Process Topology

- **Renderer Process (Sandboxed):** React 19 + Tailwind CSS v4 + Radix/shadcn primitives running with `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, strict CSP (`Content-Security-Policy`), and `setWindowOpenHandler` denial. Communicates only through `window.koderApi` exposed in `src/preload/index.ts` (compiled to CJS `out/preload/index.cjs`).
- **Main Process:**
  - `src/main/db/`: SQLite (`better-sqlite3` with `WAL` and `foreign_keys = ON`) storing `workspaces`, `sessions`, `messages`, `local_schedules`, `schedule_runs`, `local_connectors`, and `app_settings`.
  - `src/main/security/secret-store.ts`: Encrypts API/OAuth tokens via Electron `safeStorage` (`secrets.enc.json`, mode `0600`). Secrets are never written to SQLite or logs and are redacted via `redactSecrets()`.
  - `src/main/koder/session-manager.ts`: Spawns the bundled `koder` CLI (`extraResources/koder/bin/koder.mjs`) using `ELECTRON_RUN_AS_NODE=1` and env-injected `FOLDRUN_TOKEN` / `FOLDRUN_URL`, speaking NDJSON (`--input-format stream-json`, `--output-format stream-json`).
  - `src/main/koder/process-tree.ts`: Tracks child PIDs and terminates full process trees on turn cancel, schedule timeout, or app quit (`taskkill /PID ... /T /F` on Windows; `-pid` process-group `SIGTERM`/`SIGKILL` on macOS).
  - `src/main/koder/diff-engine.ts`: Captures pre-turn snapshots and generates normalized `LF` unified diffs for both Git and non-Git folders, enabling `Ask` mode **Approve & Apply** or **Reject & Revert**.
  - `src/main/cloud/openapi-client.ts`: Typed Foldrun `/v1/*` REST client with `Authorization: Bearer`, structured `error.foldrun` error parsing, and `401` re-auth signaling.
  - `src/main/scheduler/local-scheduler.ts` & `src/main/tray/system-tray.ts`: `croner`-powered local scheduler with single-flight locking, configurable timeouts, and `powerMonitor.on('resume')` wake recovery (`skip` default or `run_once` without burst execution).

## RTL & BiDi Rules

- All layout components use Tailwind v4 logical CSS utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `border-s`, `border-e`, `text-start`, `text-end`), enforced by `tests/unit/logical-css.test.ts`.
- Chat prose uses `dir="auto"`; inline technical tokens use `<bdi dir="ltr" className="bidi-isolate">`; code blocks, unified diffs, file paths, and cron inputs strictly lock `dir="ltr"`.
