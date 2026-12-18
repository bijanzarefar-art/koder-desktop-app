import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test, _electron as electron } from '@playwright/test';

test('Koder Desktop Electron E2E: Sandbox, Light/Night Mode, Chat/Code Switcher, RTL/LTR & Schedules', async () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-e2e-'));
  const userDataDir = path.join(tempRoot, 'userData');
  const workspaceDir = path.join(tempRoot, 'پروژه تست با فاصله');
  fs.mkdirSync(userDataDir, { recursive: true });
  fs.mkdirSync(workspaceDir, { recursive: true });
  fs.writeFileSync(path.join(workspaceDir, 'hello.ts'), 'export const ok = false;\n', 'utf8');

  const artifactsDir = path.resolve(process.cwd(), 'tests/e2e/artifacts');
  fs.mkdirSync(artifactsDir, { recursive: true });

  const mockKoderPath = path.resolve(process.cwd(), 'tests/fixtures/mock-koder.mjs');

  const electronApp = await electron.launch({
    args: [
      path.resolve(process.cwd(), 'out/main/index.js'),
      `--user-data-dir=${userDataDir}`,
    ],
    env: {
      ...process.env,
      KODER_E2E: '1',
      KODER_CLI_PATH: mockKoderPath,
    },
  });

  try {
    const page = await electronApp.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.getByTestId('app-sidebar')).toBeVisible();

    // 1. Verify strict Electron Renderer sandbox isolation & English Light default
    const initialCheck = await page.evaluate(() => ({
      hasRequire: typeof (window as unknown as Record<string, unknown>).require !== 'undefined',
      hasProcess: typeof (window as unknown as Record<string, unknown>).process !== 'undefined',
      hasKoderApi: typeof window.koderApi === 'object' && window.koderApi !== null,
      dir: document.documentElement.dir,
      lang: document.documentElement.lang,
      isDark: document.documentElement.classList.contains('dark'),
    }));
    expect(initialCheck.hasRequire).toBe(false);
    expect(initialCheck.hasProcess).toBe(false);
    expect(initialCheck.hasKoderApi).toBe(true);
    expect(initialCheck.dir).toBe('ltr');
    expect(initialCheck.lang).toBe('en');
    expect(initialCheck.isDark).toBe(false);

    // Verify LTR sidebar on LEFT side and capture Light screenshot
    const ltrSidebarBox = await page.getByTestId('app-sidebar').boundingBox();
    const ltrMainBox = await page.locator('main').boundingBox();
    expect(ltrSidebarBox!.x).toBeLessThan(ltrMainBox!.x);
    await page.screenshot({ path: path.join(artifactsDir, 'ltr-light.png') });

    // 2. Toggle Night Mode and capture Dark screenshot
    await page.getByTestId('open-settings-btn').click();
    await page.getByTestId('theme-dark-btn').click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(artifactsDir, 'ltr-dark.png') });

    // Switch back to Light Mode and test Persian RTL flip
    await page.getByTestId('theme-light-btn').click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);

    await page.getByTestId('locale-fa-btn').click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.waitForTimeout(150);
    const rtlSidebarBox = await page.getByTestId('app-sidebar').boundingBox();
    const rtlMainBox = await page.locator('main').boundingBox();
    expect(rtlSidebarBox!.x).toBeGreaterThan(rtlMainBox!.x);
    await page.screenshot({ path: path.join(artifactsDir, 'rtl-fa.png') });

    // Switch back to English default while keeping Persian typing capability
    await page.getByTestId('locale-en-btn').click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await page.getByTestId('settings-back-btn').click();

    // 3. Verify top Chat | Code switcher opens Code space & Diff Approval Drawer
    await electronApp.evaluate(async ({ dialog }, targetDir) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [targetDir] });
    }, workspaceDir);

    await page.getByTestId('mode-switch-code').click();
    await page.getByTestId('open-folder-btn').click();
    await expect(page.getByTestId('workspace-selector')).toBeVisible();

    await page.getByTestId('chat-composer').fill('TRIGGER_EDIT:hello.ts:export const ok = true;\\n');
    await page.getByTestId('send-message-btn').click();

    await expect(page.getByTestId('diff-approval-drawer')).toBeVisible({ timeout: 15000 });
    const diffDir = await page
      .locator('[data-testid="diff-approval-drawer"] div[dir="ltr"]')
      .first()
      .getAttribute('dir');
    expect(diffDir).toBe('ltr');

    await page.getByTestId('approve-diff-btn').click();
    await expect(page.getByTestId('diff-approval-drawer')).toBeHidden();
    expect(fs.readFileSync(path.join(workspaceDir, 'hello.ts'), 'utf8')).toBe(
      'export const ok = true;\n',
    );

    // 4. Verify bottom-anchored Account card + Local Schedules
    await expect(page.getByTestId('auth-status-btn')).toBeVisible();

    await page.getByTestId('nav-schedules').click();
    await page.getByTestId('new-schedule-btn').click();
    await expect(page.getByTestId('cron-expr-input')).toHaveAttribute('dir', 'ltr');

    await page.getByTestId('schedule-name-input').fill('E2E Morning Check');
    await page.getByTestId('cron-expr-input').fill('0 9 * * 1-5');
    await page.getByTestId('schedule-prompt-input').fill('Check repository');
    await page.getByTestId('save-schedule-btn').click();

    await expect(page.getByTestId('local-schedule-E2E Morning Check')).toBeVisible();
    await page.getByTestId('run-schedule-E2E Morning Check').click();
    await expect(page.getByTestId('schedule-run-completed').first()).toBeVisible({
      timeout: 15000,
    });
  } finally {
    await electronApp.close();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
