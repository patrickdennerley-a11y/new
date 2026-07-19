# Forge IDE

A complete, browser-based IDE. Projects live entirely in your browser (IndexedDB) — no server, no account, nothing uploaded.

![stack](https://img.shields.io/badge/stack-React%20%2B%20TypeScript%20%2B%20Vite%20%2B%20Monaco-orange)

## Running

```sh
npm install
npm run dev        # start at http://localhost:5173
npm test           # unit tests (vitest)
npm run build      # production build (tsc + vite) → dist/
npm run preview    # serve the production build
```

## What it does

- **Workspace** — multiple projects, nested files/folders; create, rename, move (drag & drop), duplicate, delete with confirmation; duplicate-name and invalid-name protection; ZIP export; ZIP/folder import; seeded example web project on first launch; full state (including **unsaved buffers**) restored after refresh.
- **Editor** — Monaco (bundled, no CDN): tabs, split editor (right/down), syntax highlighting, line numbers, bracket matching, code folding, find/replace, minimap, unsaved indicators, per-file cursor/scroll preservation, manual language override, large-file degradation, format document.
- **Languages** — HTML, CSS, JavaScript, TypeScript, JSON, Markdown, Python, XML, YAML, shell, SQL, plain text (auto-detected from filename).
- **Search** — project-wide search with case/whole-word/regex toggles, replace in file and across files, click-through to file + line. Quick open (`Ctrl/⌘+P`), command palette (`Ctrl/⌘+Shift+P`), go to line (`Ctrl/⌘+G`).
- **Run & preview** — assembles the project's HTML with local CSS/JS inlined (with `sourceURL` tagging) into a sandboxed iframe, side-by-side or as an editor tab, with reload / open-in-new-window; captures `console.*` and runtime errors (with `file:line` where the browser provides it) into the Debug Console; optional auto-refresh. Python and other server-side runtimes are **not** executed — the IDE says so instead of pretending.
- **Terminal** — clearly-labelled *virtual* shell over the workspace: `help clear pwd ls cd cat touch mkdir rm echo open run`, with ↑/↓ history. System commands (npm, git, …) are refused honestly, never simulated.
- **Source control** — *local version history* (explicitly not Git): change detection (added/modified/deleted), staging, commit messages, snapshot browsing, Monaco diff views, restore with an automatic safety snapshot.
- **Assistant** — chat panel with Explain / Fix / Refactor / Comment / Generate-tests quick actions, attach active file or selection, proposed edits shown as a diff requiring explicit Accept/Reject. With no API key it runs in a clearly-labelled **demo mode** (deterministic local heuristics, honestly described). Configure an Anthropic API key in Settings to get real model responses via the official SDK (`claude-opus-4-8` by default), sent directly from your browser.
- **Settings** — three themes (Forge Dark, Midnight, Light), font size/family, tab size, word wrap, minimap, auto-save, auto-refresh preview, format-on-save, assistant API config, reset workspace. Applied instantly, persisted in localStorage.
- **Shortcuts** — the common set on both Ctrl and ⌘ layouts, plus a searchable reference (`Ctrl/⌘+K Ctrl/⌘+S`).

## Architecture

```
src/
├── types/            Shared TypeScript types (files, projects, tabs, commits, settings…)
├── services/         Pure logic, no React:
│   ├── vfs.ts          virtual file system (immutable ops + validation)
│   ├── storage.ts      IndexedDB persistence w/ corruption backup + quota handling
│   ├── search.ts       project search / replace / fuzzy matching
│   ├── history.ts      local version history (snapshots, change detection, restore)
│   ├── preview.ts      preview assembly + console bridge injection
│   ├── terminal.ts     virtual shell interpreter
│   ├── assistant.ts    demo-mode heuristics + Anthropic Messages API client
│   ├── zip.ts          ZIP export/import (JSZip) with validation
│   ├── language.ts     filename → language mapping
│   └── monacoSetup.ts  bundled Monaco, workers, themes, markers → Problems
├── stores/           Zustand stores (workspace, editor, settings, ui, preview, console, assistant)
├── app/
│   ├── actions.ts      orchestration between stores and services
│   └── commands.ts     command registry + keybindings (single source for palette/menus/keys)
└── components/       React UI (top bar, activity bar, sidebars, editor area, panels, dialogs)
```

Unit tests (vitest, 34 tests) cover the VFS operations and invalid-operation guards, search/replace, local history commit/restore, workspace serialization/validation, and the preview builder.

## Genuine limitations

- Files are text-only; binary files are skipped on import.
- The terminal is virtual — there is no shell, package manager, or Node/Python runtime.
- "Source control" is local snapshot history in browser storage, not Git.
- Preview supports browser projects (HTML/CSS/JS). Python and other server-side code is not executed (no Pyodide bundled).
- No extension marketplace; the Extensions view documents the built-ins.
- Assistant demo mode uses simple deterministic transforms and says so; real responses require an API key.
