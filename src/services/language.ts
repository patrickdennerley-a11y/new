/** Filename → Monaco language id mapping, plus manual override support. */

const EXT_MAP: Record<string, string> = {
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'scss',
  less: 'less',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  json: 'json',
  md: 'markdown',
  markdown: 'markdown',
  py: 'python',
  txt: 'plaintext',
  xml: 'xml',
  svg: 'xml',
  yml: 'yaml',
  yaml: 'yaml',
  sh: 'shell',
  sql: 'sql',
};

export const LANGUAGE_CHOICES: { id: string; label: string }[] = [
  { id: 'plaintext', label: 'Plain Text' },
  { id: 'html', label: 'HTML' },
  { id: 'css', label: 'CSS' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'json', label: 'JSON' },
  { id: 'markdown', label: 'Markdown' },
  { id: 'python', label: 'Python' },
  { id: 'xml', label: 'XML' },
  { id: 'yaml', label: 'YAML' },
  { id: 'shell', label: 'Shell Script' },
  { id: 'sql', label: 'SQL' },
];

export function languageForFilename(name: string): string {
  const lower = name.toLowerCase();
  if (lower === 'dockerfile') return 'dockerfile';
  const dot = lower.lastIndexOf('.');
  if (dot < 0) return 'plaintext';
  return EXT_MAP[lower.slice(dot + 1)] ?? 'plaintext';
}

export function languageLabel(id: string): string {
  return LANGUAGE_CHOICES.find((l) => l.id === id)?.label ?? id;
}
