/**
 * Virtual file-system service: pure functions over a flat node map.
 * All mutating operations return a NEW node map (never mutate input) and
 * throw VfsError with a readable message on invalid operations.
 */
import type { FSNode, FileNode, FolderNode, NodeId } from '../types';

export class VfsError extends Error {}

let counter = 0;
export function makeId(prefix = 'n'): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}_${counter.toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

const INVALID_NAME_CHARS = /[\\/:*?"<>|]/;

export function validateName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Name cannot be empty.';
  if (trimmed === '.' || trimmed === '..') return `"${trimmed}" is not a valid name.`;
  if (INVALID_NAME_CHARS.test(trimmed)) return 'Name contains invalid characters: \\ / : * ? " < > |';
  if (trimmed.length > 255) return 'Name is too long (max 255 characters).';
  return null;
}

export function childrenOf(nodes: Record<NodeId, FSNode>, parentId: NodeId | null): FSNode[] {
  return Object.values(nodes).filter((n) => n.parentId === parentId);
}

export function sortNodes(list: FSNode[]): FSNode[] {
  return [...list].sort((a, b) => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });
}

export function hasChildNamed(
  nodes: Record<NodeId, FSNode>,
  parentId: NodeId | null,
  name: string,
  excludeId?: NodeId,
): boolean {
  const lower = name.toLowerCase();
  return childrenOf(nodes, parentId).some(
    (n) => n.id !== excludeId && n.name.toLowerCase() === lower,
  );
}

export function getPath(nodes: Record<NodeId, FSNode>, id: NodeId): string {
  const parts: string[] = [];
  let cur: FSNode | undefined = nodes[id];
  let guard = 0;
  while (cur && guard++ < 1000) {
    parts.unshift(cur.name);
    cur = cur.parentId ? nodes[cur.parentId] : undefined;
  }
  return parts.join('/');
}

export function findByPath(nodes: Record<NodeId, FSNode>, path: string): FSNode | undefined {
  const parts = path.split('/').filter(Boolean);
  let parentId: NodeId | null = null;
  let found: FSNode | undefined;
  for (const part of parts) {
    found = childrenOf(nodes, parentId).find(
      (n) => n.name.toLowerCase() === part.toLowerCase(),
    );
    if (!found) return undefined;
    parentId = found.id;
  }
  return found;
}

export function isDescendant(
  nodes: Record<NodeId, FSNode>,
  ancestorId: NodeId,
  maybeDescendantId: NodeId,
): boolean {
  let cur = nodes[maybeDescendantId];
  let guard = 0;
  while (cur && guard++ < 1000) {
    if (cur.parentId === ancestorId) return true;
    cur = cur.parentId ? nodes[cur.parentId] : (undefined as never);
  }
  return false;
}

export function collectDescendants(nodes: Record<NodeId, FSNode>, id: NodeId): NodeId[] {
  const out: NodeId[] = [];
  const walk = (pid: NodeId) => {
    for (const child of childrenOf(nodes, pid)) {
      out.push(child.id);
      if (child.type === 'folder') walk(child.id);
    }
  };
  walk(id);
  return out;
}

function assertParentFolder(nodes: Record<NodeId, FSNode>, parentId: NodeId | null): void {
  if (parentId !== null) {
    const parent = nodes[parentId];
    if (!parent) throw new VfsError('Target folder no longer exists.');
    if (parent.type !== 'folder') throw new VfsError('Target is not a folder.');
  }
}

export function createFile(
  nodes: Record<NodeId, FSNode>,
  parentId: NodeId | null,
  name: string,
  content = '',
): { nodes: Record<NodeId, FSNode>; node: FileNode } {
  const err = validateName(name);
  if (err) throw new VfsError(err);
  assertParentFolder(nodes, parentId);
  const clean = name.trim();
  if (hasChildNamed(nodes, parentId, clean)) {
    throw new VfsError(`An item named "${clean}" already exists here.`);
  }
  const node: FileNode = { id: makeId('f'), type: 'file', name: clean, parentId, content };
  return { nodes: { ...nodes, [node.id]: node }, node };
}

export function createFolder(
  nodes: Record<NodeId, FSNode>,
  parentId: NodeId | null,
  name: string,
): { nodes: Record<NodeId, FSNode>; node: FolderNode } {
  const err = validateName(name);
  if (err) throw new VfsError(err);
  assertParentFolder(nodes, parentId);
  const clean = name.trim();
  if (hasChildNamed(nodes, parentId, clean)) {
    throw new VfsError(`An item named "${clean}" already exists here.`);
  }
  const node: FolderNode = { id: makeId('d'), type: 'folder', name: clean, parentId };
  return { nodes: { ...nodes, [node.id]: node }, node };
}

export function renameNode(
  nodes: Record<NodeId, FSNode>,
  id: NodeId,
  newName: string,
): Record<NodeId, FSNode> {
  const node = nodes[id];
  if (!node) throw new VfsError('Item no longer exists.');
  const err = validateName(newName);
  if (err) throw new VfsError(err);
  const clean = newName.trim();
  if (clean === node.name) return nodes;
  if (hasChildNamed(nodes, node.parentId, clean, id)) {
    throw new VfsError(`An item named "${clean}" already exists here.`);
  }
  return { ...nodes, [id]: { ...node, name: clean } };
}

export function moveNode(
  nodes: Record<NodeId, FSNode>,
  id: NodeId,
  newParentId: NodeId | null,
): Record<NodeId, FSNode> {
  const node = nodes[id];
  if (!node) throw new VfsError('Item no longer exists.');
  if (newParentId === node.parentId) return nodes;
  if (newParentId === id) throw new VfsError('Cannot move a folder into itself.');
  assertParentFolder(nodes, newParentId);
  if (newParentId && node.type === 'folder' && isDescendant(nodes, id, newParentId)) {
    throw new VfsError('Cannot move a folder into one of its own subfolders.');
  }
  if (hasChildNamed(nodes, newParentId, node.name)) {
    throw new VfsError(`An item named "${node.name}" already exists in the target folder.`);
  }
  return { ...nodes, [id]: { ...node, parentId: newParentId } };
}

export function deleteNode(
  nodes: Record<NodeId, FSNode>,
  id: NodeId,
): { nodes: Record<NodeId, FSNode>; removedIds: NodeId[] } {
  const node = nodes[id];
  if (!node) throw new VfsError('Item no longer exists.');
  const removedIds = [id, ...(node.type === 'folder' ? collectDescendants(nodes, id) : [])];
  const next = { ...nodes };
  for (const rid of removedIds) delete next[rid];
  return { nodes: next, removedIds };
}

/** Generate "name copy", "name copy 2", ... that is unique in the parent. */
export function uniqueCopyName(
  nodes: Record<NodeId, FSNode>,
  parentId: NodeId | null,
  name: string,
): string {
  const dot = name.lastIndexOf('.');
  const hasExt = dot > 0; // hidden files like ".env" keep whole name as base
  const base = hasExt ? name.slice(0, dot) : name;
  const ext = hasExt ? name.slice(dot) : '';
  let candidate = `${base} copy${ext}`;
  let i = 2;
  while (hasChildNamed(nodes, parentId, candidate)) {
    candidate = `${base} copy ${i}${ext}`;
    i += 1;
  }
  return candidate;
}

export function duplicateNode(
  nodes: Record<NodeId, FSNode>,
  id: NodeId,
): { nodes: Record<NodeId, FSNode>; newId: NodeId } {
  const node = nodes[id];
  if (!node) throw new VfsError('Item no longer exists.');
  let next = { ...nodes };
  const copyName = uniqueCopyName(nodes, node.parentId, node.name);
  if (node.type === 'file') {
    const created = createFile(next, node.parentId, copyName, node.content);
    return { nodes: created.nodes, newId: created.node.id };
  }
  const createdRoot = createFolder(next, node.parentId, copyName);
  next = createdRoot.nodes;
  const cloneChildren = (srcParent: NodeId, dstParent: NodeId) => {
    for (const child of childrenOf(nodes, srcParent)) {
      if (child.type === 'file') {
        next = createFile(next, dstParent, child.name, child.content).nodes;
      } else {
        const made = createFolder(next, dstParent, child.name);
        next = made.nodes;
        cloneChildren(child.id, made.node.id);
      }
    }
  };
  cloneChildren(id, createdRoot.node.id);
  return { nodes: next, newId: createdRoot.node.id };
}

/** List all files with their paths, sorted by path. */
export function allFiles(
  nodes: Record<NodeId, FSNode>,
): { id: NodeId; path: string; node: FileNode }[] {
  return Object.values(nodes)
    .filter((n): n is FileNode => n.type === 'file')
    .map((node) => ({ id: node.id, path: getPath(nodes, node.id), node }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * Create intermediate folders for a slash-separated path, returning the map
 * and the parent id for the final segment. Used by ZIP import.
 */
export function ensureFolderPath(
  nodes: Record<NodeId, FSNode>,
  segments: string[],
): { nodes: Record<NodeId, FSNode>; parentId: NodeId | null } {
  let cur = nodes;
  let parentId: NodeId | null = null;
  for (const seg of segments) {
    const existing: FSNode | undefined = childrenOf(cur, parentId).find(
      (n) => n.name.toLowerCase() === seg.toLowerCase(),
    );
    if (existing) {
      if (existing.type !== 'folder') {
        throw new VfsError(`Path conflict: "${seg}" exists as a file.`);
      }
      parentId = existing.id;
    } else {
      const made = createFolder(cur, parentId, seg);
      cur = made.nodes;
      parentId = made.node.id;
    }
  }
  return { nodes: cur, parentId };
}
