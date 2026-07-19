import { describe, expect, it } from 'vitest';
import type { FSNode, NodeId } from '../types';
import {
  createFile, createFolder, deleteNode, duplicateNode, findByPath, getPath,
  moveNode, renameNode, validateName, allFiles, ensureFolderPath, VfsError,
} from './vfs';

function fixture(): { nodes: Record<NodeId, FSNode>; ids: Record<string, string> } {
  let nodes: Record<NodeId, FSNode> = {};
  const ids: Record<string, string> = {};
  let r = createFile(nodes, null, 'index.html', '<html></html>');
  nodes = r.nodes; ids.index = r.node.id;
  const d = createFolder(nodes, null, 'src');
  nodes = d.nodes; ids.src = d.node.id;
  r = createFile(nodes, ids.src, 'main.js', 'console.log(1)');
  nodes = r.nodes; ids.main = r.node.id;
  r = createFile(nodes, ids.src, 'styles.css', 'body{}');
  nodes = r.nodes; ids.styles = r.node.id;
  const d2 = createFolder(nodes, ids.src, 'lib');
  nodes = d2.nodes; ids.lib = d2.node.id;
  r = createFile(nodes, ids.lib, 'util.js', 'export {}');
  nodes = r.nodes; ids.util = r.node.id;
  return { nodes, ids };
}

describe('vfs create', () => {
  it('creates files and folders with paths', () => {
    const { nodes, ids } = fixture();
    expect(getPath(nodes, ids.main)).toBe('src/main.js');
    expect(getPath(nodes, ids.util)).toBe('src/lib/util.js');
    expect(allFiles(nodes).map((f) => f.path)).toEqual([
      'index.html', 'src/lib/util.js', 'src/main.js', 'src/styles.css',
    ]);
  });

  it('rejects duplicate names in the same directory (case-insensitive)', () => {
    const { nodes, ids } = fixture();
    expect(() => createFile(nodes, ids.src, 'MAIN.js', '')).toThrow(VfsError);
    expect(() => createFolder(nodes, null, 'SRC')).toThrow(VfsError);
  });

  it('rejects invalid names', () => {
    expect(validateName('')).not.toBeNull();
    expect(validateName('  ')).not.toBeNull();
    expect(validateName('a/b')).not.toBeNull();
    expect(validateName('a:b')).not.toBeNull();
    expect(validateName('..')).not.toBeNull();
    expect(validateName('good-name.txt')).toBeNull();
    const { nodes } = fixture();
    expect(() => createFile(nodes, null, 'bad/name.js', '')).toThrow(VfsError);
  });

  it('rejects creating under a file or a missing parent', () => {
    const { nodes, ids } = fixture();
    expect(() => createFile(nodes, ids.main, 'x.js', '')).toThrow(VfsError);
    expect(() => createFile(nodes, 'nope', 'x.js', '')).toThrow(VfsError);
  });
});

describe('vfs rename', () => {
  it('renames and preserves children', () => {
    const { nodes, ids } = fixture();
    const next = renameNode(nodes, ids.src, 'source');
    expect(getPath(next, ids.util)).toBe('source/lib/util.js');
  });

  it('prevents rename collisions', () => {
    const { nodes, ids } = fixture();
    expect(() => renameNode(nodes, ids.styles, 'main.js')).toThrow(VfsError);
  });
});

describe('vfs move', () => {
  it('moves a file into a folder', () => {
    const { nodes, ids } = fixture();
    const next = moveNode(nodes, ids.index, ids.src);
    expect(getPath(next, ids.index)).toBe('src/index.html');
  });

  it('prevents moving a folder into itself or a descendant', () => {
    const { nodes, ids } = fixture();
    expect(() => moveNode(nodes, ids.src, ids.src)).toThrow(VfsError);
    expect(() => moveNode(nodes, ids.src, ids.lib)).toThrow(VfsError);
  });

  it('prevents move name collisions', () => {
    let { nodes, ids } = fixture();
    const r = createFile(nodes, null, 'main.js', 'root main');
    nodes = r.nodes;
    expect(() => moveNode(nodes, r.node.id, ids.src)).toThrow(VfsError);
  });
});

describe('vfs delete', () => {
  it('deletes a folder recursively', () => {
    const { nodes, ids } = fixture();
    const { nodes: next, removedIds } = deleteNode(nodes, ids.src);
    expect(removedIds).toContain(ids.main);
    expect(removedIds).toContain(ids.util);
    expect(next[ids.src]).toBeUndefined();
    expect(next[ids.util]).toBeUndefined();
    expect(next[ids.index]).toBeDefined();
  });
});

describe('vfs duplicate', () => {
  it('duplicates a file with a unique name', () => {
    const { nodes, ids } = fixture();
    const { nodes: next, newId } = duplicateNode(nodes, ids.main);
    expect(next[newId].name).toBe('main copy.js');
    const again = duplicateNode(next, ids.main);
    expect(again.nodes[again.newId].name).toBe('main copy 2.js');
  });

  it('duplicates a folder deeply', () => {
    const { nodes, ids } = fixture();
    const { nodes: next, newId } = duplicateNode(nodes, ids.src);
    expect(next[newId].name).toBe('src copy');
    const paths = allFiles(next).map((f) => f.path);
    expect(paths).toContain('src copy/main.js');
    expect(paths).toContain('src copy/lib/util.js');
    // Originals intact
    expect(paths).toContain('src/main.js');
  });
});

describe('vfs path helpers', () => {
  it('findByPath resolves nested paths', () => {
    const { nodes, ids } = fixture();
    expect(findByPath(nodes, 'src/lib/util.js')?.id).toBe(ids.util);
    expect(findByPath(nodes, 'src/nope.js')).toBeUndefined();
  });

  it('ensureFolderPath creates intermediate folders once', () => {
    let nodes: Record<NodeId, FSNode> = {};
    const a = ensureFolderPath(nodes, ['a', 'b', 'c']);
    nodes = a.nodes;
    const b = ensureFolderPath(nodes, ['a', 'b', 'c']);
    expect(Object.keys(b.nodes).length).toBe(Object.keys(nodes).length);
    expect(b.parentId).toBe(a.parentId);
  });
});
