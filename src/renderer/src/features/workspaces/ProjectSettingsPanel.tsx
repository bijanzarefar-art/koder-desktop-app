import { useState } from 'react';
import { Cloud, Laptop, Pencil, Pin, ShieldAlert, ShieldCheck, ShieldQuestion, Terminal, Trash2 } from 'lucide-react';
import type {
  PermissionPolicy,
  ResourcePreset,
  WorkspaceMode,
  WorkspaceRecord,
} from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { BdiToken } from '@renderer/components/ui/bidi';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Dialog, DialogContent } from '@renderer/components/ui/primitives';
import { ResourcePicker } from './ResourcePicker';
import { cn } from '@renderer/lib/utils';

export type WorkspacePatch = {
  id: string;
  name?: string;
  cloudWorkspace?: string | null;
  defaultMode?: WorkspaceMode;
  permissionPolicy?: PermissionPolicy;
  resourcePreset?: ResourcePreset;
  allowOutsideSandbox?: boolean;
  pinned?: boolean;
};

interface ProjectSettingsPanelProps {
  workspace: WorkspaceRecord;
  onUpdate: (patch: WorkspacePatch) => Promise<void> | void;
  onEdit?: (workspace: WorkspaceRecord) => void;
  onDelete?: (id: string) => void;
  onRunCheck?: (workspacePath: string) => void;
  /** `compact` is the popover on the first page; `full` is the Settings page. */
  variant?: 'compact' | 'full';
}

/** Per-project settings: run mode, permission policy (Ask by default), resources. */
export function ProjectSettingsPanel({
  workspace,
  onUpdate,
  onEdit,
  onDelete,
  onRunCheck,
  variant = 'compact',
}: ProjectSettingsPanelProps) {
  const { t } = useI18n();
  const [confirmAutoOpen, setConfirmAutoOpen] = useState(false);
  const [confirmCloudOpen, setConfirmCloudOpen] = useState(false);
  const [cloudInput, setCloudInput] = useState(workspace.cloudWorkspace ?? '');

  const isAsk = workspace.permissionPolicy === 'ask';
  const outsideOn = workspace.allowOutsideSandbox !== false;

  const chooseMode = (mode: WorkspaceMode) => {
    if (mode === workspace.defaultMode) return;
    if (mode === 'cloud') setConfirmCloudOpen(true);
    else void onUpdate({ id: workspace.id, defaultMode: 'local' });
  };

  const choosePermission = (policy: PermissionPolicy) => {
    if (policy === workspace.permissionPolicy) return;
    if (policy === 'auto_approve') setConfirmAutoOpen(true);
    else void onUpdate({ id: workspace.id, permissionPolicy: 'ask' });
  };

  const segment = (active: boolean) =>
    cn(
      'flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium cursor-pointer transition-colors',
      active ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
    );

  return (
    <div className="space-y-3 p-1 text-start">
      <div className="space-y-1">
        <div className="truncate text-sm font-semibold">{workspace.name}</div>
        <BdiToken className="block max-w-full truncate text-[11px]">{workspace.localPath}</BdiToken>
      </div>

      <div className="space-y-1">
        <div className="text-[11px] font-medium text-muted-foreground">{t.composer.runMode}</div>
        <div className="flex gap-0.5 rounded-lg bg-muted p-0.5">
          <button
            type="button"
            data-testid="mode-toggle-btn"
            onClick={() => chooseMode('local')}
            className={segment(workspace.defaultMode === 'local')}
          >
            <Laptop className="h-3.5 w-3.5" />
            <span>{t.common.local}</span>
          </button>
          <button
            type="button"
            data-testid="mode-cloud-btn"
            onClick={() => chooseMode('cloud')}
            className={segment(workspace.defaultMode === 'cloud')}
          >
            <Cloud className="h-3.5 w-3.5" />
            <span>{t.common.cloud}</span>
          </button>
        </div>
        {workspace.cloudWorkspace && (
          <div className="text-[11px] text-muted-foreground">
            <BdiToken>{workspace.cloudWorkspace}</BdiToken>
          </div>
        )}
      </div>

      <div className="space-y-1">
        <div className="text-[11px] font-medium text-muted-foreground">{t.composer.permission}</div>
        <div className="flex gap-0.5 rounded-lg bg-muted p-0.5">
          <button
            type="button"
            data-testid="permission-ask-btn"
            onClick={() => choosePermission('ask')}
            className={segment(isAsk)}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{t.common.ask}</span>
          </button>
          <button
            type="button"
            data-testid="permission-auto-btn"
            onClick={() => choosePermission('auto_approve')}
            className={segment(!isAsk)}
          >
            {isAsk ? <ShieldQuestion className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
            <span>{t.common.autoApprove}</span>
          </button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          {isAsk ? t.code.permissionAskDesc : t.code.permissionAutoDesc}
        </p>
      </div>

      <div className="space-y-1">
        <button
          type="button"
          role="switch"
          aria-checked={outsideOn}
          data-testid="outside-sandbox-toggle"
          onClick={() => void onUpdate({ id: workspace.id, allowOutsideSandbox: !outsideOn })}
          className={cn(
            'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-border px-2 py-1.5 text-xs font-medium transition-colors',
            outsideOn ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <span className="flex items-center gap-1.5 text-start">
            <Terminal className="h-3.5 w-3.5 shrink-0" />
            <span>{t.code.outsideSandboxLabel}</span>
          </span>
          <span
            aria-hidden
            className={cn(
              'relative h-4 w-7 shrink-0 rounded-full transition-colors',
              outsideOn ? 'bg-primary' : 'bg-muted-foreground/30',
            )}
          >
            <span
              className={cn(
                'absolute top-0.5 h-3 w-3 rounded-full bg-card shadow-xs transition-all',
                outsideOn ? 'end-0.5' : 'start-0.5',
              )}
            />
          </span>
        </button>
        <p className="text-[11px] text-muted-foreground">{t.code.outsideSandboxDesc}</p>
      </div>

      <div className="space-y-1">
        <label className="text-[11px] font-medium text-muted-foreground" htmlFor={`res-${variant}-${workspace.id}`}>
          {t.composer.resources}
        </label>
        <ResourcePicker
          id={`res-${variant}-${workspace.id}`}
          value={workspace.resourcePreset}
          onChange={(preset) => void onUpdate({ id: workspace.id, resourcePreset: preset })}
        />
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
        {onEdit && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            data-testid="edit-project-btn"
            onClick={() => onEdit(workspace)}
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>{t.common.edit}</span>
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant={workspace.pinned ? 'secondary' : 'outline'}
          aria-label="Pin workspace"
          onClick={() => void onUpdate({ id: workspace.id, pinned: !workspace.pinned })}
        >
          <Pin className="h-3.5 w-3.5" />
        </Button>
        {onRunCheck && (
          <Button type="button" size="sm" variant="outline" onClick={() => onRunCheck(workspace.localPath)}>
            {t.code.runCheck}
          </Button>
        )}
        {onDelete && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label={t.common.delete}
            className="ms-auto text-muted-foreground hover:text-destructive"
            onClick={() => onDelete(workspace.id)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>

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
                void onUpdate({ id: workspace.id, permissionPolicy: 'auto_approve' });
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
              placeholder="foldrun-workspace-name"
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
                  void onUpdate({
                    id: workspace.id,
                    defaultMode: 'cloud',
                    cloudWorkspace: cloudInput.trim() || workspace.name,
                  });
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
