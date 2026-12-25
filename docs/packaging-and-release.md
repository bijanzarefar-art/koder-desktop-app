# Packaging, Signing & Release

## Bundling `koder` (`foldrun`)

- `pnpm bundle:koder` installs the `foldrun` release locked in `vendor/koder/package-lock.json`, stages it into `resources/koder` and patches it. Every build gets that same, checksummed release. `FOLDRUN_SOURCE_DIR=<folder> node scripts/bundle-koder.mjs` stages another one.
- To move to a newer release: `npm install foldrun@latest --prefix vendor/koder --ignore-scripts`, then `pnpm bundle:koder && pnpm test`, and commit both files in `vendor/koder`. A release that moved the patched code fails the bundle; update `scripts/patch-koder.mjs` then.
- `scripts/generate-tray-icon.mjs` generates the monochrome System Tray template icon `resources/tray-icon.png`.
- `electron-builder.yml` maps `resources/koder` and `resources/tray-icon.png` into `extraResources` outside `app.asar` so the Electron main process executes `extraResources/koder/bin/koder.mjs` directly with `ELECTRON_RUN_AS_NODE=1`.

## Auto-Updater Safety

- `src/main/updater/auto-updater.ts` downloads releases in the background via `electron-updater` with `autoInstallOnAppQuit = false`.
- `installIfIdle()` blocks `quitAndInstall()` and enters the `deferred` state whenever any interactive session or local scheduled job is active.

## CI/CD & Signing Credentials

- `.github/workflows/ci.yml` runs license verification, typecheck, lint, unit/integration tests, build, and Playwright E2E across CI runners.
- `.github/workflows/release.yml` packages signed installers on `v*` tags:
  - **macOS (`dmg` + `zip`, `arm64` & `x64`):** Hardened runtime enabled (`build/entitlements.mac.plist`). Requires `MAC_CSC_LINK`, `MAC_CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, and `APPLE_TEAM_ID` repository secrets for Developer ID signing and notarization.
  - **Windows (`nsis` per-user + `msi`, `x64`):** Requires `WIN_CSC_LINK` and `WIN_CSC_KEY_PASSWORD` for Authenticode signing.
