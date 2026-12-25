import { useEffect, useMemo, useState } from 'react';
import type {
  CreateProjectInput,
  PermissionPolicy,
  ResourcePreset,
  ProjectMode,
  ProjectRecord,
} from '@shared/types';
import { useApi } from '../api/ApiContext';

export interface ProjectPatch {
  id: string;
  name?: string;
  cloudProject?: string | null;
  defaultMode?: ProjectMode;
  permissionPolicy?: PermissionPolicy;
  resourcePreset?: ResourcePreset;
  allowOutsideSandbox?: boolean;
  pinned?: boolean;
}

/** The projects the person has opened, which one is active, and the ways to add, change and remove them. */
export function useProjects() {
  const api = useApi();
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);

  useEffect(() => {
    void api?.projects
      .list()
      .then((ws) => {
        setProjects(ws);
        if (ws.length > 0) setActiveProjectId(ws[0].id);
      })
      .catch(() => undefined);
  }, [api]);

  const activeProject = useMemo(
    () => projects.find((w) => w.id === activeProjectId) ?? projects[0] ?? null,
    [projects, activeProjectId],
  );

  const createProject = async (input: CreateProjectInput) => {
    if (!api) return;
    const created = await api.projects.create(input);
    setProjects((prev) => [created, ...prev.filter((w) => w.id !== created.id)]);
    setActiveProjectId(created.id);
  };

  const openFolder = async () => {
    if (!api) return;
    const folder = await api.projects.pickFolder();
    if (!folder) return;
    const name = folder.split(/[/\\]/).filter(Boolean).pop() ?? folder;
    await createProject({ name, localPath: folder });
  };

  const updateProject = async (patch: ProjectPatch) => {
    if (!api) return;
    const updated = await api.projects.update(patch);
    setProjects((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
  };

  const deleteProject = async (id: string) => {
    if (!api) return;
    await api.projects.delete(id);
    setProjects((prev) => prev.filter((w) => w.id !== id));
    if (activeProjectId === id) setActiveProjectId(null);
  };

  return {
    projects,
    activeProject,
    selectProject: setActiveProjectId,
    createProject,
    openFolder,
    updateProject,
    deleteProject,
  };
}
