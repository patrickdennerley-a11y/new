/** Search service: project-wide text search and replace. */
import type { FSNode, NodeId, SearchFileResult, SearchMatch, SearchOptions } from '../types';
import { allFiles } from './vfs';

const MAX_FILE_SIZE = 4 * 1024 * 1024; // skip pathological files
const MAX_MATCHES_PER_FILE = 500;

export function buildSearchRegex(query: string, options: SearchOptions): RegExp | null {
  if (!query) return null;
  let source = options.regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (options.wholeWord) source = `\\b(?:${source})\\b`;
  const flags = options.caseSensitive ? 'g' : 'gi';
  try {
    return new RegExp(source, flags);
  } catch {
    return null; // invalid user regex
  }
}

export function searchInContent(content: string, regex: RegExp): SearchMatch[] {
  const matches: SearchMatch[] = [];
  const lines = content.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(line)) !== null) {
      matches.push({
        line: i + 1,
        column: m.index + 1,
        length: Math.max(m[0].length, 1),
        lineText: line.length > 500 ? line.slice(0, 500) : line,
      });
      if (m[0].length === 0) regex.lastIndex += 1; // avoid infinite loop on empty match
      if (matches.length >= MAX_MATCHES_PER_FILE) return matches;
    }
  }
  return matches;
}

/**
 * Search across all files. `contentFor` lets the caller supply unsaved buffer
 * contents so search reflects what the user actually sees.
 */
export function searchProject(
  nodes: Record<NodeId, FSNode>,
  query: string,
  options: SearchOptions,
  contentFor?: (fileId: NodeId, saved: string) => string,
): SearchFileResult[] {
  const regex = buildSearchRegex(query, options);
  if (!regex) return [];
  const results: SearchFileResult[] = [];
  for (const { id, path, node } of allFiles(nodes)) {
    const content = contentFor ? contentFor(id, node.content) : node.content;
    if (content.length > MAX_FILE_SIZE) continue;
    const matches = searchInContent(content, regex);
    if (matches.length > 0) results.push({ fileId: id, path, matches });
  }
  return results;
}

export function replaceInContent(
  content: string,
  query: string,
  replacement: string,
  options: SearchOptions,
): { content: string; count: number } {
  const regex = buildSearchRegex(query, options);
  if (!regex) return { content, count: 0 };
  let count = 0;
  const next = content.replace(regex, (...args) => {
    count += 1;
    if (options.regex) {
      // Support $1..$9 group references when in regex mode.
      const groups = args.slice(1, -2) as string[];
      return replacement.replace(/\$(\d)/g, (_, d) => groups[Number(d) - 1] ?? '');
    }
    return replacement;
  });
  return { content: next, count };
}

/** Simple subsequence fuzzy matcher used by Quick Open. Returns score or -1. */
export function fuzzyScore(query: string, target: string): number {
  if (!query) return 0;
  const q = query.toLowerCase();
  const t = target.toLowerCase();
  let qi = 0;
  let score = 0;
  let streak = 0;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      qi += 1;
      streak += 1;
      score += 1 + streak * 2;
      // Bonus for matching at path-segment starts
      if (ti === 0 || t[ti - 1] === '/' || t[ti - 1] === '.' || t[ti - 1] === '-') score += 6;
    } else {
      streak = 0;
    }
  }
  if (qi < q.length) return -1;
  // Prefer shorter targets and basename matches
  score -= Math.floor(t.length / 8);
  const base = t.slice(t.lastIndexOf('/') + 1);
  if (base.includes(q)) score += 15;
  if (base.startsWith(q)) score += 10;
  return score;
}
