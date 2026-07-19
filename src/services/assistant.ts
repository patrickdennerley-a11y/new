/**
 * Assistant service.
 *
 * Two modes:
 *  - Live mode: when the user configures an API key in Settings, requests go
 *    to the Anthropic Messages API via the official SDK (browser mode).
 *  - Demo mode: with no API configured, responses are generated locally by
 *    deterministic heuristics and are clearly labelled as such. No network
 *    request is made and no model output is faked.
 */
import Anthropic from '@anthropic-ai/sdk';
import type { AssistantConfig } from '../types';

export interface AssistantContext {
  path: string;
  language: string;
  /** The code being operated on (selection or whole file). */
  code: string;
  /** Whether `code` is a selection rather than the whole file. */
  isSelection: boolean;
}

export type AssistantAction =
  | 'explain'
  | 'fix'
  | 'refactor'
  | 'comment'
  | 'tests'
  | 'chat';

export interface AssistantReply {
  text: string;
  demo: boolean;
  /** Proposed replacement code, when the action produces an edit. */
  proposedCode?: string;
  /** For test generation: suggested new file path. */
  newFilePath?: string;
}

export function isConfigured(config: AssistantConfig): boolean {
  return Boolean(config.apiKey.trim());
}

/* ------------------------------------------------------------------ */
/* Demo mode: honest local heuristics                                  */
/* ------------------------------------------------------------------ */

const DEMO_NOTE =
  '**Demo mode** — no assistant API is configured, so this response was generated locally by simple heuristics, not by a language model. Configure an API key in Settings → Assistant for real responses.';

function detectFunctions(code: string): string[] {
  const names = new Set<string>();
  const patterns = [
    /function\s+([A-Za-z_$][\w$]*)/g,
    /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[\w$]+)\s*=>/g,
    /def\s+([A-Za-z_][\w]*)\s*\(/g,
    /class\s+([A-Za-z_$][\w$]*)/g,
  ];
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(code)) !== null) names.add(m[1]);
  }
  return [...names];
}

function demoExplain(ctx: AssistantContext): AssistantReply {
  const lines = ctx.code.split('\n');
  const fns = detectFunctions(ctx.code);
  const todos = (ctx.code.match(/TODO|FIXME/g) ?? []).length;
  const imports = lines.filter((l) => /^\s*(import|from|require\()/.test(l)).length;
  const parts = [
    `Here is a structural summary of ${ctx.isSelection ? 'the selection' : `\`${ctx.path}\``}:`,
    '',
    `- **Language:** ${ctx.language}`,
    `- **Size:** ${lines.length} lines, ${ctx.code.length} characters`,
    fns.length > 0
      ? `- **Functions / classes found:** ${fns.slice(0, 12).map((f) => `\`${f}\``).join(', ')}${fns.length > 12 ? '…' : ''}`
      : '- **Functions / classes found:** none detected',
    imports > 0 ? `- **Import statements:** ${imports}` : null,
    todos > 0 ? `- **TODO/FIXME markers:** ${todos}` : null,
    '',
    DEMO_NOTE,
  ].filter((p): p is string => p !== null);
  return { text: parts.join('\n'), demo: true };
}

function demoFix(ctx: AssistantContext): AssistantReply {
  // Honest, deterministic clean-up: trailing whitespace, missing final newline.
  let fixed = ctx.code
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/g, ''))
    .join('\n');
  if (!ctx.isSelection && fixed.length > 0 && !fixed.endsWith('\n')) fixed += '\n';
  const changed = fixed !== ctx.code;
  return {
    text: changed
      ? `Demo "fix" applied deterministic clean-ups only: removed trailing whitespace${ctx.isSelection ? '' : ' and ensured a final newline'}. Review the diff below.\n\n${DEMO_NOTE}`
      : `No deterministic clean-ups to apply — the code has no trailing whitespace${ctx.isSelection ? '' : ' and ends with a newline'}.\n\n${DEMO_NOTE}`,
    demo: true,
    proposedCode: changed ? fixed : undefined,
  };
}

function demoRefactor(ctx: AssistantContext): AssistantReply {
  if (ctx.language !== 'javascript' && ctx.language !== 'typescript') {
    return {
      text: `The demo refactor only knows one deterministic transform (\`var\` → \`let\`) and it applies to JavaScript/TypeScript only, so there is nothing it can safely do for ${ctx.language}.\n\n${DEMO_NOTE}`,
      demo: true,
    };
  }
  const refactored = ctx.code.replace(/\bvar\s+/g, 'let ');
  const count = (ctx.code.match(/\bvar\s+/g) ?? []).length;
  return {
    text:
      count > 0
        ? `Demo refactor replaced ${count} \`var\` declaration${count === 1 ? '' : 's'} with \`let\`. Review the diff below.\n\n${DEMO_NOTE}`
        : `The demo refactor's only transform is \`var\` → \`let\`, and no \`var\` declarations were found.\n\n${DEMO_NOTE}`,
    demo: true,
    proposedCode: count > 0 ? refactored : undefined,
  };
}

function commentPrefix(language: string): [string, string] {
  switch (language) {
    case 'html':
    case 'xml':
    case 'markdown':
      return ['<!-- ', ' -->'];
    case 'css':
      return ['/* ', ' */'];
    case 'python':
    case 'shell':
    case 'yaml':
      return ['# ', ''];
    default:
      return ['// ', ''];
  }
}

function demoComment(ctx: AssistantContext): AssistantReply {
  const [open, close] = commentPrefix(ctx.language);
  const fns = detectFunctions(ctx.code);
  const header = [
    `${open}${ctx.path}${close}`,
    `${open}Overview: ${ctx.code.split('\n').length} lines${fns.length > 0 ? `, defines ${fns.slice(0, 5).join(', ')}` : ''}${close}`,
    '',
  ].join('\n');
  return {
    text: `Demo "add comments" prepends a simple file header comment — it cannot write meaningful inline documentation without a model. Review the diff below.\n\n${DEMO_NOTE}`,
    demo: true,
    proposedCode: header + ctx.code,
  };
}

function demoTests(ctx: AssistantContext): AssistantReply {
  const fns = detectFunctions(ctx.code);
  const base = ctx.path.replace(/\.[^.]+$/, '');
  const isPy = ctx.language === 'python';
  const newFilePath = isPy ? `${base}_test.py` : `${base}.test.js`;
  let body: string;
  if (isPy) {
    body = [
      `# Test skeleton for ${ctx.path} (generated by Forge IDE demo mode)`,
      'import unittest',
      '',
      `class TestModule(unittest.TestCase):`,
      ...(fns.length > 0
        ? fns.slice(0, 8).map(
            (f) =>
              `    def test_${f}(self):\n        self.fail("TODO: write a real test for ${f}")\n`,
          )
        : ['    def test_module(self):\n        self.fail("TODO: write a real test")\n']),
      "if __name__ == '__main__':",
      '    unittest.main()',
      '',
    ].join('\n');
  } else {
    body = [
      `// Test skeleton for ${ctx.path} (generated by Forge IDE demo mode)`,
      `describe('${ctx.path}', () => {`,
      ...(fns.length > 0
        ? fns.slice(0, 8).map(
            (f) => `  it('${f} works as expected', () => {\n    throw new Error('TODO: write a real test for ${f}');\n  });\n`,
          )
        : [`  it('works as expected', () => {\n    throw new Error('TODO: write a real test');\n  });\n`]),
      '});',
      '',
    ].join('\n');
  }
  return {
    text: `Demo test generation produced a skeleton with ${fns.length > 0 ? `one placeholder case per detected function (${fns.slice(0, 8).join(', ')})` : 'a single placeholder case'} — the assertions are intentionally failing TODOs, not real tests. Accept to create \`${newFilePath}\`.\n\n${DEMO_NOTE}`,
    demo: true,
    proposedCode: body,
    newFilePath,
  };
}

function demoChat(message: string): AssistantReply {
  return {
    text: `I received your message (${message.length} characters), but no assistant API is configured, so I cannot generate a real answer. The quick actions (Explain, Fix, Refactor, Comment, Tests) work in demo mode with simple local heuristics.\n\n${DEMO_NOTE}`,
    demo: true,
  };
}

/* ------------------------------------------------------------------ */
/* Live mode: Anthropic Messages API                                   */
/* ------------------------------------------------------------------ */

const ACTION_PROMPTS: Record<Exclude<AssistantAction, 'chat'>, string> = {
  explain:
    'Explain the following code clearly and concisely. Cover what it does, how it works, and anything notable or risky.',
  fix:
    'Fix any bugs or problems in the following code. Reply with a one-paragraph summary of what you changed, then the complete corrected code in a single fenced code block. Output the full code, not a fragment.',
  refactor:
    'Refactor the following code to improve clarity and structure without changing behavior. Reply with a one-paragraph summary, then the complete refactored code in a single fenced code block. Output the full code, not a fragment.',
  comment:
    'Add helpful comments/documentation to the following code without changing its behavior. Reply with a one-sentence summary, then the complete commented code in a single fenced code block. Output the full code, not a fragment.',
  tests:
    'Write meaningful unit tests for the following code. Reply with a one-paragraph summary, then the complete test file in a single fenced code block.',
};

function extractCodeBlock(text: string): { code: string | null; prose: string } {
  const match = text.match(/```[\w-]*\n([\s\S]*?)```/);
  if (!match) return { code: null, prose: text };
  const prose = (text.slice(0, match.index) + text.slice((match.index ?? 0) + match[0].length)).trim();
  return { code: match[1], prose };
}

function supportsAdaptiveThinking(model: string): boolean {
  return /fable|mythos|opus-4-[678]|sonnet-5|sonnet-4-6/.test(model);
}

export async function callAssistantApi(
  config: AssistantConfig,
  action: AssistantAction,
  message: string,
  ctx: AssistantContext | null,
): Promise<AssistantReply> {
  const client = new Anthropic({
    apiKey: config.apiKey,
    baseURL: config.baseUrl.trim() || undefined,
    dangerouslyAllowBrowser: true,
  });
  const model = config.model.trim() || 'claude-opus-4-8';

  let prompt: string;
  if (action === 'chat') {
    prompt = ctx
      ? `${message}\n\nAttached ${ctx.isSelection ? 'selection' : 'file'} \`${ctx.path}\` (${ctx.language}):\n\`\`\`${ctx.language}\n${ctx.code}\n\`\`\``
      : message;
  } else {
    if (!ctx) throw new Error('No code context for this action.');
    prompt = `${ACTION_PROMPTS[action]}\n\nFile: \`${ctx.path}\` (${ctx.language})${ctx.isSelection ? ' — the code below is a selection from the file' : ''}:\n\`\`\`${ctx.language}\n${ctx.code}\n\`\`\``;
  }

  const response = await client.messages.create({
    model,
    max_tokens: 16000,
    ...(supportsAdaptiveThinking(model) ? { thinking: { type: 'adaptive' as const } } : {}),
    system:
      'You are the coding assistant inside Forge IDE, a browser-based code editor. Be concise and precise. When asked to produce modified code, always output the complete result in one fenced code block.',
    messages: [{ role: 'user', content: prompt }],
  });

  if (response.stop_reason === 'refusal') {
    return {
      text: 'The model declined this request (stop_reason: refusal). Try rephrasing, or use a different model in Settings → Assistant.',
      demo: false,
    };
  }

  const text = response.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim();

  if (action === 'explain' || action === 'chat') return { text, demo: false };

  const { code, prose } = extractCodeBlock(text);
  if (!code) return { text, demo: false };
  const reply: AssistantReply = {
    text: prose || 'Proposed change below.',
    demo: false,
    proposedCode: code.replace(/\n$/, ctx && ctx.code.endsWith('\n') ? '\n' : ''),
  };
  if (action === 'tests' && ctx) {
    const base = ctx.path.replace(/\.[^.]+$/, '');
    reply.newFilePath = ctx.language === 'python' ? `${base}_test.py` : `${base}.test.js`;
  }
  return reply;
}

/* ------------------------------------------------------------------ */
/* Entry point                                                         */
/* ------------------------------------------------------------------ */

export async function runAssistant(
  config: AssistantConfig,
  action: AssistantAction,
  message: string,
  ctx: AssistantContext | null,
): Promise<AssistantReply> {
  if (isConfigured(config)) {
    return callAssistantApi(config, action, message, ctx);
  }
  switch (action) {
    case 'explain':
      if (!ctx) return demoChat(message);
      return demoExplain(ctx);
    case 'fix':
      if (!ctx) return demoChat(message);
      return demoFix(ctx);
    case 'refactor':
      if (!ctx) return demoChat(message);
      return demoRefactor(ctx);
    case 'comment':
      if (!ctx) return demoChat(message);
      return demoComment(ctx);
    case 'tests':
      if (!ctx) return demoChat(message);
      return demoTests(ctx);
    case 'chat':
      return demoChat(message);
  }
}
