import { describe, expect, it } from 'vitest';
import type { FSNode, NodeId } from '../types';
import { createFile, createFolder } from './vfs';
import { buildSearchRegex, fuzzyScore, replaceInContent, searchProject } from './search';

function fixture(): Record<NodeId, FSNode> {
  let nodes: Record<NodeId, FSNode> = {};
  let r = createFile(nodes, null, 'a.js', 'const foo = 1;\nlet Foobar = foo + 1;\n');
  nodes = r.nodes;
  const d = createFolder(nodes, null, 'src');
  nodes = d.nodes;
  r = createFile(nodes, d.node.id, 'b.txt', 'foo\nbar foo baz\nno match here\n');
  nodes = r.nodes;
  return nodes;
}

const OPTS = { caseSensitive: false, wholeWord: false, regex: false };

describe('searchProject', () => {
  it('finds matches with line/column info, case-insensitive by default', () => {
    const results = searchProject(fixture(), 'foo', OPTS);
    expect(results.map((r) => r.path)).toEqual(['a.js', 'src/b.txt']);
    const a = results[0];
    expect(a.matches).toHaveLength(3); // foo, Foobar, foo
    expect(a.matches[0]).toMatchObject({ line: 1, column: 7 });
    expect(a.matches[1]).toMatchObject({ line: 2, column: 5 });
  });

  it('respects case sensitivity', () => {
    const results = searchProject(fixture(), 'Foo', { ...OPTS, caseSensitive: true });
    expect(results).toHaveLength(1);
    expect(results[0].matches).toHaveLength(1); // only Foobar
  });

  it('respects whole word', () => {
    const results = searchProject(fixture(), 'foo', { ...OPTS, wholeWord: true });
    const total = results.reduce((n, r) => n + r.matches.length, 0);
    expect(total).toBe(4); // excludes Foobar
  });

  it('supports regex mode and rejects invalid patterns', () => {
    const results = searchProject(fixture(), 'fo{2}', { ...OPTS, regex: true });
    expect(results.length).toBeGreaterThan(0);
    expect(buildSearchRegex('([', { ...OPTS, regex: true })).toBeNull();
    expect(searchProject(fixture(), '([', { ...OPTS, regex: true })).toEqual([]);
  });

  it('uses unsaved buffer contents when provided', () => {
    const nodes = fixture();
    const results = searchProject(nodes, 'UNSAVED', OPTS, () => 'has UNSAVED text');
    expect(results.length).toBe(2);
  });
});

describe('replaceInContent', () => {
  it('replaces plain text', () => {
    const { content, count } = replaceInContent('foo bar foo', 'foo', 'qux', OPTS);
    expect(content).toBe('qux bar qux');
    expect(count).toBe(2);
  });

  it('supports regex group references', () => {
    const { content } = replaceInContent('name: Ada', 'name: (\\w+)', 'user=$1', { ...OPTS, regex: true });
    expect(content).toBe('user=Ada');
  });
});

describe('fuzzyScore', () => {
  it('matches subsequences and ranks basename hits higher', () => {
    expect(fuzzyScore('mnjs', 'src/main.js')).toBeGreaterThanOrEqual(0);
    expect(fuzzyScore('zzz', 'src/main.js')).toBe(-1);
    const base = fuzzyScore('main', 'src/main.js');
    const scattered = fuzzyScore('main', 'may-in-cabin.txt');
    expect(base).toBeGreaterThan(scattered);
  });
});
