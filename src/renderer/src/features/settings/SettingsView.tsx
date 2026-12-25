import {
  ArrowLeft,
  Bot,
  Cpu,
  Users,
  KeyRound,
  Rocket,
  FlaskConical,
  Store,
  FileText,
  FolderOpen,
  Moon,
  Plug,
  Plus,
  Settings as SettingsIcon,
  Sparkles,
  Sun,
  UserCircle2,
  MessageSquare,
} from 'lucide-react';
import type { AuthStatus, ProjectRecord } from '@shared/types';
import { ResourceProfilesPanel } from '../projects/ResourceProfilesPanel';
import { useKoderVersion } from '@renderer/hooks/useKoderVersion';
import { useI18n } from '@renderer/i18n/I18nContext';
import { useTheme } from '@renderer/theme/ThemeContext';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import { Switch } from '@renderer/components/ui/primitives';
import { cn } from '@renderer/lib/utils';
import { AgentsView } from '../agents/AgentsView';
import { TeamView } from '../team/TeamView';
import { VaultView } from '../vault/VaultView';
import { DeployView } from '../deploy/DeployView';
import { EvalsView } from '../evals/EvalsView';
import { GalleryView } from '../gallery/GalleryView';
import { ProjectFilesView } from '../files/ProjectFilesView';
import { ModelsPanel } from './ModelsPanel';
import { ConnectorsView } from '../connectors/ConnectorsView';
import { SkillsView } from '../skills/SkillsView';
import {
  ProjectSettingsPanel,
  type ProjectPatch,
} from '../projects/ProjectSettingsPanel';

export type SettingsSection = 'general' | 'chat' | 'models' | 'files' | 'agents' | 'evals' | 'deploy' | 'vault' | 'team' | 'gallery' | 'projects' | 'connectors' | 'skills' | 'account';

const SECTIONS: Array<{
  id: SettingsSection;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'general', icon: SettingsIcon },
  { id: 'chat', icon: MessageSquare },
  { id: 'models', icon: Cpu },
  { id: 'projects', icon: FolderOpen },
  { id: 'files', icon: FileText },
  { id: 'agents', icon: Bot },
  { id: 'evals', icon: FlaskConical },
  { id: 'deploy', icon: Rocket },
  { id: 'vault', icon: KeyRound },
  { id: 'team', icon: Users },
  { id: 'gallery', icon: Store },
  { id: 'connectors', icon: Plug },
  { id: 'skills', icon: Sparkles },
  { id: 'account', icon: UserCircle2 },
];

interface SettingsViewProps {
  section: SettingsSection;
  onSectionChange: (section: SettingsSection) => void;
  onClose: () => void;
  projects: ProjectRecord[];
  activeProject: ProjectRecord | null;
  authStatus: AuthStatus;
  assistantDefault: boolean;
  onAssistantDefaultChange: (value: boolean) => void;
  onOpenAuth: () => void;
  onSkillsChanged: () => void;
  onNewProject: () => void;
  onEditProject: (project: ProjectRecord) => void;
  onUpdateProject: (patch: ProjectPatch) => Promise<void> | void;
  onDeleteProject: (id: string) => void;
  onRunCheck: (projectPath: string) => void;
}

function Row({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-6 border-b border-border py-4 last:border-b-0">
      <div className="min-w-0 text-start">
        <div className="text-sm font-medium">{title}</div>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ id: T; label: string; icon?: React.ReactNode; testId: string }>;
  onChange: (id: T) => void;
}) {
  return (
    <div className="inline-flex gap-0.5 rounded-lg bg-muted p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          data-testid={o.testId}
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors',
            value === o.id
              ? 'bg-card text-foreground shadow-xs'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.icon}
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function SettingsView(props: SettingsViewProps) {
  const { section, onSectionChange, onClose } = props;
  const { t, locale, setLocale } = useI18n();
  const { theme, setTheme } = useTheme();
  const koderLabel = useKoderVersion();

  const labels: Record<SettingsSection, string> = {
    general: t.settings.general,
    chat: t.settings.chat,
    models: t.settings.models,
    projects: t.settings.projects,
    files: t.settings.files,
    agents: t.settings.agents,
    evals: t.settings.evals,
    deploy: t.settings.deploy,
    vault: t.settings.vault,
    team: t.settings.team,
    gallery: t.settings.gallery,
    connectors: t.settings.connectors,
    skills: t.settings.skills,
    account: t.settings.account,
  };

  const connected = props.authStatus.connected;
  const cloudName = props.activeProject?.cloudProject ?? props.activeProject?.name ?? null;

  return (
    <div data-testid="settings-view" className="flex min-h-0 flex-1">
      <nav
        aria-label={t.settings.title}
        className="sidebar-mono flex w-56 shrink-0 flex-col gap-0.5 border-e border-border bg-sidebar/60 p-3"
      >
        <button
          type="button"
          data-testid="settings-back-btn"
          onClick={onClose}
          className="mb-3 flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          <span>{t.settings.back}</span>
        </button>
        {SECTIONS.map(({ id, icon: Icon }) => (
          <button
            key={id}
            type="button"
            data-testid={`settings-nav-${id}`}
            aria-current={section === id ? 'page' : undefined}
            onClick={() => onSectionChange(id)}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-start cursor-pointer transition-colors',
              section === id
                ? 'bg-primary font-medium text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{labels[id]}</span>
          </button>
        ))}
      </nav>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {section === 'general' && (
          <div className="min-h-0 flex-1 overflow-y-auto p-8">
            <div className="mx-auto max-w-2xl">
              <h2 className="font-serif-display mb-2 text-2xl font-medium text-start">
                {t.settings.general}
              </h2>
              <div className="mb-1 mt-6 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-start">
                {t.settings.appearance}
              </div>
              <Row title={t.settings.theme}>
                <Segmented
                  value={theme}
                  onChange={setTheme}
                  options={[
                    {
                      id: 'light',
                      label: t.settings.themeLight,
                      testId: 'theme-light-btn',
                      icon: <Sun className="h-3.5 w-3.5" />,
                    },
                    {
                      id: 'dark',
                      label: t.settings.themeDark,
                      testId: 'theme-dark-btn',
                      icon: <Moon className="h-3.5 w-3.5" />,
                    },
                  ]}
                />
              </Row>
              <Row title={t.settings.language} hint={t.settings.languageHint}>
                <Segmented
                  value={locale}
                  onChange={setLocale}
                  options={[
                    { id: 'en', label: 'English', testId: 'locale-en-btn' },
                    { id: 'fa', label: 'فارسی', testId: 'locale-fa-btn' },
                  ]}
                />
              </Row>
              <div className="mb-1 mt-8 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-start">
                {t.settings.about}
              </div>
              <Row title={t.appName} hint={t.tagline}>
                <Badge variant="secondary">{koderLabel}</Badge>
              </Row>
            </div>
          </div>
        )}

        {section === 'chat' && (
          <div className="min-h-0 flex-1 overflow-y-auto p-8">
            <div className="mx-auto max-w-2xl">
              <h2 className="font-serif-display mb-2 text-2xl font-medium text-start">
                {t.settings.chat}
              </h2>
              <Row title={t.settings.defaultAssistant} hint={t.settings.defaultAssistantHint}>
                <Switch
                  data-testid="default-assistant-switch"
                  checked={props.assistantDefault}
                  onCheckedChange={props.onAssistantDefaultChange}
                  aria-label={t.settings.defaultAssistant}
                />
              </Row>
              <Row title={t.settings.permissionTitle} hint={t.settings.permissionHint}>
                <Badge variant="success">{t.common.ask}</Badge>
              </Row>
            </div>
          </div>
        )}

        {section === 'models' && (
          <div className="min-h-0 flex-1 overflow-y-auto p-8">
            <div className="mx-auto max-w-2xl">
              <h2 className="font-serif-display mb-1 text-2xl font-medium text-start">
                {t.models.title}
              </h2>
              <p className="mb-5 text-xs text-muted-foreground text-start">{t.models.hint}</p>
              <ModelsPanel connected={connected} onOpenAuth={props.onOpenAuth} />
            </div>
          </div>
        )}

        {section === 'files' && (
          <div className="min-h-0 flex-1 overflow-y-auto p-8">
            <div className="mx-auto max-w-4xl">
              <h2 className="font-serif-display mb-1 text-2xl font-medium text-start">{t.files.title}</h2>
              <p className="mb-5 text-xs text-muted-foreground text-start">{t.files.hint}</p>
              <ProjectFilesView project={props.activeProject} />
            </div>
          </div>
        )}

        {section === 'agents' && (
          <div className="min-h-0 flex-1 overflow-y-auto p-8">
            <div className="mx-auto max-w-4xl">
              <h2 className="font-serif-display mb-1 text-2xl font-medium text-start">{t.agents.title}</h2>
              <p className="mb-5 text-xs text-muted-foreground text-start">{t.agents.hint}</p>
              <AgentsView project={props.activeProject} />
            </div>
          </div>
        )}

        {section === 'evals' && (
          <div className="min-h-0 flex-1 overflow-y-auto p-8">
            <div className="mx-auto max-w-4xl">
              <h2 className="font-serif-display mb-1 text-2xl font-medium text-start">{t.evals.title}</h2>
              <p className="mb-5 text-xs text-muted-foreground text-start">{t.evals.hint}</p>
              <EvalsView project={props.activeProject} />
            </div>
          </div>
        )}

        {section === 'deploy' && (
          <div className="min-h-0 flex-1 overflow-y-auto p-8">
            <div className="mx-auto max-w-4xl">
              <h2 className="font-serif-display mb-1 text-2xl font-medium text-start">{t.deploy.title}</h2>
              <p className="mb-5 text-xs text-muted-foreground text-start">{t.deploy.hint}</p>
              <DeployView key={props.activeProject?.id ?? 'none'} project={props.activeProject} />
            </div>
          </div>
        )}

        {section === 'vault' && (
          <div className="min-h-0 flex-1 overflow-y-auto p-8">
            <div className="mx-auto max-w-4xl">
              <h2 className="font-serif-display mb-1 text-2xl font-medium text-start">{t.vault.title}</h2>
              <p className="mb-5 text-xs text-muted-foreground text-start">{t.vault.hint}</p>
              <VaultView key={props.activeProject?.id ?? 'none'} project={props.activeProject} />
            </div>
          </div>
        )}

        {section === 'team' && (
          <div className="min-h-0 flex-1 overflow-y-auto p-8">
            <div className="mx-auto max-w-4xl">
              <h2 className="font-serif-display mb-1 text-2xl font-medium text-start">{t.team.title}</h2>
              <p className="mb-5 text-xs text-muted-foreground text-start">{t.team.hint}</p>
              <TeamView />
            </div>
          </div>
        )}

        {section === 'gallery' && (
          <div className="min-h-0 flex-1 overflow-y-auto p-8">
            <div className="mx-auto max-w-4xl">
              <h2 className="font-serif-display mb-1 text-2xl font-medium text-start">{t.gallery.title}</h2>
              <p className="mb-5 text-xs text-muted-foreground text-start">{t.gallery.hint}</p>
              <GalleryView
                project={props.activeProject}
                connected={connected}
                onOpenAuth={props.onOpenAuth}
                onSkillsChanged={props.onSkillsChanged}
              />
            </div>
          </div>
        )}

        {section === 'projects' && (
          <div className="min-h-0 flex-1 overflow-y-auto p-8">
            <div className="mx-auto max-w-2xl">
              <div className="mb-1 flex items-start justify-between gap-4">
                <div className="text-start">
                  <h2 className="font-serif-display text-2xl font-medium">{t.settings.projects}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">{t.settings.projectsHint}</p>
                </div>
                <Button type="button" size="sm" onClick={props.onNewProject}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t.settings.newProject}</span>
                </Button>
              </div>
              <div className="mt-6">
                <ResourceProfilesPanel />
              </div>
              {props.projects.length === 0 ? (
                <p className="mt-8 text-sm text-muted-foreground text-start">{t.settings.noProjects}</p>
              ) : (
                <div className="mt-6 space-y-4">
                  {props.projects.map((ws) => (
                    <div key={ws.id} className="rounded-xl border border-border bg-card p-3">
                      <ProjectSettingsPanel
                        variant="full"
                        project={ws}
                        onUpdate={props.onUpdateProject}
                        onEdit={props.onEditProject}
                        onDelete={props.onDeleteProject}
                        onRunCheck={props.onRunCheck}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {section === 'connectors' && (
          <ConnectorsView cloudProjectName={cloudName} connected={connected} />
        )}

        {section === 'skills' && <SkillsView projectId={props.activeProject?.id ?? null} />}

        {section === 'account' && (
          <div className="min-h-0 flex-1 overflow-y-auto p-8">
            <div className="mx-auto max-w-2xl">
              <h2 className="font-serif-display mb-1 text-2xl font-medium text-start">
                {t.settings.account}
              </h2>
              <p className="mb-4 text-xs text-muted-foreground text-start">{t.settings.accountHint}</p>
              <Row
                title={connected ? (props.authStatus.account ?? 'Foldrun Cloud') : 'Foldrun'}
                hint={connected ? (props.authStatus.email ?? t.common.connected) : t.common.offline}
              >
                <Button type="button" size="sm" variant="outline" onClick={props.onOpenAuth}>
                  {connected ? t.common.signOut : t.common.signIn}
                </Button>
              </Row>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
