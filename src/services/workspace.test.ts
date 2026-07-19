import { describe, expect, it } from 'vitest';
import type { PersistedWorkspace } from '../types';
import { validateWorkspace } from './storage';
import { createSeedProject } from './seed';
import { buildPreview, findEntryHtml } from './preview';
import { allFiles } from './vfs';

describe('workspace serialization', () => {
  it('a serialized seed workspace round-trips through JSON and validates', () => {
    const project = createSeedProject();
    const workspace: PersistedWorkspace = {
      version: 1,
      activeProjectId: project.id,
      projects: [project],
      buffers: { [`${project.id}:some-file`]: 'unsaved text' },
      ui: { expandedFolders: { [project.id]: [] } },
    };
    const roundTripped = JSON.parse(JSON.stringify(workspace));
    expect(validateWorkspace(roundTripped)).toBe(true);
    expect(roundTripped.projects[0].name).toBe(project.name);
    expect(allFiles(roundTripped.projects[0].nodes).map((f) => f.path)).toEqual(
      allFiles(project.nodes).map((f) => f.path),
    );
  });

  it('rejects corrupted workspace payloads instead of crashing', () => {
    expect(validateWorkspace(null)).toBe(false);
    expect(validateWorkspace('garbage')).toBe(false);
    expect(validateWorkspace({ version: 1 })).toBe(false);
    expect(validateWorkspace({ version: 1, projects: [{}], buffers: {} })).toBe(false);
    expect(
      validateWorkspace({
        version: 1,
        activeProjectId: null,
        projects: [{ id: 'p', name: 'x', nodes: { a: { id: 'a', type: 'weird', name: 'n' } }, commits: [] }],
        buffers: {},
      }),
    ).toBe(false);
  });
});

describe('seed project', () => {
  it('contains the documented example files', () => {
    const project = createSeedProject();
    const paths = allFiles(project.nodes).map((f) => f.path);
    expect([...paths].sort()).toEqual(['README.md', 'index.html', 'src/main.js', 'src/styles.css'].sort());
  });
});

describe('preview builder', () => {
  it('inlines local css/js into the entry html with a console bridge', () => {
    const project = createSeedProject();
    const result = buildPreview(project.nodes);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entryPath).toBe('index.html');
    expect(result.inlined.sort()).toEqual(['src/main.js', 'src/styles.css']);
    expect(result.html).toContain('__forgePreview');
    expect(result.html).toContain('sourceURL=src/main.js');
    expect(result.html).not.toContain('src="src/main.js"');
    expect(result.missing).toEqual([]);
  });

  it('reports missing referenced assets', () => {
    const project = createSeedProject();
    // Remove styles.css so the <link> dangles.
    const styles = Object.values(project.nodes).find((n) => n.name === 'styles.css')!;
    const nodes = { ...project.nodes };
    delete nodes[styles.id];
    const result = buildPreview(nodes);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.missing).toEqual(['src/styles.css']);
  });

  it('fails honestly when there is no HTML entry', () => {
    expect(findEntryHtml({})).toBeNull();
    const result = buildPreview({});
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toMatch(/No HTML file/i);
  });

  it('uses unsaved buffer contents when provided', () => {
    const project = createSeedProject();
    const result = buildPreview(project.nodes, (_id, saved) =>
      saved.replace('Forge Playground', 'Buffered Title'),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.html).toContain('Buffered Title');
  });
});
