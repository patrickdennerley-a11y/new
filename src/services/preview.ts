/**
 * Preview runtime: assembles the project's HTML/CSS/JS into a single
 * self-contained document rendered in a sandboxed iframe. Local stylesheet
 * and script references are inlined; a console bridge forwards console
 * output and runtime errors back to the IDE.
 */
import type { FSNode, NodeId } from '../types';
import { allFiles } from './vfs';

export interface PreviewBuild {
  ok: true;
  html: string;
  entryPath: string;
  missing: string[];
  inlined: string[];
}

export interface PreviewFailure {
  ok: false;
  reason: string;
}

export type PreviewResult = PreviewBuild | PreviewFailure;

function resolveRelative(baseDir: string, href: string): string | null {
  if (/^(?:[a-z]+:)?\/\//i.test(href) || href.startsWith('data:') || href.startsWith('#')) {
    return null; // external URL / anchor — leave untouched
  }
  const parts = href.startsWith('/') ? [] : baseDir.split('/').filter(Boolean);
  for (const seg of href.replace(/^\.\//, '').split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (parts.length === 0) return null;
      parts.pop();
    } else {
      parts.push(seg);
    }
  }
  return parts.join('/');
}

const CONSOLE_BRIDGE = `<script>
(function () {
  function serialize(value, depth) {
    depth = depth || 0;
    try {
      if (value === undefined) return 'undefined';
      if (value === null) return 'null';
      if (typeof value === 'string') return value;
      if (typeof value === 'function') return '[function ' + (value.name || 'anonymous') + ']';
      if (value instanceof Error) return value.name + ': ' + value.message + (value.stack ? '\\n' + value.stack : '');
      if (typeof value === 'object') {
        if (depth > 2) return Object.prototype.toString.call(value);
        return JSON.stringify(value, function (k, v) {
          if (typeof v === 'function') return '[function]';
          if (v instanceof Node) return '[' + v.nodeName + ']';
          return v;
        }, 2);
      }
      return String(value);
    } catch (e) {
      return Object.prototype.toString.call(value);
    }
  }
  function post(payload) {
    try { parent.postMessage(Object.assign({ __forgePreview: true }, payload), '*'); } catch (e) {}
  }
  ['log', 'info', 'warn', 'error', 'debug'].forEach(function (level) {
    var original = console[level];
    console[level] = function () {
      var args = Array.prototype.slice.call(arguments);
      post({ type: 'console', level: level, text: args.map(function (a) { return serialize(a); }).join(' ') });
      return original.apply(console, arguments);
    };
  });
  window.addEventListener('error', function (event) {
    var src = event.filename || '';
    src = src.replace(/^[a-z]+:\\/\\/[^/]*\\//, '');
    post({
      type: 'runtime-error',
      text: event.message,
      source: src ? src + ':' + event.lineno + (event.colno ? ':' + event.colno : '') : undefined
    });
  });
  window.addEventListener('unhandledrejection', function (event) {
    post({ type: 'runtime-error', text: 'Unhandled promise rejection: ' + serialize(event.reason) });
  });
  post({ type: 'ready' });
})();
</script>`;

/** Choose the entry HTML file: root index.html, any index.html, else first .html. */
export function findEntryHtml(
  nodes: Record<NodeId, FSNode>,
): { id: NodeId; path: string; content: string } | null {
  const files = allFiles(nodes);
  const htmls = files.filter((f) => f.path.toLowerCase().endsWith('.html'));
  if (htmls.length === 0) return null;
  const rootIndex = htmls.find((f) => f.path.toLowerCase() === 'index.html');
  const anyIndex = htmls.find((f) => f.path.toLowerCase().endsWith('/index.html'));
  const chosen = rootIndex ?? anyIndex ?? htmls[0];
  return { id: chosen.id, path: chosen.path, content: chosen.node.content };
}

export function buildPreview(
  nodes: Record<NodeId, FSNode>,
  contentFor?: (fileId: NodeId, saved: string) => string,
): PreviewResult {
  const files = allFiles(nodes);
  const entry = findEntryHtml(nodes);
  if (!entry) {
    const hasPython = files.some((f) => f.path.endsWith('.py'));
    if (hasPython) {
      return {
        ok: false,
        reason:
          'This project has no HTML entry point. Python files were found, but Forge IDE does not bundle a Python runtime (such as Pyodide), so Python cannot be executed here. Add an index.html to run a web preview.',
      };
    }
    return {
      ok: false,
      reason:
        'No HTML file found. The preview runs browser projects: add an index.html (plus CSS/JS) and run again.',
    };
  }

  const byPath = new Map<string, { id: NodeId; content: string }>();
  for (const f of files) {
    byPath.set(f.path.toLowerCase(), {
      id: f.id,
      content: contentFor ? contentFor(f.id, f.node.content) : f.node.content,
    });
  }

  const entryContent = contentFor
    ? contentFor(entry.id, entry.content)
    : entry.content;
  const baseDir = entry.path.includes('/') ? entry.path.slice(0, entry.path.lastIndexOf('/')) : '';
  const missing: string[] = [];
  const inlined: string[] = [];

  let html = entryContent;

  // Inline stylesheets: <link ... href="..." ...> with rel containing stylesheet.
  html = html.replace(/<link\b[^>]*>/gi, (tag) => {
    if (!/rel\s*=\s*["']?[^"'>]*stylesheet/i.test(tag)) return tag;
    const hrefMatch = tag.match(/href\s*=\s*["']([^"']+)["']/i);
    if (!hrefMatch) return tag;
    const resolved = resolveRelative(baseDir, hrefMatch[1]);
    if (resolved === null) return tag; // external
    const file = byPath.get(resolved.toLowerCase());
    if (!file) {
      missing.push(hrefMatch[1]);
      return `<!-- Forge IDE: stylesheet not found: ${hrefMatch[1]} -->`;
    }
    inlined.push(resolved);
    return `<style data-forge-src="${resolved}">\n${file.content}\n</style>`;
  });

  // Inline scripts: <script src="..."></script>
  html = html.replace(
    /<script\b([^>]*)\bsrc\s*=\s*["']([^"']+)["']([^>]*)>\s*<\/script>/gi,
    (tag, pre: string, src: string, post: string) => {
      const resolved = resolveRelative(baseDir, src);
      if (resolved === null) return tag; // external
      const file = byPath.get(resolved.toLowerCase());
      if (!file) {
        missing.push(src);
        return `<script>console.error(${JSON.stringify(`Forge IDE: script not found: ${src}`)});</script>`;
      }
      inlined.push(resolved);
      const attrs = `${pre} ${post}`.replace(/\s+/g, ' ').trim();
      const attrStr = attrs ? ` ${attrs}` : '';
      const body = `${file.content}\n//# sourceURL=${resolved}`;
      return `<script${attrStr}>\n${body}\n</script>`;
    },
  );

  // Inject the console bridge as early as possible.
  if (/<head[^>]*>/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, (m) => `${m}\n${CONSOLE_BRIDGE}`);
  } else {
    html = CONSOLE_BRIDGE + html;
  }

  return { ok: true, html, entryPath: entry.path, missing, inlined };
}
