import { useEffect, useMemo, useState } from 'react';
import type {
  CreateWorkspaceInput,
  PermissionPolicy,
  ResourcePreset,
  WorkspaceMode,
  WorkspaceRecord,
} from '@shared/types';
import { useApi } from '../api/ApiContext';

export interface WorkspacePatch {
  id: string;
  name?: string;
  cloudWorkspace?: string | null;
  defaultMode?: WorkspaceMode;
  permissionPolicy?: PermissionPolicy;
  resourcePreset?: ResourcePreset;
  allowOutsideSandbox?: boolean;
  pinned?: boolean;
}

/** The projects the person has opened, which one is active, and the ways to add, change and remove them. */
export function useWorkspaces() {
  const api = useApi();
  const [workspaces, setWorkspaces] = useState<WorkspaceRecord[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);

  useEffect(() => {
    void api?.workspaces
      .list()
      .then((ws) => {
        setWorkspaces(ws);
        if (ws.length > 0) setActiveWorkspaceId(ws[0].id);
      })
      .catch(() => undefined);
  }, [api]);

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null,
    [workspaces, activeWorkspaceId],
  );

  const createWorkspace = async (input: CreateWorkspaceInput) => {
    if (!api) return;
    const created = await api.workspaces.create(input);
    setWorkspaces((prev) => [created, ...prev.filter((w) => w.id !== created.id)]);
    setActiveWorkspaceId(created.id);
  };

  const openFolder = async () => {
    if (!api) return;
    const folder = await api.workspaces.pickFolder();
    if (!folder) return;
    const name = folder.split(/[/\\]/).filter(Boolean).pop() ?? folder;
    await createWorkspace({ name, localPath: folder });
  };

  const updateWorkspace = async (patch: WorkspacePatch) => {
    if (!api) return;
    const updated = await api.workspaces.update(patch);
    setWorkspaces((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
  };

  const deleteWorkspace = async (id: string) => {
    if (!api) return;
    await api.workspaces.delete(id);
    setWorkspaces((prev) => prev.filter((w) => w.id !== id));
    if (activeWorkspaceId === id) setActiveWorkspaceId(null);
  };

  return {
    workspaces,
    activeWorkspace,
    selectWorkspace: setActiveWorkspaceId,
    createWorkspace,
    openFolder,
    updateWorkspace,
    deleteWorkspace,
  };
}
