# Instructions for the OpenQodex reviewer

Write here what a reviewer of this repo must know. The agent reads this file at the start of every review and follows it for what to flag and what not to flag. Commit it so the whole team shares it.

## What this repo is

Koder Desktop App: an Electron + React 19 + TypeScript + Tailwind CSS v4 desktop client for the koder (foldrun) CLI. `src/main` is the Electron main process (SQLite, IPC, koder process manager, diff engine, scheduler, secret store); `src/renderer` is the React UI; `vendor/koder` pins the foldrun package and `scripts/patch-koder.mjs` patches it at bundle time.

## Conventions the code follows

- Typed IPC channels in `src/shared/ipc.ts`, exposed through the preload bridge; renderer never touches Node.
- Secrets stay in the OS keychain via `src/main/security/secret-store.ts`; cloud vaults return names only.
- Tailwind logical properties for RTL; code, diffs, paths and logs stay LTR.
- Code that carries a known limit says so in a `shortcut: <limit>, <when to upgrade>` comment.

## Never flag

- A finding without a concrete failure case. Name the input, state or call path that gives the wrong result, after reading the cited lines and their callers. If you cannot state it, drop the finding.
- A finding that another layer already guards. Check the IPC handler, the main-process service, the preload bridge and the tests before reporting a missing check.
- The nested zod copy in `vendor/koder/package-lock.json` under `@anthropic-ai/sandbox-runtime`, and other advisories that come from the pinned foldrun release, unless the change itself adds or upgrades that dependency line. These are upstream issues of the vendored CLI, not of this repo's code.
- The FSL-1.1-ALv2 license of the bundled foldrun package in `vendor/koder`: bundling the upstream engine is a deliberate product decision, not a new dependency.
- Style, naming, formatting, test coverage or "consider" suggestions, and an extra React render from an effect when the result is correct.
- A `shortcut:` comment whose stated limit the current load does not reach.
- A claim that the `foldrun-server-tools` response header adds server tools to the model request. In the bundled engine that header only feeds the `server_tools` system event (`updateGatewayTools` refreshes `s.gatewayRuns` for the next turn), and each turn's `serverTools` come from `serverToolsFor` in `src/commands.mjs`, where the patched `toolSearchToolsFor` already returns at most one tool_search. Read `engine-loop.js` (`modelTurn`, the `run` loop) before claiming a later request renames the tools.

## Always check

- Every scanner candidate: confirm the reported line and that the vulnerable path is reachable from this app before keeping it.
- Findings about `vendor/koder`: check whether the cause is our patch (`scripts/patch-koder.mjs`) or the upstream foldrun code. Only our patch is a finding for this repo.
- Tests and mocks against the real types and the API spec: a mock value that the parser or the server never produces is at most a minor test finding, and only when the mismatch hides a real production path.
