/** Project export/import as ZIP archives (JSZip). */
import JSZip from 'jszip';
import type { FSNode, NodeId, Project } from '../types';
import { allFiles, createFile, ensureFolderPath, makeId, validateName } from './vfs';

export async function exportProjectZip(
  project: Project,
  contentFor?: (fileId: NodeId, saved: string) => string,
): Promise<Blob> {
  const zip = new JSZip();
  for (const { id, path, node } of allFiles(project.nodes)) {
    zip.file(path, contentFor ? contentFor(id, node.content) : node.content);
  }
  return zip.generateAsync({ type: 'blob' });
}

export class ImportError extends Error {}

const MAX_ENTRIES = 2000;
const MAX_TOTAL_SIZE = 50 * 1024 * 1024;
const BINARY_EXTS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'woff', 'woff2', 'ttf', 'otf',
  'eot', 'mp3', 'mp4', 'wav', 'ogg', 'zip', 'gz', 'tar', 'pdf', 'exe', 'wasm',
]);

function looksBinary(name: string): boolean {
  const dot = name.lastIndexOf('.');
  return dot >= 0 && BINARY_EXTS.has(name.slice(dot + 1).toLowerCase());
}

export interface ImportResult {
  project: Project;
  skippedBinary: string[];
}

export async function importProjectZip(data: ArrayBuffer | Blob, projectName: string): Promise<ImportResult> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch (e) {
    throw new ImportError(`Not a valid ZIP archive: ${String(e)}`);
  }

  const entries = Object.values(zip.files).filter((f) => !f.dir);
  if (entries.length === 0) throw new ImportError('The archive contains no files.');
  if (entries.length > MAX_ENTRIES) {
    throw new ImportError(`The archive has too many files (${entries.length}; limit ${MAX_ENTRIES}).`);
  }

  // Strip a single shared top-level folder (common when zipping a directory).
  const tops = new Set(entries.map((e) => e.name.split('/')[0]));
  const stripPrefix = tops.size === 1 && entries.every((e) => e.name.includes('/'))
    ? `${[...tops][0]}/`
    : '';

  let nodes: Record<NodeId, FSNode> = {};
  const skippedBinary: string[] = [];
  let total = 0;

  for (const entry of entries) {
    let rel = entry.name.startsWith(stripPrefix) ? entry.name.slice(stripPrefix.length) : entry.name;
    rel = rel.replace(/\\/g, '/');
    const segments = rel.split('/').filter((s) => s.length > 0);
    // Reject path traversal and invalid segment names outright.
    if (segments.some((s) => s === '..' || validateName(s) !== null)) {
      throw new ImportError(`The archive contains an invalid path: "${entry.name}"`);
    }
    if (segments.length === 0) continue;
    if (looksBinary(rel)) {
      skippedBinary.push(rel);
      continue;
    }
    const content = await entry.async('string');
    total += content.length;
    if (total > MAX_TOTAL_SIZE) {
      throw new ImportError('The archive is too large to import (50 MB text limit).');
    }
    const name = segments.pop() as string;
    const ensured = ensureFolderPath(nodes, segments);
    nodes = ensured.nodes;
    // Duplicate paths inside one archive: last entry wins, remove earlier one.
    const dupe = Object.values(nodes).find(
      (n) => n.parentId === ensured.parentId && n.name.toLowerCase() === name.toLowerCase(),
    );
    if (dupe) {
      const next = { ...nodes };
      delete next[dupe.id];
      nodes = next;
    }
    nodes = createFile(nodes, ensured.parentId, name, content).nodes;
  }

  if (Object.keys(nodes).length === 0) {
    throw new ImportError('No importable text files were found in the archive.');
  }

  const now = Date.now();
  return {
    project: {
      id: makeId('p'),
      name: projectName,
      nodes,
      commits: [],
      createdAt: now,
      updatedAt: now,
    },
    skippedBinary,
  };
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
