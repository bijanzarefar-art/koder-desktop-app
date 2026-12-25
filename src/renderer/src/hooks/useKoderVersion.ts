import { useEffect, useState } from 'react';
import { useApi } from '../api/ApiContext';

/** "koder <version>" of the koder the app runs; just "koder" until it is known. */
export function useKoderVersion(): string {
  const api = useApi();
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    void api?.app?.getKoderVersion?.().then(setVersion).catch(() => undefined);
  }, [api]);
  return version ? `koder ${version}` : 'koder';
}
