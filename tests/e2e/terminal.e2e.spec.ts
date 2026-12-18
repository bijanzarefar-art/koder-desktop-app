import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test, _electron as electron } from '@playwright/test';

test('Code mode terminal: opens in the project folder through a real pseudo-terminal and resizes by dragging', async () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-e2e-term-'));
  const userDataDir = path.join(tempRoot, 'userData');
  const workspaceDir = path.join(tempRoot, 'پروژه ترمینال با فاصله');
  fs.mkdirSync(userDataDir, { recursive: true });
  fs.mkdirSync(workspaceDir, { recursive: true });
  fs.mkdirSync(path.join(workspaceDir, 'src', 'nested dir'), { recursive: true });
  fs.writeFileSync(path.join(workspaceDir, 'src', 'nested dir', 'note.txt'), 'hello from the explorer');

  const electronApp = await electron.launch({
    args: [path.resolve(process.cwd(), 'out/main/index.js'), `--user-data-dir=${userDataDir}`],
    env: {
      ...process.env,
      KODER_E2E: '1',
      KODER_CLI_PATH: path.resolve(process.cwd(), 'tests/fixtures/mock-koder.mjs'),
    },
  });

  try {
    const page = await electronApp.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.getByTestId('app-sidebar')).toBeVisible();

    await electronApp.evaluate(async ({ dialog }, targetDir) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [targetDir] });
    }, workspaceDir);
    await page.getByTestId('mode-switch-code').click();
    await page.getByTestId('open-folder-btn').click();
    await expect(page.getByTestId('workspace-selector')).toBeVisible();

    // closed by default; the toggle opens it beside the chat
    await expect(page.getByTestId('terminal-panel')).toHaveCount(0);
    await page.getByTestId('terminal-toggle-btn').click();
    const panel = page.getByTestId('terminal-panel');
    await expect(panel).toBeVisible();

    // it works in the project's folder (a path with spaces and Persian letters), shown left-to-right
    const cwd = page.getByTestId('terminal-cwd');
    await expect(cwd).toHaveText(workspaceDir, { timeout: 15000 });
    await expect(cwd).toHaveAttribute('dir', 'ltr');

    // real pty output reaches the screen: the stand-in koder prints its start line, and no chat-stream flags were passed
    await expect(page.locator('.xterm-rows')).toContainText('demo-ws', { timeout: 15000 });
    const folderSeen = await page.locator('.xterm-rows').innerText();
    expect(folderSeen).not.toContain('stream-json');

    // the panel sits at the end side and the chat stays visible
    const chatBox = await page.getByTestId('chat-composer').boundingBox();
    const panelBox = await panel.boundingBox();
    expect(chatBox).not.toBeNull();
    expect(panelBox!.x).toBeGreaterThan(chatBox!.x);

    // dragging the start edge toward the chat widens the panel; the width is remembered
    const handle = page.getByTestId('terminal-resize-handle');
    const before = (await panel.boundingBox())!.width;
    const hb = (await handle.boundingBox())!;
    const y = hb.y + hb.height / 2;
    await page.mouse.move(hb.x + hb.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(hb.x + hb.width / 2 - 120, y, { steps: 6 });
    await page.mouse.up();
    const after = (await panel.boundingBox())!.width;
    expect(after).toBeGreaterThan(before + 80);
    const stored = await page.evaluate(() => window.localStorage.getItem('koder.terminalWidth'));
    expect(Number(stored)).toBeGreaterThan(before + 80);

    // "Send to terminal" on a code block of the chat reply puts it at the prompt, and does not press Enter
    await page.getByTestId('chat-composer').fill('Run:\n```bash\necho hello-from-chat\n```');
    await page.getByTestId('send-message-btn').click();
    const sendBtn = page.getByTestId('send-to-terminal-btn').first();
    await expect(sendBtn).toBeVisible({ timeout: 15000 });
    await sendBtn.click();
    await expect(page.locator('.xterm-rows')).toContainText('echo hello-from-chat', { timeout: 10000 });
    await page.waitForTimeout(500);
    // Enter was not pressed: the stand-in koder would have failed to read the line as a message and said so
    expect(await page.locator('.xterm-rows').innerText()).not.toMatch(/SyntaxError|Unexpected token/);

    // the file explorer shows the same folder, opens a nested folder and previews a file (read-only)
    await page.getByTestId('explorer-toggle-btn').click();
    await expect(page.getByTestId('explorer-panel')).toBeVisible();
    await page.getByTestId('explorer-dir-src').click();
    await page.getByTestId('explorer-dir-src/nested dir').click();
    await page.getByTestId('explorer-file-src/nested dir/note.txt').click();
    await expect(page.getByTestId('explorer-preview-text')).toHaveText('hello from the explorer');
    await expect(page.getByTestId('terminal-panel')).toBeVisible(); // both side by side
    // it can leave the project folder: up one level shows the parent, and the way back returns
    await page.getByTestId('explorer-up-btn').click();
    await expect(page.getByTestId('explorer-root')).toHaveText(path.dirname(workspaceDir));
    await expect(page.getByTestId(`explorer-dir-${path.basename(workspaceDir)}`)).toBeVisible();
    await page.getByTestId('explorer-home-btn').click();
    await expect(page.getByTestId('explorer-root')).toHaveText(workspaceDir);
    await page.getByTestId('explorer-toggle-btn').click();
    await expect(page.getByTestId('explorer-panel')).toHaveCount(0);

    // closing the panel hides it but keeps the session; opening again shows the same screen
    await page.getByTestId('terminal-toggle-btn').click();
    await expect(panel).toBeHidden();
    await page.getByTestId('terminal-toggle-btn').click();
    await expect(panel).toBeVisible();
    await expect(page.locator('.xterm-rows')).toContainText('demo-ws');
  } finally {
    await electronApp.close();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
