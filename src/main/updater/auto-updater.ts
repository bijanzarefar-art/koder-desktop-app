import updaterPkg from 'electron-updater';
import type { UpdaterStatus } from '../../shared/types';

const { autoUpdater } = updaterPkg;

export class AppAutoUpdater {
  private status: UpdaterStatus = { state: 'idle' };

  constructor(
    private readonly hasActiveRuns: () => boolean,
    private readonly onStatusChanged: (status: UpdaterStatus) => void,
  ) {}

  getStatus(): UpdaterStatus {
    return this.status;
  }

  private setStatus(next: UpdaterStatus): void {
    this.status = next;
    this.onStatusChanged(next);
  }

  init(): void {
    if (process.env['KODER_E2E'] === '1' || process.env['ELECTRON_RENDERER_URL']) {
      return;
    }
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = false;

    autoUpdater.on('checking-for-update', () => {
      this.setStatus({ state: 'checking' });
    });
    autoUpdater.on('update-available', (info) => {
      this.setStatus({ state: 'available', version: info.version });
    });
    autoUpdater.on('download-progress', () => {
      this.setStatus({ state: 'downloading', version: this.status.version });
    });
    autoUpdater.on('update-downloaded', (info) => {
      this.setStatus({ state: 'ready', version: info.version });
    });
    autoUpdater.on('error', (err) => {
      this.setStatus({ state: 'error', message: err.message });
    });

    void autoUpdater.checkForUpdates().catch(() => undefined);
  }

  async installIfIdle(): Promise<{ installed: boolean; reason?: string }> {
    if (this.status.state !== 'ready' && this.status.state !== 'deferred') {
      return { installed: false, reason: 'No downloaded update ready' };
    }
    if (this.hasActiveRuns()) {
      this.setStatus({
        state: 'deferred',
        version: this.status.version,
        message: 'Deferred while active chat, code, or scheduled runs are executing',
      });
      return { installed: false, reason: 'Active runs in progress' };
    }
    autoUpdater.quitAndInstall();
    return { installed: true };
  }
}
