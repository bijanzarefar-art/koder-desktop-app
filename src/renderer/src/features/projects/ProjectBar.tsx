import { useState } from 'react';
import {
  Cloud,
  FolderOpen,
  Laptop,
  Pin,
  Plus,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  CreateProjectInput,
  PermissionPolicy,
  ResourcePreset,
  ProjectMode,
  ProjectRecord,
} from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Badge } from '@renderer/components/ui/badge';
import { BdiToken } from '@renderer/components/ui/bidi';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Dialog, DialogContent } from '@renderer/components/ui/primitives';
import { ProjectSetupModal } from './ProjectSetupModal';

interface ProjectBarProps {
  projects: ProjectRecord[];
  activeProject: ProjectRecord | null;
  connected?: boolean;
  onSelectProject: (id: string) => void;
  onOpenFolder: () => void;
  onCreateProject?: (input: CreateProjectInput) => Promise<void> | void;
  onUpdateProject: (patch: {
    id: string;
    name?: string;
    cloudProject?: string | null;
    defaultMode?: ProjectMode;
    permissionPolicy?: PermissionPolicy;
    resourcePreset?: ResourcePreset;
    pinned?: boolean;
  }) => Promise<void> | void;
  onDeleteProject: (id: string) => void;
  onRunCheck?: (projectPath: string) => void;
}

export function ProjectBar({
  projects,
  activeProject,
  connected = false,
  onSelectProject,
  onOpenFolder,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onRunCheck,
}: ProjectBarProps) {
  const { t } = useI18n();
  const [confirmAutoOpen, setConfirmAutoOpen] = useState(false);
  const [confirmCloudOpen, setConfirmCloudOpen] = useState(false);
  const [cloudInput, setCloudInput] = useState(activeProject?.cloudProject ?? '');
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectRecord | null>(null);

  const handlePermissionToggle = () => {
    if (!activeProject) return;
    if (activeProject.permissionPolicy === 'ask') {
      setConfirmAutoOpen(true);
    } else {
      void onUpdateProject({ id: activeProject.id, permissionPolicy: 'ask' });
    }
  };

  const handleModeToggle = () => {
    if (!activeProject) return;
    if (activeProject.defaultMode === 'local') {
      setConfirmCloudOpen(true);
    } else {
      void onUpdateProject({ id: activeProject.id, defaultMode: 'local' });
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card/85 px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <Button
          type="button"
          size="sm"
          variant="default"
          data-testid="new-project-btn"
          onClick={() => {
            setEditingProject(null);
            setProjectModalOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Project</span>
        </Button>

        <Button
          type="button"
          size="sm"
          variant="outline"
          data-testid="open-folder-btn"
          onClick={onOpenFolder}
        >
          <FolderOpen className="h-3.5 w-3.5" />
          <span>{t.common.openFolder}</span>
        </Button>

        {projects.length > 0 ? (
          <select
            aria-label={t.common.selectProject}
            data-testid="project-selector"
            value={activeProject?.id ?? ''}
            onChange={(e) => onSelectProject(e.target.value)}
            className="h-8 max-w-52 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/35"
          >
            {projects.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-xs text-muted-foreground">{t.common.noProject}</span>
        )}

        {activeProject && (
          <>
            <BdiToken className="max-w-60 truncate text-[11px]">{activeProject.localPath}</BdiToken>
            {activeProject.cloudProject && (
              <Badge variant="outline" className="text-[11px]">
                <Cloud className="h-3 w-3 text-primary" />
                <BdiToken className="bg-transparent p-0">{activeProject.cloudProject}</BdiToken>
              </Badge>
            )}
            <Button
              type="button"
              size="icon"
              variant="ghost"
              data-testid="edit-project-btn"
              aria-label="Project settings"
              onClick={() => {
                setEditingProject(activeProject);
                setProjectModalOpen(true);
              }}
            >
              <Settings2 className="h-3.5 w-3.5 text-muted-foreground" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant={activeProject.pinned ? 'secondary' : 'ghost'}
              aria-label="Pin project"
              onClick={() =>
                void onUpdateProject({ id: activeProject.id, pinned: !activeProject.pinned })
              }
            >
              <Pin className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={t.common.delete}
              onClick={() => onDeleteProject(activeProject.id)}
            >
              <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
            </Button>
          </>
        )}
      </div>

      {activeProject && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/60 p-0.5">
            <button
              type="button"
              data-testid="mode-toggle-btn"
              onClick={handleModeToggle}
              className="flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-card"
            >
              {activeProject.defaultMode === 'local' ? (
                <>
                  <Laptop className="h-3.5 w-3.5 text-primary" />
                  <span>{t.common.local}</span>
                </>
              ) : (
                <>
                  <Cloud className="h-3.5 w-3.5 text-emerald-500" />
                  <span>{t.common.cloud}</span>
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            data-testid="permission-toggle-btn"
            onClick={handlePermissionToggle}
            className="cursor-pointer"
            title={
              activeProject.permissionPolicy === 'ask'
                ? t.code.permissionAskDesc
                : t.code.permissionAutoDesc
            }
          >
            <Badge
              variant={activeProject.permissionPolicy === 'ask' ? 'success' : 'warning'}
              className="px-2.5 py-1"
            >
              {activeProject.permissionPolicy === 'ask' ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )}
              <span>
                {activeProject.permissionPolicy === 'ask'
                  ? t.common.ask
                  : t.common.autoApprove}
              </span>
            </Badge>
          </button>

          <select
            aria-label={t.code.resourceLimit}
            value={activeProject.resourcePreset}
            onChange={(e) =>
              void onUpdateProject({
                id: activeProject.id,
                resourcePreset: e.target.value as ResourcePreset,
              })
            }
            dir="ltr"
            className="h-8 rounded-lg border border-border bg-card px-2 font-mono text-[11px] text-foreground"
          >
            <option value="balanced">resources: balanced</option>
            <option value="cpu=2,memory=4Gi">cpu=2,memory=4Gi</option>
            <option value="off">resources: off</option>
          </select>

          {onRunCheck && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onRunCheck(activeProject.localPath)}
            >
              {t.code.runCheck}
            </Button>
          )}
        </div>
      )}

      <ProjectSetupModal
        open={projectModalOpen}
        onOpenChange={setProjectModalOpen}
        connected={connected}
        editingProject={editingProject}
        onCreateProject={async (input) => {
          if (onCreateProject) {
            await onCreateProject(input);
          }
        }}
        onUpdateProject={onUpdateProject}
      />

      <Dialog open={confirmAutoOpen} onOpenChange={setConfirmAutoOpen}>
        <DialogContent title={t.code.autoApproveWarningTitle}>
          <p className="mb-4 text-sm text-muted-foreground text-start">{t.code.autoApproveWarningBody}</p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setConfirmAutoOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button
              type="button"
              variant="destructive"
              data-testid="confirm-auto-approve-btn"
              onClick={() => {
                if (activeProject) {
                  void onUpdateProject({
                    id: activeProject.id,
                    permissionPolicy: 'auto_approve',
                  });
                }
                setConfirmAutoOpen(false);
              }}
            >
              {t.common.confirm}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmCloudOpen} onOpenChange={setConfirmCloudOpen}>
        <DialogContent title={t.code.cloudSwitchTitle}>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground text-start">{t.code.cloudSwitchBody}</p>
            <Input
              dir="ltr"
              placeholder="foldrun-project-name"
              value={cloudInput}
              onChange={(e) => setCloudInput(e.target.value)}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setConfirmCloudOpen(false)}>
                {t.common.cancel}
              </Button>
              <Button
                type="button"
                data-testid="confirm-cloud-switch-btn"
                onClick={() => {
                  if (activeProject) {
                    void onUpdateProject({
                      id: activeProject.id,
                      defaultMode: 'cloud',
                      cloudProject: cloudInput.trim() || activeProject.name,
                    });
                  }
                  setConfirmCloudOpen(false);
                }}
              >
                {t.common.confirm}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
