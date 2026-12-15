/**
 * In-memory File Viewer workspace store.
 * Keeps dropped files available across Home, File Viewer, and Word to PDF.
 */

import { classifyFile, type ClassifiedFile } from '../tools/viewer/fileClassifier';
import type { ToolRouteId } from '../router';

export interface ViewerItem {
  id: string;
  file: File;
  info: ClassifiedFile;
}

export class ViewerWorkspaceStore {
  public items: ViewerItem[] = [];
  public activeId: string | null = null;
  private nextId = 1;
  private listeners = new Set<() => void>();

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public emit(): void {
    for (const fn of this.listeners) fn();
  }

  public get activeItem(): ViewerItem | null {
    if (!this.activeId) return this.items[0] ?? null;
    return this.items.find((x) => x.id === this.activeId) ?? this.items[0] ?? null;
  }

  public setActive(id: string): void {
    if (this.items.some((x) => x.id === id)) {
      this.activeId = id;
      this.emit();
    }
  }

  public async addFiles(rawFiles: File[]): Promise<ViewerItem[]> {
    const added: ViewerItem[] = [];
    for (const file of rawFiles) {
      const info = await classifyFile(file);
      const id = `vw-${this.nextId++}`;
      const item: ViewerItem = { id, file, info };
      this.items.push(item);
      this.activeId = id;
      added.push(item);
    }
    this.emit();
    return added;
  }

  public removeItem(id: string): void {
    const idx = this.items.findIndex((x) => x.id === id);
    if (idx === -1) return;
    this.items.splice(idx, 1);
    if (this.activeId === id) {
      this.activeId = this.items[0]?.id ?? null;
    }
    this.emit();
  }

  public getSuggestedTools(): Set<ToolRouteId> {
    const set = new Set<ToolRouteId>();
    if (this.items.length === 0) return set;
    set.add('file-viewer');
    if (this.items.some((i) => i.info.kind === 'docx')) {
      set.add('docx-to-pdf');
    }
    return set;
  }
}

export const viewerStore = new ViewerWorkspaceStore();
