import { useCallback, useEffect, useState } from 'react';
import { Check, FlaskConical, GitBranch, Inbox, Play, Plus, RefreshCw, Square, X } from 'lucide-react';
import type { FlowSummary, InboxItem, RunSummary } from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Badge } from '@renderer/components/ui/badge';
import { BdiToken } from '@renderer/components/ui/bidi';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@renderer/components/ui/card';
import { Input } from '@renderer/components/ui/input';
import { RunDetailDialog } from './RunDetailDialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@renderer/components/ui/primitives';

interface FlowsInboxViewProps {
  cloudWorkspaceName: string | null;
  connected: boolean;
}

export function FlowsInboxView({ cloudWorkspaceName, connected }: FlowsInboxViewProps) {
  const { t } = useI18n();
  const [flows, setFlows] = useState<FlowSummary[]>([]);
  const [selectedFlowName, setSelectedFlowName] = useState<string | null>(null);
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  const [newFlowName, setNewFlowName] = useState('');
  const [newPattern, setNewPattern] = useState<
    'pipeline' | 'review-loop' | 'fan-out' | 'debate' | 'router'
  >('pipeline');
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [detailRunId, setDetailRunId] = useState<string | null>(null);
  const [runTask, setRunTask] = useState('');

  const loadAll = useCallback(async () => {
    if (!window.koderApi || !connected) return;
    try {
      const inboxItems = await window.koderApi.flows.listInbox(cloudWorkspaceName ?? undefined);
      setInbox(inboxItems);
      if (cloudWorkspaceName) {
        const [flowList, runList] = await Promise.all([
          window.koderApi.flows.list(cloudWorkspaceName),
          window.koderApi.flows.listRuns(cloudWorkspaceName),
        ]);
        setFlows(flowList);
        setRuns(runList);
        if (flowList.length > 0 && !selectedFlowName) {
          setSelectedFlowName(flowList[0].name);
        }
      }
    } catch {
      // ignore offline errors
    }
  }, [connected, cloudWorkspaceName, selectedFlowName]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activeFlow = flows.find((f) => f.name === selectedFlowName) ?? flows[0] ?? null;

  const handleCreateFlow = async () => {
    if (!window.koderApi || !cloudWorkspaceName || !newFlowName.trim()) return;
    await window.koderApi.flows.create({
      workspaceName: cloudWorkspaceName,
      name: newFlowName.trim(),
      pattern: newPattern,
    });
    setNewFlowName('');
    await loadAll();
  };

  const handleRunFlow = async (test: boolean) => {
    if (!window.koderApi || !cloudWorkspaceName || !activeFlow) return;
    await window.koderApi.flows.run({
      workspaceName: cloudWorkspaceName,
      flowName: activeFlow.name,
      task: runTask,
      test,
    });
    setRunTask('');
    await loadAll();
  };

  const handleInboxAction = async (
    item: InboxItem,
    action: 'approve' | 'deny' | 'answer' | 'dismiss',
  ) => {
    if (!window.koderApi) return;
    await window.koderApi.flows.decideInbox({
      workspaceName: item.workspace,
      runId: item.runId,
      inboxId: item.id,
      action,
      answerText: answerDrafts[item.id],
    });
    await loadAll();
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-6">
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-start">{t.flows.title}</h2>
            <p className="text-xs text-muted-foreground text-start">{t.moduleDescriptions.flows}</p>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadAll()}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{t.common.refresh}</span>
          </Button>
        </div>

        <Tabs defaultValue="flows">
          <TabsList>
            <TabsTrigger value="flows">{t.flows.flowsTab}</TabsTrigger>
            <TabsTrigger value="runs">{t.flows.runsTab}</TabsTrigger>
            <TabsTrigger value="inbox">
              {t.flows.inboxTab}
              {inbox.length > 0 && (
                <Badge variant="warning" className="ms-1.5">
                  {inbox.length}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="flows" className="mt-4 space-y-4">
            <div className="grid gap-4 md:grid-cols-[16rem_1fr]">
              <Card>
                <CardHeader>
                  <CardTitle>{t.flows.newFlow}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  <Input
                    dir="ltr"
                    value={newFlowName}
                    onChange={(e) => setNewFlowName(e.target.value)}
                    placeholder="review-flow"
                  />
                  <select
                    dir="ltr"
                    value={newPattern}
                    onChange={(e) =>
                      setNewPattern(
                        e.target.value as 'pipeline' | 'review-loop' | 'fan-out' | 'debate' | 'router',
                      )
                    }
                    className="h-9 w-full rounded-lg border border-border bg-card px-2.5 text-xs"
                  >
                    <option value="pipeline">pipeline</option>
                    <option value="review-loop">review-loop</option>
                    <option value="fan-out">fan-out</option>
                    <option value="debate">debate</option>
                    <option value="router">router</option>
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    className="w-full"
                    disabled={!connected || !cloudWorkspaceName || !newFlowName.trim()}
                    onClick={() => void handleCreateFlow()}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t.flows.newFlow}</span>
                  </Button>

                  <div className="space-y-1 border-t border-border pt-2">
                    {flows.map((flow) => (
                      <button
                        key={flow.name}
                        type="button"
                        onClick={() => setSelectedFlowName(flow.name)}
                        className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs cursor-pointer text-start ${
                          activeFlow?.name === flow.name
                            ? 'bg-primary/12 font-semibold text-primary'
                            : 'hover:bg-accent'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <GitBranch className="h-3.5 w-3.5 shrink-0" />
                          <BdiToken className="bg-transparent p-0">{flow.name}</BdiToken>
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {flow.agents.length}
                        </span>
                      </button>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card data-testid="flow-stepper-card">
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span>
                      {t.flows.stepperTitle}{' '}
                      {activeFlow && <BdiToken className="ms-2">{activeFlow.name}</BdiToken>}
                    </span>
                    {activeFlow?.trigger && <Badge variant="outline">{activeFlow.trigger}</Badge>}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {!activeFlow ? (
                    <p className="text-xs text-muted-foreground">{t.common.offline}</p>
                  ) : (
                    <>
                      <ol className="space-y-3">
                        {activeFlow.agents.map((step, idx) => (
                          <li
                            key={`${step.target}-${idx}`}
                            data-testid={`flow-step-${idx}`}
                            className="flex items-start gap-3 rounded-lg border border-border bg-muted/35 p-3"
                          >
                            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                              {idx + 1}
                            </div>
                            <div className="min-w-0 flex-1 space-y-1 text-xs">
                              <div className="flex items-center gap-2">
                                <BdiToken className="font-semibold">{step.target}</BdiToken>
                                {step.subflow && <Badge variant="secondary">subflow</Badge>}
                                {step.options?.map((opt) => (
                                  <Badge key={opt} variant="outline">
                                    {opt}
                                  </Badge>
                                ))}
                              </div>
                              {step.instruction && (
                                <p dir="auto" className="text-muted-foreground text-start">
                                  {step.instruction}
                                </p>
                              )}
                            </div>
                          </li>
                        ))}
                      </ol>

                      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                        <Input
                          dir="auto"
                          value={runTask}
                          onChange={(e) => setRunTask(e.target.value)}
                          placeholder="Task input for flow run..."
                          className="min-w-52 flex-1"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void handleRunFlow(true)}
                        >
                          <FlaskConical className="h-3.5 w-3.5" />
                          <span>{t.flows.testRun}</span>
                        </Button>
                        <Button type="button" size="sm" onClick={() => void handleRunFlow(false)}>
                          <Play className="h-3.5 w-3.5" />
                          <span>{t.flows.runFlow}</span>
                        </Button>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="runs" className="mt-4 space-y-2">
            {runs.map((run) => (
              <Card key={run.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <BdiToken>{run.id}</BdiToken>
                      <BdiToken>{run.flow}</BdiToken>
                      <Badge variant={run.status === 'completed' ? 'success' : 'warning'}>
                        {run.outcome ?? run.status}
                      </Badge>
                    </div>
                    {run.failure?.message && (
                      <div className="text-red-700 dark:text-red-300">{run.failure.message}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      data-testid={`run-details-${run.id}`}
                      onClick={() => setDetailRunId(run.id)}
                    >
                      {t.runs.details}
                    </Button>
                    {run.costUsd !== undefined && run.costUsd !== null && (
                      <BdiToken>${run.costUsd.toFixed(4)}</BdiToken>
                    )}
                    {run.status === 'running' && cloudWorkspaceName && (
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={() =>
                          void window.koderApi?.flows.stopRun({
                            workspaceName: cloudWorkspaceName,
                            runId: run.id,
                          })
                        }
                      >
                        <Square className="h-3 w-3" />
                        <span>Stop</span>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </TabsContent>

          <TabsContent value="inbox" className="mt-4 space-y-3">
            {inbox.length === 0 ? (
              <Card>
                <CardContent className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                  <Inbox className="h-4 w-4" />
                  <span>{t.flows.inboxEmpty}</span>
                </CardContent>
              </Card>
            ) : (
              inbox.map((item) => (
                <Card key={item.id} data-testid={`inbox-item-${item.id}`}>
                  <CardContent className="space-y-3 py-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="warning">{item.kind}</Badge>
                        <BdiToken>{item.workspace}</BdiToken>
                        <span className="text-sm font-semibold">{item.title}</span>
                      </div>
                      <Badge variant="outline">{item.bucket}</Badge>
                    </div>
                    <p dir="auto" className="text-muted-foreground text-start">
                      {item.detail}
                    </p>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {item.kind === 'question' && (
                        <Input
                          dir="auto"
                          value={answerDrafts[item.id] ?? ''}
                          onChange={(e) =>
                            setAnswerDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder={t.flows.answerPrompt}
                          className="min-w-48 flex-1"
                        />
                      )}
                      {item.kind === 'approval' && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void handleInboxAction(item, 'deny')}
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>{t.common.reject}</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            data-testid={`inbox-approve-${item.id}`}
                            onClick={() => void handleInboxAction(item, 'approve')}
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>{t.common.approve}</span>
                          </Button>
                        </>
                      )}
                      {item.kind === 'question' && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void handleInboxAction(item, 'answer')}
                        >
                          {t.common.send}
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleInboxAction(item, 'dismiss')}
                      >
                        Dismiss
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>
        </Tabs>
      </div>
      {cloudWorkspaceName && (
        <RunDetailDialog
          workspaceName={cloudWorkspaceName}
          runId={detailRunId}
          onClose={() => setDetailRunId(null)}
        />
      )}
    </div>
  );
}
