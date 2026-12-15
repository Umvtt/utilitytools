/**
 * Connected in-memory PDF workspace store.
 * Keeps uploaded/generated PDFs loaded as you move across PDF tools,
 * tracks history (undo/redo) for non-destructive chaining, and warns
 * before closing the tab with unsaved work.
 */

import {
  MAX_PDF_BATCH_BYTES,
  MAX_PDF_FILES,
  MAX_PDF_PAGES,
  validatePdfFile,
  type PdfValidationError,
} from '../tools/pdf/pdfValidation';
import type { PdfToolRouteId } from '../router';

export interface PdfWorkspaceFile {
  id: string;
  name: string;
  originalBytes: Uint8Array;
  currentBytes: Uint8Array;
  pageCount: number;
  size: number;
  appliedSteps: string[];
  dirty: boolean;
}

interface PdfHistoryEntry {
  bytes: Uint8Array;
  pageCount: number;
  appliedSteps: string[];
}

export class PdfWorkspaceStore {
  public files: PdfWorkspaceFile[] = [];
  public activeId: string | null = null;

  private undoStacks = new Map<string, PdfHistoryEntry[]>();
  private redoStacks = new Map<string, PdfHistoryEntry[]>();
  private listeners = new Set<() => void>();
  private nextId = 1;

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public emit(): void {
    for (const fn of this.listeners) fn();
  }

  public get activeFile(): PdfWorkspaceFile | null {
    if (!this.activeId) return this.files[0] ?? null;
    return this.files.find((f) => f.id === this.activeId) ?? this.files[0] ?? null;
  }

  public get hasUnsavedWork(): boolean {
    return this.files.some((f) => f.dirty);
  }

  public canUndo(id?: string): boolean {
    const target = id ?? this.activeFile?.id;
    if (!target) return false;
    return (this.undoStacks.get(target)?.length ?? 0) > 0;
  }

  public canRedo(id?: string): boolean {
    const target = id ?? this.activeFile?.id;
    if (!target) return false;
    return (this.redoStacks.get(target)?.length ?? 0) > 0;
  }

  public setActive(id: string): void {
    if (this.files.some((f) => f.id === id)) {
      this.activeId = id;
      this.emit();
    }
  }

  public async addFiles(
    rawFiles: File[]
  ): Promise<{ added: number; rejected: Array<{ name: string; error: PdfValidationError }> }> {
    const rejected: Array<{ name: string; error: PdfValidationError }> = [];
    let added = 0;

    let totalBytes = this.files.reduce((s, f) => s + f.size, 0);
    const { getPdfPageCount } = await import('../tools/pdf/pdfOps');

    for (const file of rawFiles) {
      if (this.files.length >= MAX_PDF_FILES) {
        rejected.push({ name: file.name, error: 'PDF_BATCH_TOO_MANY' });
        continue;
      }
      const check = await validatePdfFile(file);
      if (!check.ok) {
        rejected.push({ name: file.name, error: check.error });
        continue;
      }
      if (totalBytes + file.size > MAX_PDF_BATCH_BYTES) {
        rejected.push({ name: file.name, error: 'PDF_BATCH_TOO_LARGE' });
        continue;
      }
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const pageCount = await getPdfPageCount(bytes);
        if (pageCount > MAX_PDF_PAGES) {
          rejected.push({ name: file.name, error: 'PDF_TOO_MANY_PAGES' });
          continue;
        }
        const id = `pdf-${this.nextId++}`;
        this.files.push({
          id,
          name: file.name.toLowerCase().endsWith('.pdf') ? file.name : `${file.name}.pdf`,
          originalBytes: bytes,
          currentBytes: bytes,
          pageCount,
          size: bytes.byteLength,
          appliedSteps: [],
          dirty: false,
        });
        totalBytes += bytes.byteLength;
        if (!this.activeId) this.activeId = id;
        added++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        rejected.push({
          name: file.name,
          error: msg === 'PDF_ENCRYPTED' ? 'PDF_ENCRYPTED' : 'NOT_A_PDF',
        });
      }
    }

    this.emit();
    return { added, rejected };
  }

  /**
   * Inserts a newly generated PDF (from Merge, Images-to-PDF, Scan-to-PDF, Split)
   * and selects it as the active PDF so the user can immediately chain into another PDF tool.
   */
  public async addGeneratedPdf(
    name: string,
    bytes: Uint8Array,
    stepLabel: string
  ): Promise<PdfWorkspaceFile> {
    const { getPdfPageCount } = await import('../tools/pdf/pdfOps');
    const pageCount = await getPdfPageCount(bytes);
    const id = `pdf-${this.nextId++}`;
    const safeName = name.toLowerCase().endsWith('.pdf') ? name : `${name}.pdf`;
    const item: PdfWorkspaceFile = {
      id,
      name: safeName,
      originalBytes: bytes,
      currentBytes: bytes,
      pageCount,
      size: bytes.byteLength,
      appliedSteps: [stepLabel],
      dirty: true,
    };
    this.files.push(item);
    this.activeId = id;
    this.emit();
    return item;
  }

  /**
   * Replaces the active PDF's current bytes with the output of a PDF operation,
   * pushing the previous state onto the undo stack.
   */
  public async commitTransform(
    id: string,
    newBytes: Uint8Array,
    stepLabel: string
  ): Promise<void> {
    const item = this.files.find((f) => f.id === id);
    if (!item) return;

    const { getPdfPageCount } = await import('../tools/pdf/pdfOps');
    const newPageCount = await getPdfPageCount(newBytes);

    const undo = this.undoStacks.get(id) ?? [];
    undo.push({
      bytes: item.currentBytes,
      pageCount: item.pageCount,
      appliedSteps: [...item.appliedSteps],
    });
    if (undo.length > 15) undo.shift();
    this.undoStacks.set(id, undo);
    this.redoStacks.set(id, []);

    item.currentBytes = newBytes;
    item.pageCount = newPageCount;
    item.size = newBytes.byteLength;
    item.appliedSteps = [...item.appliedSteps, stepLabel];
    item.dirty = true;
    this.emit();
  }

  public undo(id?: string): void {
    const target = id ? this.files.find((f) => f.id === id) : this.activeFile;
    if (!target) return;
    const undo = this.undoStacks.get(target.id);
    if (!undo || undo.length === 0) return;

    const prev = undo.pop()!;
    const redo = this.redoStacks.get(target.id) ?? [];
    redo.push({
      bytes: target.currentBytes,
      pageCount: target.pageCount,
      appliedSteps: [...target.appliedSteps],
    });
    this.redoStacks.set(target.id, redo);

    target.currentBytes = prev.bytes;
    target.pageCount = prev.pageCount;
    target.size = prev.bytes.byteLength;
    target.appliedSteps = prev.appliedSteps;
    target.dirty = prev.appliedSteps.length > 0;
    this.emit();
  }

  public redo(id?: string): void {
    const target = id ? this.files.find((f) => f.id === id) : this.activeFile;
    if (!target) return;
    const redo = this.redoStacks.get(target.id);
    if (!redo || redo.length === 0) return;

    const next = redo.pop()!;
    const undo = this.undoStacks.get(target.id) ?? [];
    undo.push({
      bytes: target.currentBytes,
      pageCount: target.pageCount,
      appliedSteps: [...target.appliedSteps],
    });
    this.undoStacks.set(target.id, undo);

    target.currentBytes = next.bytes;
    target.pageCount = next.pageCount;
    target.size = next.bytes.byteLength;
    target.appliedSteps = next.appliedSteps;
    target.dirty = next.appliedSteps.length > 0;
    this.emit();
  }

  public moveFile(index: number, delta: -1 | 1): void {
    const target = index + delta;
    if (index < 0 || index >= this.files.length || target < 0 || target >= this.files.length) {
      return;
    }
    const [item] = this.files.splice(index, 1);
    if (!item) return;
    this.files.splice(target, 0, item);
    this.emit();
  }

  public removeFile(id: string): void {
    const idx = this.files.findIndex((f) => f.id === id);
    if (idx === -1) return;
    this.files.splice(idx, 1);
    this.undoStacks.delete(id);
    this.redoStacks.delete(id);
    if (this.activeId === id) {
      this.activeId = this.files[0]?.id ?? null;
    }
    this.emit();
  }

  public clearAll(): void {
    this.files = [];
    this.activeId = null;
    this.undoStacks.clear();
    this.redoStacks.clear();
    this.emit();
  }

  public markSaved(id?: string): void {
    if (id) {
      const f = this.files.find((x) => x.id === id);
      if (f) f.dirty = false;
    } else {
      for (const f of this.files) f.dirty = false;
    }
    this.emit();
  }

  public getSuggestedTools(): Set<PdfToolRouteId> {
    const set = new Set<PdfToolRouteId>();
    if (this.files.length === 0) return set;
    set.add('pdf-view');
    set.add('pdf-redact');
    set.add('pdf-compress');
    if (this.files.length >= 2) {
      set.add('pdf-merge');
    } else {
      set.add('pdf-organize');
      set.add('pdf-sign');
    }
    return set;
  }
}

export const pdfStore = new PdfWorkspaceStore();
