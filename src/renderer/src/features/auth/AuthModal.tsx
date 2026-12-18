import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, KeyRound, LogOut, Sparkles } from 'lucide-react';
import type { AuthStatus, CliLoginInit, CloudWorkspaceOption } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { BdiToken } from '@renderer/components/ui/bidi';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Dialog, DialogContent, Tabs, TabsContent, TabsList, TabsTrigger } from '@renderer/components/ui/primitives';

interface AuthModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  authStatus: AuthStatus;
  onAuthChanged: (next: AuthStatus) => void;
}

export function AuthModal({ open, onOpenChange, authStatus, onAuthChanged }: AuthModalProps) {
  const { t } = useI18n();
  const [serverUrl, setServerUrl] = useState(authStatus.serverUrl || 'https://api.foldrun.io');
  const [apiKey, setApiKey] = useState('');
  const [deviceInit, setDeviceInit] = useState<CliLoginInit | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cloudProjects, setCloudProjects] = useState<CloudWorkspaceOption[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>('');
  const [projectStatus, setProjectStatus] = useState<string | null>(null);

  const loadCloudProjects = useCallback(async () => {
    if (!window.koderApi || !authStatus.connected) return;
    try {
      const [settings, list] = await Promise.all([
        window.koderApi.app.getSettings(),
        window.koderApi.auth.listCloudWorkspaces(),
      ]);
      setCloudProjects(list);
      setSelectedProject(settings.defaultCloudWorkspace ?? list[0]?.name ?? '');
    } catch {
      // ignore if offline
    }
  }, [authStatus.connected]);

  useEffect(() => {
    if (open && authStatus.connected) {
      void loadCloudProjects();
    }
  }, [open, authStatus.connected, loadCloudProjects]);

  useEffect(() => {
    if (!deviceInit || !open) return;
    const intervalMs = Math.max(1500, (deviceInit.interval || 2) * 1000);
    const timer = setInterval(() => {
      void window.koderApi?.auth
        .pollDeviceLogin({ serverUrl, id: deviceInit.id })
        .then((res) => {
          if (res.status === 'approved' && res.auth) {
            onAuthChanged(res.auth);
            setDeviceInit(null);
            onOpenChange(false);
          } else if (res.status === 'denied' || res.status === 'expired') {
            setErrorMsg(`Login ${res.status}`);
            setDeviceInit(null);
          }
        })
        .catch(() => undefined);
    }, intervalMs);

    return () => clearInterval(timer);
  }, [deviceInit, open, serverUrl, onAuthChanged, onOpenChange]);

  const handleSaveApiKey = async () => {
    if (!window.koderApi || !apiKey.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const next = await window.koderApi.auth.setApiKey({ serverUrl, token: apiKey.trim() });
      onAuthChanged(next);
      setApiKey('');
      if (next.connected) onOpenChange(false);
      else if (next.error) setErrorMsg(next.error);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to verify key');
    } finally {
      setBusy(false);
    }
  };

  const handleStartBrowserLogin = async () => {
    if (!window.koderApi) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const init = await window.koderApi.auth.startDeviceLogin(serverUrl);
      setDeviceInit(init);
      await window.koderApi.app.openExternal(init.verifyUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to start browser login');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (!window.koderApi) return;
    await window.koderApi.auth.signOut();
    onAuthChanged({ connected: false, serverUrl });
    onOpenChange(false);
  };

  const handleSelectDefaultProject = async (wsName: string) => {
    if (!window.koderApi) return;
    setSelectedProject(wsName);
    setProjectStatus(null);
    await window.koderApi.app.setDefaultCloudWorkspace(wsName || null);
  };

  const handleAddCoderToSelected = async () => {
    if (!window.koderApi || !selectedProject) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await window.koderApi.auth.addCoderAgent(selectedProject);
      setProjectStatus(`Added coder agent to ${selectedProject}`);
      await loadCloudProjects();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add coder agent');
    } finally {
      setBusy(false);
    }
  };

  const selectedProjectEntry = cloudProjects.find((p) => p.name === selectedProject);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t.auth.title}>
        <div className="space-y-4">
          {authStatus.connected && (
            <div className="space-y-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5 text-start">
                  <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                    {authStatus.account ?? 'Foldrun'}
                  </div>
                  {authStatus.email && <BdiToken>{authStatus.email}</BdiToken>}
                </div>
                <Button type="button" size="sm" variant="outline" onClick={handleSignOut}>
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t.common.signOut}</span>
                </Button>
              </div>

              {cloudProjects.length > 0 && (
                <div className="space-y-1.5 border-t border-emerald-500/20 pt-2.5">
                  <label className="block font-medium text-emerald-900 dark:text-emerald-200 text-start">
                    Default Foldrun Project (for Chat)
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      dir="ltr"
                      value={selectedProject}
                      onChange={(e) => void handleSelectDefaultProject(e.target.value)}
                      className="h-8 flex-1 rounded-lg border border-border bg-card px-2 text-xs text-foreground"
                    >
                      {cloudProjects.map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.name} {p.hasCoder ? '(coder ready)' : '(no coder agent)'}
                        </option>
                      ))}
                    </select>
                    {selectedProjectEntry && !selectedProjectEntry.hasCoder && (
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleAddCoderToSelected()}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Add coder agent</span>
                      </Button>
                    )}
                  </div>
                  {projectStatus && (
                    <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{projectStatus}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-start">{t.auth.serverUrl}</label>
            <Input
              dir="ltr"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              placeholder="https://api.foldrun.io"
            />
          </div>

          <Tabs defaultValue="apikey">
            <TabsList className="w-full justify-start">
              <TabsTrigger value="apikey">{t.auth.apiKeyTab}</TabsTrigger>
              <TabsTrigger value="browser">{t.auth.browserLoginTab}</TabsTrigger>
            </TabsList>

            <TabsContent value="apikey" className="mt-3 space-y-3">
              <div className="space-y-1.5">
                <label className="block text-xs text-muted-foreground text-start">
                  {t.auth.apiKeyLabel}
                </label>
                <Input
                  dir="ltr"
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="fr_..."
                />
              </div>
              <div className="flex justify-end">
                <Button type="button" disabled={busy || !apiKey.trim()} onClick={handleSaveApiKey}>
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>{t.common.save}</span>
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="browser" className="mt-3 space-y-3">
              {deviceInit ? (
                <div className="space-y-2 rounded-lg border border-border bg-muted/50 p-3 text-xs">
                  <div className="text-muted-foreground text-start">{t.auth.waitingApproval}</div>
                  <div className="flex items-center justify-between">
                    <span>{t.auth.deviceCodeLabel}:</span>
                    <BdiToken className="text-sm font-bold">{deviceInit.code}</BdiToken>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void window.koderApi?.app.openExternal(deviceInit.verifyUrl)}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>{t.auth.openVerifyUrl}</span>
                  </Button>
                </div>
              ) : (
                <Button type="button" disabled={busy} onClick={handleStartBrowserLogin}>
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{t.auth.startBrowserLogin}</span>
                </Button>
              )}
            </TabsContent>
          </Tabs>

          {errorMsg && (
            <div
              dir="ltr"
              className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-700 dark:text-red-300"
            >
              {errorMsg}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
