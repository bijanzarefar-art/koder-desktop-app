/**
 * Folders the person chose with the system's folder picker, or reached with "up". The window names them by a handle
 * made here, never by a path, so it cannot ask to browse a folder the person did not choose.
 */
export class FolderRegistry {
  private readonly byId = new Map<string, string>();
  private readonly byPath = new Map<string, string>();

  constructor(
    private readonly makeId: () => string,
    private readonly max = 100,
  ) {}

  register(absPath: string): string {
    const known = this.byPath.get(absPath);
    if (known) return known;
    if (this.byId.size >= this.max) {
      const oldest = this.byId.entries().next().value as [string, string];
      this.byId.delete(oldest[0]);
      this.byPath.delete(oldest[1]);
    }
    const id = this.makeId();
    this.byId.set(id, absPath);
    this.byPath.set(absPath, id);
    return id;
  }

  get(id: string): string | undefined {
    return this.byId.get(id);
  }
}

export interface PickedFolders {
  get(id: string): string | undefined;
}
