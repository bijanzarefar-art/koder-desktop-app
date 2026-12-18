import { createContext, useContext } from 'react';
import type { KoderDesktopApi } from '@shared/ipc';

/**
 * The renderer's one door to the main process. Components ask for the API with `useApi()` instead
 * of reaching for a global, so a screen can be shown (and tested) with any implementation of the
 * same typed interface. The preload script provides the real one.
 */
const ApiContext = createContext<KoderDesktopApi | undefined>(undefined);

export function ApiProvider({ api, children }: { api: KoderDesktopApi | undefined; children: React.ReactNode }) {
  return <ApiContext.Provider value={api}>{children}</ApiContext.Provider>;
}

/** The API of the running app; undefined in a plain browser tab, where there is no main process. */
export function useApi(): KoderDesktopApi | undefined {
  // Outside a provider (a unit test of one component) the preload's object is used, when there is one.
  return useContext(ApiContext) ?? window.koderApi;
}

/** For code that is not a component, such as a module-level helper that gets the API passed in. */
export type Api = KoderDesktopApi;
