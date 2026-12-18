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

## Layers and the dependency rule

Source files depend inward only. `tests/unit/architecture.test.ts` reads every import in `src/` and fails when a file reaches a layer it may not use, so these rules are checked, not just described.

**Main process** (a layer may import only the layers listed after it):

| Layer | May use | Holds |
|---|---|---|
| `main/ports` | nothing | Interfaces the inner code needs: `SettingsStore`, `WorkspaceLookup`, `SessionStore`, `ScheduleStore` |
| `main/db`, `main/files`, `main/security`, `main/status`, `main/updater` | `ports` | SQLite repositories (they implement the ports), file readers and writers, secret store |
| `main/cloud` | leaf layers | Typed platform client |
| `main/koder` | `files`, `ports`, `security` | koder CLI sessions, permission gate, diff engine |
| `main/scheduler`, `main/tray`, `main/terminal` | `koder`, `ports`, `security` (tray: `scheduler`) | Local schedules, tray, the interactive terminal |
| `main/ipc` | all of the above | Thin handlers: validate with zod, call a service, return |
| `main/index.ts` | everything | Composition root: creates the objects and wires them together |

**Shared and renderer.** `src/shared` and `src/renderer` never import Node, Electron or `main`. The renderer reaches the main process only through `useApi()` (`api/ApiContext.tsx`), which `main.tsx` fills from `window.koderApi`, and keeps `localStorage` behind `lib/preferences.ts`. Screens therefore take their API from context and can be tested with a fake.

**Pure modules** import no Node, Electron or database, and are listed in the test: `stream-parser`, `permission-gate`, `deploy-ops`, `diff-compute`, `files/agent-format`, `files/eval-format`, `files/coder-format`, `files/skill-paths`, `shared/resources`, `lib/comforts`, `lib/session-selection`, `lib/panel-size`, `chat/live-stream`, `chat/slash-commands`. Put a rule here when it can be tested without a disk or a window.

**Debt ratchet.** The test holds a ceiling for known violations (now `repositoryUsers: 0`, `ipcDiskUsers: 0`). A ceiling may only go down: when a refactor lowers a count, lower the number in the same change.

**Where logic lives in the renderer.** `App.tsx` composes the page and navigation. State and actions live in hooks (`hooks/useWorkspaces`, `hooks/useSessions`); pure rules live in `lib/` and the feature folders.

## Terminal (Code mode)

The terminal panel runs koder's own interactive session through a pseudo-terminal (`node-pty`, drawn by `xterm.js`), so slash commands such as `/model` work. It only ever starts koder, never a general shell, and it opens in the folder the open conversation works in.

- **Send to terminal.** A code block in an assistant message can be pasted at the terminal's prompt. The text is cleaned of terminal control characters (`lib/terminal-input.ts`) and never followed by Enter: the person presses it.
- **Windows.** ConPTY is used through node-pty's `win32-x64` prebuilds, kept outside `app.asar`. A `koder` found on PATH is a `.cmd` file there, so it is started through `%ComSpec% /d /c` (`launchCommand`). The Windows start-up has unit tests but has not been run on a Windows machine; check it on the first Windows build (open the panel, run `/status`, quit and confirm no `node`/`koder` process is left).
