import { useCallback, useEffect, useState } from 'react';
import { Cloud, KeyRound, Plug, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { CloudConnectionSummary, LocalConnectorRecord, McpTransport } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Badge } from '@renderer/components/ui/badge';
import { BdiToken } from '@renderer/components/ui/bidi';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@renderer/components/ui/card';
import { Input } from '@renderer/components/ui/input';
import { Dialog, DialogContent, Switch } from '@renderer/components/ui/primitives';

interface ConnectorsViewProps {
  cloudWorkspaceName: string | null;
  connected: boolean;
}

export function ConnectorsView({ cloudWorkspaceName, connected }: ConnectorsViewProps) {
  const { t } = useI18n();
  const [localConnectors, setLocalConnectors] = useState<LocalConnectorRecord[]>([]);
  const [cloudSummary, setCloudSummary] = useState<CloudConnectionSummary | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState('');
  const [transport, setTransport] = useState<McpTransport>('stdio');
  const [target, setTarget] = useState('');
  const [argsText, setArgsText] = useState('');
  const [envKeysText, setEnvKeysText] = useState('');
  const [oauthMessage, setOauthMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!window.koderApi) return;
    const local = await window.koderApi.connectors.listLocal();
    setLocalConnectors(local);
    if (connected && cloudWorkspaceName) {
      try {
        const cloud = await window.koderApi.connectors.listCloud(cloudWorkspaceName);
        setCloudSummary(cloud);
      } catch {
        setCloudSummary(null);
      }
    }
  }, [connected, cloudWorkspaceName]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSave = async () => {
    if (!window.koderApi || !name.trim() || !target.trim()) return;
    await window.koderApi.connectors.saveLocal({
      id: '',
      name: name.trim(),
      transport,
      target: target.trim(),
      args: argsText.split(/\s+/).filter(Boolean),
      envKeys: envKeysText
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean),
      enabled: true,
    });
    setName('');
    setTarget('');
    setArgsText('');
    setEnvKeysText('');
    setDialogOpen(false);
    await loadData();
  };

  const handleToggle = async (item: LocalConnectorRecord, enabled: boolean) => {
    if (!window.koderApi) return;
    await window.koderApi.connectors.saveLocal({ ...item, enabled });
    await loadData();
  };

  const handleDelete = async (id: string) => {
    if (!window.koderApi) return;
    await window.koderApi.connectors.deleteLocal(id);
    await loadData();
  };

  const handleOauthConnect = async (serverName?: string) => {
    if (!window.koderApi || !cloudWorkspaceName) return;
    const res = await window.koderApi.connectors.connectOauthMcp({
      workspaceName: cloudWorkspaceName,
      serverName,
    });
    setOauthMessage(res.output);
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-start">{t.connectors.title}</h2>
            <p className="text-xs text-muted-foreground text-start">
              {t.moduleDescriptions.connectors}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => void loadData()}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t.common.refresh}</span>
            </Button>
            {cloudWorkspaceName && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void handleOauthConnect()}
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{t.connectors.oauthConnect}</span>
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              data-testid="add-connector-btn"
              onClick={() => setDialogOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t.connectors.addConnector}</span>
            </Button>
          </div>
        </div>

        {oauthMessage && (
          <div className="rounded-lg border border-border bg-muted/60 p-3 text-xs">
            <BdiToken>{oauthMessage}</BdiToken>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plug className="h-4 w-4 text-primary" />
              <span>{t.connectors.localMcpTitle}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {localConnectors.length === 0 ? (
              <p className="text-sm text-muted-foreground text-start">{t.connectors.noConnectors}</p>
            ) : (
              localConnectors.map((c) => (
                <div
                  key={c.id}
                  data-testid={`connector-${c.name}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">{c.name}</span>
                      <Badge variant="outline">{c.transport}</Badge>
                    </div>
                    <BdiToken className="text-xs">{`${c.target} ${c.args.join(' ')}`.trim()}</BdiToken>
                    {c.envKeys.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {c.envKeys.map((k) => (
                          <Badge key={k} variant="secondary">
                            <BdiToken className="bg-transparent p-0">{k}</BdiToken>
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch checked={c.enabled} onCheckedChange={(v) => void handleToggle(c, v)} />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={t.common.delete}
                      onClick={() => void handleDelete(c.id)}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-primary" />
              <span>{t.connectors.cloudConnectionsTitle}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {!cloudSummary ? (
              <p className="text-xs text-muted-foreground text-start">
                {connected ? t.common.loading : t.common.offline}
              </p>
            ) : (
              <>
                {cloudSummary.mcpServers.map((m) => (
                  <div
                    key={m.name}
                    className="flex items-center justify-between rounded-lg border border-border p-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{m.name}</span>
                        <Badge variant="outline">{m.transport}</Badge>
                        <Badge variant={m.authenticated ? 'success' : 'warning'}>
                          {m.authenticated ? 'OAuth OK' : 'Auth needed'}
                        </Badge>
                      </div>
                      <BdiToken>{m.target}</BdiToken>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleOauthConnect(m.name)}
                    >
                      OAuth
                    </Button>
                  </div>
                ))}
                {cloudSummary.apis.map((api) => (
                  <div
                    key={api.name}
                    className="flex items-center justify-between rounded-lg border border-border p-3 text-xs"
                  >
                    <div className="space-y-1">
                      <span className="font-semibold">{api.name}</span>
                      <Badge variant="secondary" className="ms-2">
                        {api.kind}
                      </Badge>
                      <div>
                        <BdiToken>{api.target}</BdiToken>
                      </div>
                    </div>
                  </div>
                ))}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent title={t.connectors.addConnector}>
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-start">Name</label>
              <Input
                dir="ltr"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="filesystem-mcp"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-start">{t.connectors.transport}</label>
              <select
                dir="ltr"
                value={transport}
                onChange={(e) => setTransport(e.target.value as McpTransport)}
                className="h-9 w-full rounded-lg border border-border bg-card px-3 text-sm"
              >
                <option value="stdio">stdio</option>
                <option value="sse">SSE</option>
                <option value="streamable_http">Streamable HTTP</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-start">{t.connectors.target}</label>
              <Input
                dir="ltr"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder={transport === 'stdio' ? 'npx' : 'https://mcp.example.com/sse'}
              />
            </div>
            {transport === 'stdio' && (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-start">{t.connectors.argsLabel}</label>
                <Input
                  dir="ltr"
                  value={argsText}
                  onChange={(e) => setArgsText(e.target.value)}
                  placeholder="-y @modelcontextprotocol/server-github"
                />
              </div>
            )}
            <div className="space-y-1">
              <label className="block text-xs font-medium text-start">{t.connectors.envKeysLabel}</label>
              <Input
                dir="ltr"
                value={envKeysText}
                onChange={(e) => setEnvKeysText(e.target.value)}
                placeholder="GITHUB_TOKEN, API_KEY"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                {t.common.cancel}
              </Button>
              <Button type="button" data-testid="save-connector-btn" onClick={() => void handleSave()}>
                {t.common.save}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
