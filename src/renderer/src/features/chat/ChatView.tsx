import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  FolderOpen,
  FolderPlus,
  Laptop,
  Paperclip,
  Plus,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Square,
  Wrench,
} from 'lucide-react';
import type {
  MessageRecord,
  SessionRecord,
  SkillSummary,
  ToolEventRecord,
  WorkspaceRecord,
} from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { MarkdownMessage } from '@renderer/components/MarkdownMessage';
import { Badge } from '@renderer/components/ui/badge';
import { BdiToken, LtrBlock } from '@renderer/components/ui/bidi';
import { Button } from '@renderer/components/ui/button';
import { Input, Textarea } from '@renderer/components/ui/input';
import { Popover, Switch } from '@renderer/components/ui/primitives';
import { cn } from '@renderer/lib/utils';
import {
  ProjectSettingsPanel,
  type WorkspacePatch,
} from '../workspaces/ProjectSettingsPanel';

export type AppSlashCommand = 'new' | 'settings';

interface SlashItem {
  id: string;
  name: string;
  description: string;
  badge: string;
  hint?: string;
  app?: AppSlashCommand;
}

export interface LiveStreamState {
  streaming: boolean;
  liveText: string;
  liveTools: ToolEventRecord[];
}

interface ChatViewProps {
  mode: 'chat' | 'code';
  activeSession: SessionRecord | null;
  messages: MessageRecord[];
  liveState: LiveStreamState;
  skills: SkillSummary[];
  workspaces: WorkspaceRecord[];
  activeWorkspace: WorkspaceRecord | null;
  assistantMode: boolean;
  onAssistantModeChange: (value: boolean) => void;
  onSelectWorkspace: (id: string) => void;
  onOpenFolder: () => void;
  onNewProject: () => void;
  onEditProject: (workspace: WorkspaceRecord) => void;
  onUpdateWorkspace: (patch: WorkspacePatch) => Promise<void> | void;
  onDeleteWorkspace: (id: string) => void;
  onRunCheck: (workspacePath: string) => void;
  onAppCommand: (command: AppSlashCommand) => void;
  onSendMessage: (text: string, attachments?: string[]) => void;
  onCancelTurn: () => void;
  onResumeSession: (id: string) => void;
}

function ToolCallCard({ tool }: { tool: ToolEventRecord }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Wrench className="h-3.5 w-3.5 text-primary shrink-0" />
          <BdiToken>{tool.tool}</BdiToken>
          <span className="text-[11px] text-muted-foreground">
            <BdiToken>{tool.agent}</BdiToken>
          </span>
          {tool.subagent && <Badge variant="secondary">subagent</Badge>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {tool.ms !== undefined && (
            <span className="font-mono text-[11px] text-muted-foreground">{tool.ms}ms</span>
          )}
          <Badge
            variant={
              tool.status === 'error'
                ? 'destructive'
                : tool.status === 'completed'
                  ? 'success'
                  : 'warning'
            }
          >
            {tool.status}
          </Badge>
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </div>
      </button>
      {expanded && (tool.inputPreview || tool.outputPreview) && (
        <LtrBlock className="mt-2 space-y-1.5 rounded border border-border bg-card p-2 text-[11px]">
          {tool.inputPreview && (
            <div>
              <span className="font-semibold text-muted-foreground">input: </span>
              <span className="break-all">{tool.inputPreview}</span>
            </div>
          )}
          {tool.outputPreview && (
            <div>
              <span className="font-semibold text-muted-foreground">output: </span>
              <span className="break-all">{tool.outputPreview}</span>
            </div>
          )}
        </LtrBlock>
      )}
    </div>
  );
}

export function ChatView({
  mode,
  activeSession,
  messages,
  liveState,
  skills,
  workspaces,
  activeWorkspace,
  assistantMode,
  onAssistantModeChange,
  onSelectWorkspace,
  onOpenFolder,
  onNewProject,
  onEditProject,
  onUpdateWorkspace,
  onDeleteWorkspace,
  onRunCheck,
  onAppCommand,
  onSendMessage,
  onCancelTurn,
  onResumeSession,
}: ChatViewProps) {
  const { t } = useI18n();
  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<string[]>([]);
  const [showAttachInput, setShowAttachInput] = useState(false);
  const [attachmentInput, setAttachmentInput] = useState('');
  const [addingCoderWs, setAddingCoderWs] = useState<string | null>(null);
  const [addedCoderMsg, setAddedCoderMsg] = useState<string | null>(null);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const handleAddMissingCoder = async (wsName: string) => {
    if (!window.koderApi) return;
    setAddingCoderWs(wsName);
    setAddedCoderMsg(null);
    try {
      await window.koderApi.auth.addCoderAgent(wsName);
      setAddedCoderMsg(`Added coder agent to "${wsName}". You can resend your message now.`);
    } catch {
      setAddedCoderMsg(`Failed to add coder agent to "${wsName}".`);
    } finally {
      setAddingCoderWs(null);
    }
  };

  // --- slash commands: "/" at the start of a word lists skills and commands ---
  const slashMatch = /(?:^|\s)\/([^\s]*)$/.exec(draft);
  const slashQuery = slashMatch ? slashMatch[1].toLowerCase() : null;

  const slashItems = useMemo<SlashItem[]>(() => {
    if (slashQuery === null) return [];
    const builtins: SlashItem[] = [
      { id: 'app:new', name: 'new', description: t.sidebar.newChat, badge: t.composer.command, app: 'new' },
      {
        id: 'app:settings',
        name: 'settings',
        description: t.sidebar.settings,
        badge: t.composer.command,
        app: 'settings',
      },
    ];
    const fromSkills: SlashItem[] = skills
      .filter((sk) => sk.scope === 'local')
      .map((sk) => ({
        id: `${sk.kind ?? 'skill'}:${sk.path}`,
        name: sk.name,
        description: sk.description,
        hint: sk.argumentHint,
        badge: sk.kind === 'command' ? t.composer.command : t.composer.skill,
      }));
    return [...fromSkills, ...builtins].filter(
      (it) =>
        it.name.toLowerCase().includes(slashQuery) ||
        it.description.toLowerCase().includes(slashQuery),
    );
  }, [slashQuery, skills, t]);

  const slashOpen = slashQuery !== null && !slashDismissed;
  const activeSlashIndex = Math.min(slashIndex, Math.max(slashItems.length - 1, 0));

  const applySlashItem = (item: SlashItem) => {
    const stripped = draft.replace(/\/[^\s]*$/, '');
    if (item.app) {
      setDraft(stripped.trimEnd());
      onAppCommand(item.app);
    } else {
      setDraft(`${stripped}/${item.name} `);
    }
    setSlashDismissed(false);
    setSlashIndex(0);
    composerRef.current?.focus();
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || liveState.streaming) return;
    onSendMessage(text, attachments.length > 0 ? attachments : undefined);
    setDraft('');
    setAttachments([]);
    setShowAttachInput(false);
  };

  const addAttachment = () => {
    const clean = attachmentInput.trim();
    if (!clean) return;
    setAttachments((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setAttachmentInput('');
    setShowAttachInput(false);
  };

  const needsProject = mode === 'code' && !activeWorkspace;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      {activeSession?.crashed && (
        <div className="flex items-center justify-between gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-900 dark:text-amber-200">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{t.chat.crashedBanner}</span>
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onResumeSession(activeSession.id)}
          >
            {t.chat.resumeSession}
          </Button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
        {messages.length === 0 && !liveState.streaming ? (
          <div className="mx-auto mt-[12vh] max-w-xl space-y-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/12 text-primary">
              <Sparkles className="h-6 w-6" />
            </div>
            <div className="space-y-2">
              <h2 className="font-serif-display text-3xl font-medium tracking-tight">
                {mode === 'code' ? 'Code in Your Workspace' : t.chat.emptyTitle}
              </h2>
              <p dir="auto" className="text-sm text-muted-foreground">
                {t.chat.emptySubtitle} <BdiToken>/skill</BdiToken>
              </p>
            </div>
            {needsProject && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button type="button" data-testid="new-project-btn" onClick={onNewProject}>
                  <FolderPlus className="h-4 w-4" />
                  <span>{t.settings.newProject}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  data-testid="open-folder-btn"
                  onClick={onOpenFolder}
                >
                  <FolderOpen className="h-4 w-4" />
                  <span>{t.common.openFolder}</span>
                </Button>
              </div>
            )}
            <LtrBlock className="mx-auto max-w-md rounded-lg border border-border bg-muted/60 px-3 py-2 text-center text-[11px] text-muted-foreground">
              koder ./workspace --local --output-format stream-json
            </LtrBlock>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-5">
            {messages.map((msg) => (
              <div
                key={msg.id}
                data-testid={`msg-${msg.role}`}
                className={cn(
                  msg.role === 'user'
                    ? 'ms-auto w-fit max-w-[85%] rounded-2xl bg-muted px-4 py-3'
                    : 'px-1',
                )}
              >
                <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
                  <span className="font-semibold uppercase tracking-wide">
                    {msg.role === 'user' ? 'You' : 'koder'}
                  </span>
                  <div className="flex items-center gap-2">
                    {msg.content.costUsd !== undefined && (
                      <BdiToken>${msg.content.costUsd.toFixed(4)}</BdiToken>
                    )}
                    {msg.content.applied && <Badge variant="success">applied</Badge>}
                  </div>
                </div>

                {msg.content.attachments && msg.content.attachments.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {msg.content.attachments.map((att) => (
                      <BdiToken key={att}>{att}</BdiToken>
                    ))}
                  </div>
                )}

                {msg.toolEvents.length > 0 && (
                  <div className="mb-3 space-y-1.5">
                    {msg.toolEvents.map((tool) => (
                      <ToolCallCard key={tool.id} tool={tool} />
                    ))}
                  </div>
                )}

                {msg.content.text && <MarkdownMessage text={msg.content.text} />}
                {msg.content.error && (
                  <div className="mt-2 space-y-2">
                    <LtrBlock className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-700 dark:text-red-300">
                      {msg.content.error}
                    </LtrBlock>
                    {(() => {
                      const m = msg.content.error.match(/add it to ([^\s?:]+)\?/i);
                      if (!m) return null;
                      const missingWs = m[1];
                      return (
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={addingCoderWs === missingWs}
                            onClick={() => void handleAddMissingCoder(missingWs)}
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>
                              Add <BdiToken className="bg-transparent p-0 text-inherit">coder</BdiToken> agent to{' '}
                              <BdiToken className="bg-transparent p-0 text-inherit">{missingWs}</BdiToken>
                            </span>
                          </Button>
                          {addedCoderMsg && (
                            <span className="text-xs text-emerald-700 dark:text-emerald-300">
                              {addedCoderMsg}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            ))}

            {liveState.streaming && (
              <div className="px-1">
                <div className="mb-1.5 flex items-center justify-between text-xs text-primary">
                  <span className="font-semibold">koder · streaming</span>
                  <Badge variant="success">running</Badge>
                </div>
                {liveState.liveTools.length > 0 && (
                  <div className="mb-3 space-y-1.5">
                    {liveState.liveTools.map((tool) => (
                      <ToolCallCard key={tool.id} tool={tool} />
                    ))}
                  </div>
                )}
                {liveState.liveText && <MarkdownMessage text={liveState.liveText} />}
              </div>
            )}
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="px-6 pb-5 pt-2">
        <div className="relative mx-auto max-w-3xl">
          {slashOpen && (
            <div
              role="listbox"
              data-testid="slash-menu"
              className="absolute inset-x-0 bottom-full z-30 mb-2 max-h-72 overflow-y-auto rounded-xl border border-border bg-card p-1.5 shadow-lg"
            >
              {slashItems.length === 0 ? (
                <div className="px-3 py-2 text-xs text-muted-foreground text-start">
                  {t.composer.noCommands}
                </div>
              ) : (
                slashItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={idx === activeSlashIndex}
                    data-testid={`slash-item-${item.name}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setSlashIndex(idx)}
                    onClick={() => applySlashItem(item)}
                    className={cn(
                      'flex w-full items-start gap-3 rounded-lg px-3 py-2 text-start cursor-pointer',
                      idx === activeSlashIndex ? 'bg-accent' : 'hover:bg-accent/60',
                    )}
                  >
                    <BdiToken className="shrink-0 bg-transparent p-0 text-primary">
                      /{item.name}
                    </BdiToken>
                    <span className="min-w-0 flex-1">
                      <span dir="auto" className="block truncate text-xs text-muted-foreground">
                        {item.description || item.hint || ''}
                      </span>
                    </span>
                    <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {item.badge}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card p-3 shadow-sm focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/15">
            {attachments.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {attachments.map((att) => (
                  <Badge key={att} variant="secondary" className="gap-1.5">
                    <BdiToken className="bg-transparent p-0">{att}</BdiToken>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((x) => x !== att))}
                      className="cursor-pointer text-muted-foreground hover:text-foreground"
                    >
                      ×
                    </button>
                  </Badge>
                ))}
              </div>
            )}

            <Textarea
              ref={composerRef}
              dir="auto"
              data-testid="chat-composer"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setSlashDismissed(false);
                setSlashIndex(0);
              }}
              onKeyDown={(e) => {
                if (slashOpen && slashItems.length > 0) {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSlashIndex((activeSlashIndex + 1) % slashItems.length);
                    return;
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSlashIndex((activeSlashIndex - 1 + slashItems.length) % slashItems.length);
                    return;
                  }
                  if (e.key === 'Enter' || e.key === 'Tab') {
                    e.preventDefault();
                    applySlashItem(slashItems[activeSlashIndex]);
                    return;
                  }
                }
                if (slashOpen && e.key === 'Escape') {
                  e.preventDefault();
                  setSlashDismissed(true);
                  return;
                }
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={
                mode === 'code'
                  ? 'Describe code changes, refactor, or debugging task (Persian/English)...'
                  : t.chat.inputPlaceholder
              }
              rows={2}
              className="min-h-13 resize-none border-0 bg-transparent px-1 py-1 shadow-none focus-visible:ring-0"
            />

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={t.chat.attachFile}
                  title={t.chat.attachFile}
                  onClick={() => setShowAttachInput((v) => !v)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <Plus className="h-4 w-4" />
                </Button>

                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  data-testid="slash-trigger-btn"
                  aria-label={t.composer.slashHint}
                  title={t.composer.slashHint}
                  onClick={() => {
                    setDraft((prev) => (/(?:^|\s)\/[^\s]*$/.test(prev) ? prev : `${prev}${prev && !/\s$/.test(prev) ? ' ' : ''}/`));
                    setSlashDismissed(false);
                    composerRef.current?.focus();
                  }}
                  className="font-mono text-base text-muted-foreground hover:text-foreground"
                >
                  /
                </Button>

                <Popover
                  panelTestId="chat-settings-panel"
                  trigger={({ open, toggle }) => (
                    <Button
                      type="button"
                      size="sm"
                      variant={open ? 'secondary' : 'ghost'}
                      data-testid="chat-settings-btn"
                      onClick={toggle}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>{t.composer.chatSettings}</span>
                    </Button>
                  )}
                >
                  <div className="space-y-3 p-1 text-start">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-medium">
                          <Bot className="h-3.5 w-3.5 text-primary" />
                          <span>{t.common.assistantMode}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {t.settings.defaultAssistantHint}
                        </p>
                      </div>
                      <Switch
                        data-testid="assistant-mode-switch"
                        checked={assistantMode}
                        onCheckedChange={onAssistantModeChange}
                        aria-label={t.common.assistantMode}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => onAppCommand('settings')}
                      className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      <span>{t.sidebar.settings}</span>
                    </button>
                  </div>
                </Popover>

                <Popover
                  panelTestId="project-settings-panel"
                  className="w-80"
                  trigger={({ open, toggle }) => (
                    <Button
                      type="button"
                      size="sm"
                      variant={open ? 'secondary' : 'ghost'}
                      data-testid="workspace-selector"
                      onClick={toggle}
                      className="max-w-56 text-muted-foreground hover:text-foreground"
                    >
                      {activeWorkspace?.defaultMode === 'cloud' ? (
                        <Cloud className="h-3.5 w-3.5 text-primary" />
                      ) : activeWorkspace ? (
                        <Laptop className="h-3.5 w-3.5 text-primary" />
                      ) : (
                        <FolderOpen className="h-3.5 w-3.5" />
                      )}
                      <span className="truncate">{activeWorkspace?.name ?? t.composer.noProject}</span>
                      <ChevronDown className="h-3 w-3 shrink-0" />
                    </Button>
                  )}
                >
                  {(close) => (
                    <div className="space-y-2">
                      <div className="px-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-start">
                        {t.composer.project}
                      </div>
                      <div className="max-h-40 space-y-0.5 overflow-y-auto">
                        {workspaces.length === 0 && (
                          <div className="px-2 py-1.5 text-xs text-muted-foreground text-start">
                            {t.common.noWorkspace}
                          </div>
                        )}
                        {workspaces.map((ws) => (
                          <button
                            key={ws.id}
                            type="button"
                            onClick={() => onSelectWorkspace(ws.id)}
                            className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs text-start hover:bg-accent cursor-pointer"
                          >
                            <span className="truncate">{ws.name}</span>
                            {ws.id === activeWorkspace?.id && (
                              <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                            )}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-1.5 border-t border-border pt-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="flex-1"
                          data-testid="popover-new-project-btn"
                          onClick={() => {
                            close();
                            onNewProject();
                          }}
                        >
                          <FolderPlus className="h-3.5 w-3.5" />
                          <span>{t.settings.newProject}</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="flex-1"
                          data-testid="popover-open-folder-btn"
                          onClick={() => {
                            close();
                            onOpenFolder();
                          }}
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          <span>{t.common.openFolder}</span>
                        </Button>
                      </div>
                      {activeWorkspace && (
                        <div className="border-t border-border pt-1">
                          <div className="px-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-start">
                            {t.composer.projectSettings}
                          </div>
                          <ProjectSettingsPanel
                            workspace={activeWorkspace}
                            onUpdate={onUpdateWorkspace}
                            onEdit={(ws) => {
                              close();
                              onEditProject(ws);
                            }}
                            onDelete={onDeleteWorkspace}
                            onRunCheck={onRunCheck}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </Popover>

                {showAttachInput && (
                  <div className="flex items-center gap-1">
                    <Input
                      dir="ltr"
                      value={attachmentInput}
                      onChange={(e) => setAttachmentInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addAttachment();
                        }
                      }}
                      placeholder="src/index.ts"
                      className="h-7 w-40 text-xs"
                    />
                    <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={addAttachment}>
                      <Paperclip className="h-3 w-3" />
                      <span>Add</span>
                    </Button>
                  </div>
                )}
              </div>

              {liveState.streaming ? (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  data-testid="cancel-turn-btn"
                  onClick={onCancelTurn}
                >
                  <Square className="h-3.5 w-3.5" />
                  <span>{t.common.cancel}</span>
                </Button>
              ) : (
                <Button
                  type="submit"
                  size="icon"
                  data-testid="send-message-btn"
                  aria-label={t.common.send}
                  disabled={!draft.trim()}
                  className="h-9 w-9 rounded-xl"
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
