import type { KoderDesktopApi } from '@shared/ipc';

declare global {
  interface Window {
    koderApi?: KoderDesktopApi;
  }
}

export {};
