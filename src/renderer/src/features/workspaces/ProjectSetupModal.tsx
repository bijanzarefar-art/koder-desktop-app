import { useEffect, useState } from 'react';
import { Cloud, FolderOpen, Laptop, Plus, ShieldAlert, ShieldCheck } from 'lucide-react';
import type {
  CloudWorkspaceOption,
  CreateWorkspaceInput,
  PermissionPolicy,
  WorkspaceMode,
  WorkspaceRecord,
} from '@shared/types';
import { useI18n } from '@renderer/i18n/I18nContext';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Dialog, DialogContent } from '@renderer/components/ui/primitives';
import { useApi } from '../../api/ApiContext';

interface ProjectSetupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  connected: boolean;
  editingWorkspace: WorkspaceRecord | null;
  onCreateProject: (input: CreateWorkspaceInput) => Promise<void> | void;
  onUpdateProject: (patch: {
    id: string;
    name?: string;
    cloudWorkspace?: string | null;
    defaultMode?: WorkspaceMode;
    permissionPolicy?: PermissionPolicy;
  }) => Promise<void> | void;
}

type CloudBindMode = 'default' | 'existing' | 'create';

function toKebabCase(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function ProjectSetupModal({
  open,
  onOpenChange,
  connected,
  editingWorkspace,
  onCreateProject,
  onUpdateProject,
}: ProjectSetupModalProps) {
  const api = useApi();
  const { t } = useI18n();
  const isEditing = editingWorkspace !== null;

  const [name, setName] = useState('');
  const [localPath, setLocalPath] = useState('');
  const [defaultMode, setDefaultMode] = useState<WorkspaceMode>('local');
  const [permissionPolicy, setPermissionPolicy] = useState<PermissionPolicy>('ask');
  const [cloudBindMode, setCloudBindMode] = useState<CloudBindMode>('default');
  const [existingCloudWs, setExistingCloudWs] = useState('');
  const [newCloudWsName, setNewCloudWsName] = useState('');
  const [withCoder, setWithCoder] = useState(true);
  const [cloudOptions, setCloudOptions] = useState<CloudWorkspaceOption[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingWorkspace) {
      setName(editingWorkspace.name);
      setLocalPath(editingWorkspace.localPath);
      setDefaultMode(editingWorkspace.defaultMode);
      setPermissionPolicy(editingWorkspace.permissionPolicy);
      if (editingWorkspace.cloudWorkspace) {
        setCloudBindMode('existing');
        setExistingCloudWs(editingWorkspace.cloudWorkspace);
      } else {
        setCloudBindMode('default');
        setExistingCloudWs('');
      }
      setNewCloudWsName(toKebabCase(editingWorkspace.name) || 'my-project');
    } else {
      setName('');
      setLocalPath('');
      setDefaultMode('local');
      setPermissionPolicy('ask');
      setCloudBindMode('default');
      setExistingCloudWs('');
      setNewCloudWsName('');
      setWithCoder(true);
    }

    if (connected && api?.auth.listCloudWorkspaces) {
      void api.auth
        .listCloudWorkspaces()
        .then((opts) => {
          setCloudOptions(opts);
          if (!editingWorkspace?.cloudWorkspace && opts.length > 0) {
            const preferred = opts.find((o) => o.hasCoder) ?? opts[0];
            setExistingCloudWs(preferred.name);
          }
        })
        .catch(() => undefined);
    }
  }, [open, editingWorkspace, connected, api]);

  const handleBrowseFolder = async () => {
    if (!api) return;
    const picked = await api.workspaces.pickFolder();
    if (!picked) return;
    setLocalPath(picked);
    const base = picked.split(/[/\\]/).filter(Boolean).pop() ?? '';
    if (!name.trim() && base) {
      setName(base);
    }
    if (!newCloudWsName.trim() && base) {
      setNewCloudWsName(toKebabCase(base) || 'my-project');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPath = localPath.trim();
    const cleanName = name.trim() || cleanPath.split(/[/\\]/).filter(Boolean).pop() || '';
    if (!cleanPath || !cleanName) {
      setErrorMsg('Please select a local folder and project name.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      let resolvedCloudWs: string | null = null;
      if (cloudBindMode === 'existing') {
        resolvedCloudWs = existingCloudWs.trim() || null;
      } else if (cloudBindMode === 'create') {
        const targetCloudName = toKebabCase(newCloudWsName) || toKebabCase(cleanName);
        if (!targetCloudName) {
          throw new Error('Please enter a valid Foldrun project slug (letters, digits, dashes).');
        }
        if (connected && api?.auth.createCloudWorkspace) {
          const created = await api.auth.createCloudWorkspace({
            name: targetCloudName,
            withCoder,
          });
          resolvedCloudWs = created.name;
        } else {
          resolvedCloudWs = targetCloudName;
        }
      }

      if (isEditing && editingWorkspace) {
        await onUpdateProject({
          id: editingWorkspace.id,
          name: cleanName,
          cloudWorkspace: resolvedCloudWs,
          defaultMode,
          permissionPolicy,
        });
      } else {
        await onCreateProject({
          name: cleanName,
          localPath: cleanPath,
          cloudWorkspace: resolvedCloudWs,
          defaultMode,
          permissionPolicy,
        });
      }
      onOpenChange(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save project');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={isEditing ? 'Project & Workspace Settings' : 'Define Project & Workspace'}>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <label className="block font-medium text-start">Local Folder (Workspace)</label>
            <div className="flex items-center gap-2">
              <Input
                dir="ltr"
                data-testid="project-folder-input"
                value={localPath}
                disabled={isEditing}
                onChange={(e) => setLocalPath(e.target.value)}
                placeholder="/Users/you/projects/my-app"
                className="flex-1 font-mono text-xs"
              />
              {!isEditing && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  data-testid="browse-project-folder-btn"
                  onClick={() => void handleBrowseFolder()}
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>Browse</span>
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block font-medium text-start">Project Name</label>
            <Input
              dir="auto"
              data-testid="project-name-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My App"
            />
          </div>

          <div className="space-y-2 rounded-xl border border-border bg-muted/40 p-3">
            <div className="font-medium text-start">Foldrun Cloud Project (--to)</div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setCloudBindMode('default')}
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium cursor-pointer ${
                  cloudBindMode === 'default'
                    ? 'border-primary bg-accent text-primary'
                    : 'border-border bg-card text-muted-foreground'
                }`}
              >
                Account Default
              </button>
              <button
                type="button"
                onClick={() => setCloudBindMode('existing')}
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium cursor-pointer ${
                  cloudBindMode === 'existing'
                    ? 'border-primary bg-accent text-primary'
                    : 'border-border bg-card text-muted-foreground'
                }`}
              >
                Link Existing
              </button>
              <button
                type="button"
                data-testid="cloud-bind-create-tab"
                onClick={() => setCloudBindMode('create')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium cursor-pointer ${
                  cloudBindMode === 'create'
                    ? 'border-primary bg-accent text-primary'
                    : 'border-border bg-card text-muted-foreground'
                }`}
              >
                <Plus className="h-3 w-3" />
                <span>Create New</span>
              </button>
            </div>

            {cloudBindMode === 'existing' && (
              <div className="space-y-1.5 pt-1">
                {cloudOptions.length > 0 ? (
                  <select
                    dir="ltr"
                    value={existingCloudWs}
                    onChange={(e) => setExistingCloudWs(e.target.value)}
                    className="h-8 w-full rounded-lg border border-border bg-card px-2 text-xs"
                  >
                    {cloudOptions.map((opt) => (
                      <option key={opt.name} value={opt.name}>
                        {opt.name} {opt.hasCoder ? '(coder ready)' : '(no coder agent)'}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    dir="ltr"
                    value={existingCloudWs}
                    onChange={(e) => setExistingCloudWs(e.target.value)}
                    placeholder="existing-foldrun-project"
                  />
                )}
              </div>
            )}

            {cloudBindMode === 'create' && (
              <div className="space-y-2 pt-1">
                <Input
                  dir="ltr"
                  data-testid="new-cloud-project-input"
                  value={newCloudWsName}
                  onChange={(e) => setNewCloudWsName(e.target.value)}
                  placeholder="my-new-project"
                  className="font-mono"
                />
                <label className="flex items-center gap-2 text-[11px] text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={withCoder}
                    onChange={(e) => setWithCoder(e.target.checked)}
                    className="accent-primary"
                  />
                  <span>Initialize default coder agent (agents/coder/agent.md)</span>
                </label>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="block font-medium text-start">Execution Mode</label>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => setDefaultMode('local')}
                  className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 cursor-pointer ${
                    defaultMode === 'local'
                      ? 'border-primary bg-accent text-primary font-medium'
                      : 'border-border bg-card text-muted-foreground'
                  }`}
                >
                  <Laptop className="h-3.5 w-3.5" />
                  <span>{t.common.local}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDefaultMode('cloud')}
                  className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 cursor-pointer ${
                    defaultMode === 'cloud'
                      ? 'border-primary bg-accent text-primary font-medium'
                      : 'border-border bg-card text-muted-foreground'
                  }`}
                >
                  <Cloud className="h-3.5 w-3.5" />
                  <span>{t.common.cloud}</span>
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block font-medium text-start">Permissions</label>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => setPermissionPolicy('ask')}
                  className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 cursor-pointer ${
                    permissionPolicy === 'ask'
                      ? 'border-primary bg-accent text-primary font-medium'
                      : 'border-border bg-card text-muted-foreground'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Ask</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPermissionPolicy('auto_approve')}
                  className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 cursor-pointer ${
                    permissionPolicy === 'auto_approve'
                      ? 'border-amber-500 bg-amber-500/12 text-amber-800 dark:text-amber-300 font-medium'
                      : 'border-border bg-card text-muted-foreground'
                  }`}
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Auto</span>
                </button>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div
              dir="ltr"
              className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-700 dark:text-red-300"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t.common.cancel}
            </Button>
            <Button
              type="submit"
              data-testid="save-project-btn"
              disabled={busy || !localPath.trim()}
            >
              {busy ? t.common.loading : isEditing ? t.common.save : 'Create Project'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
