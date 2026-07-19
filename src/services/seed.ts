/** Seed example project created on first launch (and for new projects). */
import type { Project } from '../types';
import { createFile, createFolder, makeId } from './vfs';

const INDEX_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Forge Playground</title>
    <link rel="stylesheet" href="src/styles.css" />
  </head>
  <body>
    <main class="card">
      <h1>Forge Playground</h1>
      <p>Edit <code>src/main.js</code> and press <strong>Run</strong> to see changes.</p>
      <button id="counter">Clicked 0 times</button>
      <p class="hint">Console output appears in the Debug Console panel of the IDE.</p>
    </main>
    <script src="src/main.js"></script>
  </body>
</html>
`;

const MAIN_JS = `// Forge Playground entry script
let count = 0;
const button = document.getElementById('counter');

button.addEventListener('click', () => {
  count += 1;
  button.textContent = \`Clicked \${count} times\`;
  console.log('Button clicked', count, 'time(s)');
});

console.info('Playground loaded at', new Date().toLocaleTimeString());
`;

const STYLES_CSS = `:root {
  color-scheme: dark;
  font-family: system-ui, sans-serif;
}

body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: linear-gradient(160deg, #10141c, #1c2431);
  color: #e6e9ef;
}

.card {
  padding: 2rem 2.5rem;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.09);
  text-align: center;
  max-width: 26rem;
}

button {
  font: inherit;
  padding: 0.5rem 1.25rem;
  border-radius: 8px;
  border: 1px solid #e8833a;
  background: #b85c1f;
  color: white;
  cursor: pointer;
}

button:hover {
  background: #d16d27;
}

.hint {
  font-size: 0.8rem;
  opacity: 0.6;
}
`;

const README_MD = `# Forge Playground

A tiny example web project seeded by **Forge IDE**.

## Files

- \`index.html\` — page markup
- \`src/main.js\` — click counter logic
- \`src/styles.css\` — styling

## Try it

1. Press **Run** (or ⌘/Ctrl+Shift+B) to build and open the preview.
2. Click the button and watch the Debug Console.
3. Edit any file and run again — or enable auto-refresh in Settings.
`;

export function createSeedProject(name = 'forge-playground'): Project {
  let nodes = {};
  let r = createFile(nodes, null, 'index.html', INDEX_HTML);
  nodes = r.nodes;
  const folder = createFolder(nodes, null, 'src');
  nodes = folder.nodes;
  r = createFile(nodes, folder.node.id, 'main.js', MAIN_JS);
  nodes = r.nodes;
  r = createFile(nodes, folder.node.id, 'styles.css', STYLES_CSS);
  nodes = r.nodes;
  r = createFile(nodes, null, 'README.md', README_MD);
  nodes = r.nodes;
  const now = Date.now();
  return {
    id: makeId('p'),
    name,
    nodes,
    commits: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createEmptyProject(name: string): Project {
  const now = Date.now();
  return { id: makeId('p'), name, nodes: {}, commits: [], createdAt: now, updatedAt: now };
}
