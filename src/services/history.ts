/**
 * Local version-history service ("source control lite").
 * Commits are full snapshots of the project's files stored with the project.
 * This is deliberately labelled local history — it is not Git.
 */
import type { Commit, CommitFile, FSNode, NodeId, ScmChange } from '../types';
import { allFiles, createFile, ensureFolderPath, makeId } from './vfs';

export function snapshotFiles(
  nodes: Record<NodeId, FSNode>,
  contentFor?: (fileId: NodeId, saved: string) => string,
): CommitFile[] {
  return allFiles(nodes).map(({ id, path, node }) => ({
    path,
    content: contentFor ? contentFor(id, node.content) : node.content,
  }));
}

export function lastCommit(commits: Commit[]): Commit | null {
  return commits.length > 0 ? commits[commits.length - 1] : null;
}

/**
 * Diff current files against the latest commit (or an empty baseline when no
 * commit exists yet — everything shows as added).
 */
export function computeChanges(
  nodes: Record<NodeId, FSNode>,
  commits: Commit[],
  contentFor?: (fileId: NodeId, saved: string) => string,
): ScmChange[] {
  const base = new Map<string, string>();
  const head = lastCommit(commits);
  if (head) for (const f of head.files) base.set(f.path, f.content);

  const changes: ScmChange[] = [];
  const seen = new Set<string>();
  for (const { id, path, node } of allFiles(nodes)) {
    seen.add(path);
    const content = contentFor ? contentFor(id, node.content) : node.content;
    if (!base.has(path)) {
      changes.push({ path, status: 'added', fileId: id });
    } else if (base.get(path) !== content) {
      changes.push({ path, status: 'modified', fileId: id });
    }
  }
  for (const path of base.keys()) {
    if (!seen.has(path)) changes.push({ path, status: 'deleted' });
  }
  return changes.sort((a, b) => a.path.localeCompare(b.path));
}

export function baseContentFor(commits: Commit[], path: string): string | null {
  const head = lastCommit(commits);
  if (!head) return null;
  const f = head.files.find((x) => x.path === path);
  return f ? f.content : null;
}

export function createCommit(message: string, files: CommitFile[]): Commit {
  return {
    id: makeId('c'),
    message: message.trim() || 'Untitled commit',
    timestamp: Date.now(),
    files: files.map((f) => ({ ...f })),
  };
}

/**
 * Build a fresh node map from a commit snapshot. Returns a brand-new tree;
 * the caller is responsible for reconciling open editors.
 */
export function nodesFromSnapshot(files: CommitFile[]): Record<NodeId, FSNode> {
  let nodes: Record<NodeId, FSNode> = {};
  for (const f of files) {
    const segments = f.path.split('/').filter(Boolean);
    const name = segments.pop();
    if (!name) continue;
    const ensured = ensureFolderPath(nodes, segments);
    nodes = ensured.nodes;
    nodes = createFile(nodes, ensured.parentId, name, f.content).nodes;
  }
  return nodes;
}
