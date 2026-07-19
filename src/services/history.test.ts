import { describe, expect, it } from 'vitest';
import type { Commit, FSNode, NodeId } from '../types';
import { createFile, createFolder, deleteNode, allFiles } from './vfs';
import { computeChanges, createCommit, nodesFromSnapshot, snapshotFiles, baseContentFor } from './history';

function fixture(): Record<NodeId, FSNode> {
  let nodes: Record<NodeId, FSNode> = {};
  let r = createFile(nodes, null, 'index.html', '<h1>hi</h1>');
  nodes = r.nodes;
  const d = createFolder(nodes, null, 'src');
  nodes = d.nodes;
  r = createFile(nodes, d.node.id, 'main.js', 'let x = 1;');
  nodes = r.nodes;
  return nodes;
}

describe('local history', () => {
  it('reports everything as added before the first commit', () => {
    const changes = computeChanges(fixture(), []);
    expect(changes.map((c) => `${c.status}:${c.path}`)).toEqual([
      'added:index.html', 'added:src/main.js',
    ]);
  });

  it('detects modified, added and deleted files vs the last commit', () => {
    let nodes = fixture();
    const commits: Commit[] = [createCommit('first', snapshotFiles(nodes))];
    expect(computeChanges(nodes, commits)).toEqual([]);

    // modify main.js
    const main = Object.values(nodes).find((n) => n.name === 'main.js')!;
    nodes = { ...nodes, [main.id]: { ...main, type: 'file', content: 'let x = 2;' } as FSNode };
    // add a new file
    nodes = createFile(nodes, null, 'new.txt', 'n').nodes;
    // delete index.html
    const index = Object.values(nodes).find((n) => n.name === 'index.html')!;
    nodes = deleteNode(nodes, index.id).nodes;

    const changes = computeChanges(nodes, commits);
    expect(changes.map((c) => `${c.status}:${c.path}`)).toEqual([
      'deleted:index.html', 'added:new.txt', 'modified:src/main.js',
    ]);
  });

  it('creates commits and restores snapshots into a fresh node tree', () => {
    const nodes = fixture();
    const commit = createCommit('snapshot', snapshotFiles(nodes));
    expect(commit.files.map((f) => f.path)).toEqual(['index.html', 'src/main.js']);

    const restored = nodesFromSnapshot(commit.files);
    expect(allFiles(restored).map((f) => f.path)).toEqual(['index.html', 'src/main.js']);
    const main = allFiles(restored).find((f) => f.path === 'src/main.js')!;
    expect(main.node.content).toBe('let x = 1;');
    // No changes against the commit after restore.
    expect(computeChanges(restored, [commit])).toEqual([]);
  });

  it('uses unsaved buffers when computing changes', () => {
    const nodes = fixture();
    const commits = [createCommit('first', snapshotFiles(nodes))];
    const changes = computeChanges(nodes, commits, (_id, saved) => saved + '\n// edited');
    expect(changes.every((c) => c.status === 'modified')).toBe(true);
    expect(changes).toHaveLength(2);
  });

  it('baseContentFor returns the last committed content', () => {
    const nodes = fixture();
    const commits = [createCommit('first', snapshotFiles(nodes))];
    expect(baseContentFor(commits, 'src/main.js')).toBe('let x = 1;');
    expect(baseContentFor(commits, 'missing.js')).toBeNull();
    expect(baseContentFor([], 'src/main.js')).toBeNull();
  });
});
