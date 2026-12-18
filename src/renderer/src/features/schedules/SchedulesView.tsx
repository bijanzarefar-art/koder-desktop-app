import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Cloud, FileText, Laptop, Play, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type {
  CloudScheduleItem,
  LocalScheduleRecord,
  MissedSchedulePolicy,
  PermissionPolicy,
  ScheduleRunRecord,
  WorkspaceRecord,
} from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Badge } from '@renderer/components/ui/badge';
import { BdiToken, LtrBlock } from '@renderer/components/ui/bidi';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@renderer/components/ui/card';
import { Input, Textarea } from '@renderer/components/ui/input';
import {
  Dialog,
  DialogContent,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@renderer/components/ui/primitives';

interface SchedulesViewProps {
  workspaces: WorkspaceRecord[];
  connected: boolean;
}

export function SchedulesView({ workspaces, connected }: SchedulesViewProps) {
  const { t } = useI18n();
  const [localSchedules, setLocalSchedules] = useState<LocalScheduleRecord[]>([]);
  const [cloudSchedules, setCloudSchedules] = useState<CloudScheduleItem[]>([]);
  const [runs, setRuns] = useState<ScheduleRunRecord[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [logModalContent, setLogModalContent] = useState<string | null>(null);

  // Create form state
  const [name, setName] = useState('');
  const [workspaceId, setWorkspaceId] = useState(workspaces[0]?.id ?? '');
  const [prompt, setPrompt] = useState('');
  const [cronMode, setCronMode] = useState<'simple' | 'raw'>('raw');
  const [simplePreset, setSimplePreset] = useState<'hourly' | 'daily' | 'weekly'>('daily');
  const [cronExpr, setCronExpr] = useState('0 9 * * 1-5');
  const [permissionPolicy, setPermissionPolicy] = useState<PermissionPolicy>('ask');
  const [missedPolicy, setMissedPolicy] = useState<MissedSchedulePolicy>('skip');
  const [timeoutSec, setTimeoutSec] = useState(300);
  const [cronPreview, setCronPreview] = useState<{
    valid: boolean;
    upcoming: string[];
    error?: string;
  }>({ valid: true, upcoming: [] });

  useEffect(() => {
    if (!workspaceId && workspaces.length > 0) {
      setWorkspaceId(workspaces[0].id);
    }
  }, [workspaceId, workspaces]);

  const loadAll = useCallback(async () => {
    if (!window.koderApi) return;
    const [locals, runList] = await Promise.all([
      window.koderApi.schedules.listLocal(),
      window.koderApi.schedules.listRuns(),
    ]);
    setLocalSchedules(locals);
    setRuns(runList);
    if (connected) {
      try {
        const clouds = await window.koderApi.schedules.listCloud();
        setCloudSchedules(clouds);
      } catch {
        setCloudSchedules([]);
      }
    }
  }, [connected]);

  useEffect(() => {
    void loadAll();
    const unsub = window.koderApi?.events.onScheduleUpdated(() => {
      void loadAll();
    });
    return () => {
      unsub?.();
    };
  }, [loadAll]);

  useEffect(() => {
    if (!createOpen || !window.koderApi) return;
    void window.koderApi.schedules
      .previewCron({ cronExpr, count: 3 })
      .then(setCronPreview)
      .catch(() => undefined);
  }, [cronExpr, createOpen]);

  const handleSimplePresetChange = (preset: 'hourly' | 'daily' | 'weekly') => {
    setSimplePreset(preset);
    if (preset === 'hourly') setCronExpr('0 * * * *');
    if (preset === 'daily') setCronExpr('0 9 * * *');
    if (preset === 'weekly') setCronExpr('0 9 * * 1');
  };

  const handleCreate = async () => {
    if (!window.koderApi || !name.trim() || !workspaceId || !prompt.trim()) return;
    await window.koderApi.schedules.createLocal({
      name: name.trim(),
      workspaceId,
      prompt: prompt.trim(),
      cronExpr: cronExpr.trim(),
      permissionPolicy,
      missedPolicy,
      timeoutSec,
      enabled: true,
    });
    setName('');
    setPrompt('');
    setCreateOpen(false);
    await loadAll();
  };

  const handleRunNow = async (id: string) => {
    if (!window.koderApi) return;
    await window.koderApi.schedules.runNow(id);
    await loadAll();
  };

  const handleToggle = async (s: LocalScheduleRecord, enabled: boolean) => {
    if (!window.koderApi) return;
    await window.koderApi.schedules.updateLocal({ id: s.id, enabled });
    await loadAll();
  };

  const handleDelete = async (id: string) => {
    if (!window.koderApi) return;
    await window.koderApi.schedules.deleteLocal(id);
    await loadAll();
  };

  const handleViewLog = async (logPath: string) => {
    if (!window.koderApi) return;
    const text = await window.koderApi.schedules.readLog(logPath);
    setLogModalContent(text || '(empty log)');
  };

  const handleTriggerCloud = async () => {
    if (!window.koderApi) return;
    await window.koderApi.schedules.triggerCloud();
    await loadAll();
  };

  const renderLocalList = () => (
    <div className="space-y-3">
      {localSchedules.length === 0 ? (
        <Card>
          <CardContent className="py-6 text-sm text-muted-foreground text-start">
            {t.schedules.noSchedules}
          </CardContent>
        </Card>
      ) : (
        localSchedules.map((sched) => (
          <Card key={sched.id} data-testid={`local-schedule-${sched.name}`}>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4 text-xs">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Laptop className="h-3.5 w-3.5 text-primary" />
                  <span className="text-sm font-semibold">{sched.name}</span>
                  <BdiToken>{sched.cronExpr}</BdiToken>
                  <Badge variant={sched.permissionPolicy === 'ask' ? 'success' : 'warning'}>
                    {sched.permissionPolicy === 'ask' ? t.common.ask : t.common.autoApprove}
                  </Badge>
                  <Badge variant="outline">{sched.missedPolicy}</Badge>
                </div>
                <p dir="auto" className="text-muted-foreground text-start">
                  {sched.prompt}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={sched.enabled} onCheckedChange={(v) => void handleToggle(sched, v)} />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  data-testid={`run-schedule-${sched.name}`}
                  onClick={() => void handleRunNow(sched.id)}
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{t.common.runNow}</span>
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={t.common.delete}
                  onClick={() => void handleDelete(sched.id)}
                >
                  <Trash2 className="h-4 w-4 text-muted-foreground" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );

  const renderCloudList = () => (
    <div className="space-y-3">
      {connected && (
        <div className="flex justify-end">
          <Button type="button" size="sm" variant="outline" onClick={() => void handleTriggerCloud()}>
            <Play className="h-3.5 w-3.5" />
            <span>{t.schedules.triggerCloud}</span>
          </Button>
        </div>
      )}
      {cloudSchedules.length === 0 ? (
        <Card>
          <CardContent className="py-6 text-xs text-muted-foreground text-start">
            {connected ? 'No cloud schedules configured.' : t.common.offline}
          </CardContent>
        </Card>
      ) : (
        cloudSchedules.map((cs) => (
          <Card key={`${cs.workspace}-${cs.flow}`}>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4 text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Cloud className="h-3.5 w-3.5 text-sky-600" />
                  <BdiToken>{cs.workspace}</BdiToken>
                  <BdiToken>{cs.flow}</BdiToken>
                  <BdiToken>{cs.cron}</BdiToken>
                  <Badge variant={cs.valid ? 'success' : 'destructive'}>
                    {cs.valid ? 'valid' : 'invalid'}
                  </Badge>
                </div>
                {cs.upcoming.length > 0 && (
                  <LtrBlock className="text-[11px] text-muted-foreground">
                    Next: {cs.upcoming.slice(0, 3).join(' · ')}
                  </LtrBlock>
                )}
              </div>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-start">{t.schedules.title}</h2>
            <p className="text-xs text-muted-foreground text-start">
              {t.moduleDescriptions.schedules}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => void loadAll()}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t.common.refresh}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              data-testid="new-schedule-btn"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t.schedules.newSchedule}</span>
            </Button>
          </div>
        </div>

        <Tabs defaultValue="all">
          <TabsList>
            <TabsTrigger value="all">{t.schedules.allTab}</TabsTrigger>
            <TabsTrigger value="local">{t.schedules.localTab}</TabsTrigger>
            <TabsTrigger value="cloud">{t.schedules.cloudTab}</TabsTrigger>
          </TabsList>

          <TabsContent value="all" className="mt-4 space-y-4">
            {renderLocalList()}
            {renderCloudList()}
          </TabsContent>
          <TabsContent value="local" className="mt-4">
            {renderLocalList()}
          </TabsContent>
          <TabsContent value="cloud" className="mt-4">
            {renderCloudList()}
          </TabsContent>
        </Tabs>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-primary" />
              <span>{t.schedules.runHistory}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {runs.length === 0 ? (
              <p className="text-xs text-muted-foreground">No schedule runs recorded yet.</p>
            ) : (
              runs.map((r) => (
                <div
                  key={r.id}
                  data-testid={`schedule-run-${r.status}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-2.5 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          r.status === 'completed'
                            ? 'success'
                            : r.status === 'running'
                              ? 'warning'
                              : 'destructive'
                        }
                      >
                        {r.status}
                      </Badge>
                      <BdiToken>{new Date(r.startedAt).toLocaleString()}</BdiToken>
                    </div>
                    {r.summary && (
                      <p dir="auto" className="truncate text-muted-foreground text-start">
                        {r.summary}
                      </p>
                    )}
                    {r.errorText && (
                      <div className="text-red-700 dark:text-red-300">{r.errorText}</div>
                    )}
                  </div>
                  {r.logPath && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleViewLog(r.logPath!)}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>{t.schedules.viewLog}</span>
                    </Button>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent title={t.schedules.newSchedule}>
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <label className="block font-medium text-start">{t.schedules.scheduleName}</label>
              <Input
                data-testid="schedule-name-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Morning Repo Audit"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-medium text-start">{t.common.selectWorkspace}</label>
              <select
                value={workspaceId}
                onChange={(e) => setWorkspaceId(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-card px-2.5"
              >
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="font-medium">{t.schedules.cronExpression}</label>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={cronMode === 'simple' ? 'default' : 'outline'}
                    onClick={() => setCronMode('simple')}
                  >
                    {t.schedules.simpleMode}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={cronMode === 'raw' ? 'default' : 'outline'}
                    onClick={() => setCronMode('raw')}
                  >
                    {t.schedules.rawCronMode}
                  </Button>
                </div>
              </div>

              {cronMode === 'simple' ? (
                <select
                  value={simplePreset}
                  onChange={(e) =>
                    handleSimplePresetChange(e.target.value as 'hourly' | 'daily' | 'weekly')
                  }
                  className="h-9 w-full rounded-lg border border-border bg-card px-2.5"
                >
                  <option value="hourly">Every hour (0 * * * *)</option>
                  <option value="daily">Daily at 09:00 (0 9 * * *)</option>
                  <option value="weekly">Weekly Monday 09:00 (0 9 * * 1)</option>
                </select>
              ) : (
                <Input
                  dir="ltr"
                  data-testid="cron-expr-input"
                  value={cronExpr}
                  onChange={(e) => setCronExpr(e.target.value)}
                  className="font-mono"
                />
              )}

              <div className="rounded border border-border bg-muted/40 p-2">
                {cronPreview.valid ? (
                  <LtrBlock className="text-[11px] text-muted-foreground">
                    {t.schedules.nextRuns}: {cronPreview.upcoming.join(' | ') || 'ok'}
                  </LtrBlock>
                ) : (
                  <div className="text-red-700 dark:text-red-300">{cronPreview.error}</div>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <label className="block font-medium text-start">Prompt</label>
              <Textarea
                dir="auto"
                data-testid="schedule-prompt-input"
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Summarize open TODOs and test status..."
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="block font-medium text-start">{t.schedules.missedPolicy}</label>
                <select
                  value={missedPolicy}
                  onChange={(e) => setMissedPolicy(e.target.value as MissedSchedulePolicy)}
                  className="h-9 w-full rounded-lg border border-border bg-card px-2"
                >
                  <option value="skip">{t.schedules.missedSkip}</option>
                  <option value="run_once">{t.schedules.missedRunOnce}</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="block font-medium text-start">Permission</label>
                <select
                  value={permissionPolicy}
                  onChange={(e) => setPermissionPolicy(e.target.value as PermissionPolicy)}
                  className="h-9 w-full rounded-lg border border-border bg-card px-2"
                >
                  <option value="ask">{t.common.ask}</option>
                  <option value="auto_approve">{t.common.autoApprove}</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block font-medium text-start">{t.schedules.timeoutSec}</label>
              <Input
                dir="ltr"
                type="number"
                min={5}
                max={86400}
                value={timeoutSec}
                onChange={(e) => setTimeoutSec(Number(e.target.value) || 300)}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                {t.common.cancel}
              </Button>
              <Button
                type="button"
                data-testid="save-schedule-btn"
                disabled={!name.trim() || !workspaceId || !prompt.trim() || !cronPreview.valid}
                onClick={() => void handleCreate()}
              >
                {t.common.save}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={logModalContent !== null} onOpenChange={(o) => !o && setLogModalContent(null)}>
        <DialogContent title={t.schedules.viewLog}>
          <LtrBlock className="max-h-80 overflow-auto rounded border border-border bg-stone-950 p-3 text-xs text-stone-100">
            <pre className="whitespace-pre-wrap">{logModalContent}</pre>
          </LtrBlock>
        </DialogContent>
      </Dialog>
    </div>
  );
}
