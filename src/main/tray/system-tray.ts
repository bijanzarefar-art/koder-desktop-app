import fs from 'node:fs';
import path from 'node:path';
import { Menu, nativeImage, Tray } from 'electron';
import type { KoderRepositories } from '../db/repositories';
import type { LocalScheduler } from '../scheduler/local-scheduler';

export class SystemTrayManager {
  private tray: Tray | null = null;

  constructor(
    private readonly repos: KoderRepositories,
    private readonly scheduler: LocalScheduler,
    private readonly onOpenWindow: () => void,
    private readonly onQuitApp: () => void,
  ) {}

  private resolveTrayIconPath(): string {
    const resPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
    if (resPath) {
      const packaged = path.join(resPath, 'tray-icon.png');
      if (fs.existsSync(packaged)) return packaged;
    }
    return path.resolve(process.cwd(), 'resources', 'tray-icon.png');
  }

  init(): void {
    const iconPath = this.resolveTrayIconPath();
    const img = fs.existsSync(iconPath)
      ? nativeImage.createFromPath(iconPath)
      : nativeImage.createEmpty();
    if (process.platform === 'darwin' && !img.isEmpty()) {
      img.setTemplateImage(true);
    }

    this.tray = new Tray(img);
    this.tray.setToolTip('Koder Desktop');
    this.tray.on('double-click', () => this.onOpenWindow());
    this.refreshMenu();
  }

  /** Tooltip (and macOS menu-bar title) show what is running or waiting. */
  setStatus(running: number, waiting: number): void {
    if (!this.tray) return;
    const text = waiting > 0 ? `${waiting}!` : running > 0 ? `${running}…` : '';
    this.tray.setToolTip(
      text ? `Koder Desktop — ${running} running, ${waiting} waiting` : 'Koder Desktop',
    );
    if (process.platform === 'darwin') this.tray.setTitle(text);
  }

  refreshMenu(): void {
    if (!this.tray) return;
    const enabledCount = this.repos.listLocalSchedules().filter((s) => s.enabled).length;
    const paused = this.scheduler.isPausedAll();
    const activeRuns = this.scheduler.hasActiveRuns();

    const menu = Menu.buildFromTemplate([
      {
        label: 'Open Koder Desktop',
        click: () => this.onOpenWindow(),
      },
      { type: 'separator' },
      {
        label: `Local Schedules: ${enabledCount} enabled${activeRuns ? ' (running)' : ''}`,
        enabled: false,
      },
      {
        label: paused ? 'Resume Local Schedules' : 'Pause Local Schedules',
        click: () => {
          this.scheduler.setPausedAll(!paused);
          this.refreshMenu();
        },
      },
      { type: 'separator' },
      {
        label: 'Quit Koder Desktop',
        click: () => this.onQuitApp(),
      },
    ]);
    this.tray.setContextMenu(menu);
  }

  shouldKeepAliveInTray(): boolean {
    return this.repos.listLocalSchedules().some((s) => s.enabled);
  }

  destroy(): void {
    this.tray?.destroy();
    this.tray = null;
  }
}
