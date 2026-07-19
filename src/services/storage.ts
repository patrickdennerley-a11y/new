/**
 * Persistent-storage service.
 * Workspace data goes to IndexedDB (larger quota); settings go to localStorage.
 * All reads are defensive: corrupted data is backed up and reported, never
 * silently discarded.
 */
import type { PersistedWorkspace, Settings } from '../types';

const DB_NAME = 'forge-ide';
const DB_VERSION = 1;
const STORE = 'workspace';
const WORKSPACE_KEY = 'workspace-v1';
const SETTINGS_KEY = 'forge-ide.settings.v1';
const CORRUPT_BACKUP_KEY = 'forge-ide.corrupt-backup';

export const WORKSPACE_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

async function idbGet(key: string): Promise<unknown> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'));
    });
  } finally {
    db.close();
  }
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted'));
    });
  } finally {
    db.close();
  }
}

async function idbDelete(key: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB delete failed'));
    });
  } finally {
    db.close();
  }
}

export type LoadResult =
  | { status: 'ok'; workspace: PersistedWorkspace }
  | { status: 'empty' }
  | { status: 'corrupt'; error: string };

/** Basic structural validation so corrupted data cannot crash the app. */
export function validateWorkspace(data: unknown): data is PersistedWorkspace {
  if (!data || typeof data !== 'object') return false;
  const w = data as PersistedWorkspace;
  if (typeof w.version !== 'number') return false;
  if (!Array.isArray(w.projects)) return false;
  for (const p of w.projects) {
    if (!p || typeof p !== 'object') return false;
    if (typeof p.id !== 'string' || typeof p.name !== 'string') return false;
    if (!p.nodes || typeof p.nodes !== 'object') return false;
    if (!Array.isArray(p.commits)) return false;
    for (const n of Object.values(p.nodes)) {
      if (!n || typeof n !== 'object') return false;
      const node = n as { id?: unknown; type?: unknown; name?: unknown };
      if (typeof node.id !== 'string' || typeof node.name !== 'string') return false;
      if (node.type !== 'file' && node.type !== 'folder') return false;
    }
  }
  if (!w.buffers || typeof w.buffers !== 'object') return false;
  return true;
}

export async function loadWorkspace(): Promise<LoadResult> {
  let raw: unknown;
  try {
    raw = await idbGet(WORKSPACE_KEY);
  } catch (e) {
    return { status: 'corrupt', error: `Storage unavailable: ${String(e)}` };
  }
  if (raw == null) return { status: 'empty' };
  try {
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!validateWorkspace(data)) {
      backupCorrupt(raw);
      return { status: 'corrupt', error: 'Stored workspace failed validation.' };
    }
    return { status: 'ok', workspace: data };
  } catch (e) {
    backupCorrupt(raw);
    return { status: 'corrupt', error: `Stored workspace could not be parsed: ${String(e)}` };
  }
}

function backupCorrupt(raw: unknown): void {
  try {
    const text = typeof raw === 'string' ? raw : JSON.stringify(raw);
    localStorage.setItem(CORRUPT_BACKUP_KEY, text.slice(0, 500_000));
  } catch {
    // Backup is best-effort only.
  }
}

export type SaveResult = { ok: true } | { ok: false; error: string; quota: boolean };

export async function saveWorkspace(workspace: PersistedWorkspace): Promise<SaveResult> {
  try {
    // Store as a plain structured-clonable object.
    await idbSet(WORKSPACE_KEY, JSON.parse(JSON.stringify(workspace)));
    return { ok: true };
  } catch (e) {
    const msg = String(e);
    const quota = /quota|storage/i.test(msg);
    return { ok: false, error: msg, quota };
  }
}

export async function clearWorkspaceStorage(): Promise<void> {
  await idbDelete(WORKSPACE_KEY);
}

export function loadSettings(): Partial<Settings> | null {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Partial<Settings>) : null;
  } catch {
    return null;
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Settings are small; a failure here is non-fatal.
  }
}

export function clearSettingsStorage(): void {
  try {
    localStorage.removeItem(SETTINGS_KEY);
  } catch {
    // ignore
  }
}
