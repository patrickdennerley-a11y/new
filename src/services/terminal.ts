/**
 * Forge virtual shell: a small command interpreter over the virtual
 * file system. It is clearly labelled as virtual — it does not execute
 * system commands, and it never pretends to.
 */
import type { FSNode, NodeId } from '../types';
import * as vfs from '../services/vfs';
import { VfsError } from '../services/vfs';

export interface TerminalIo {
  getNodes: () => Record<NodeId, FSNode>;
  setNodes: (nodes: Record<NodeId, FSNode>) => void;
  openFile: (fileId: NodeId) => void;
  runProject: () => void;
  projectName: () => string;
}

export interface TerminalResult {
  output: string[];
  isError?: boolean;
  clear?: boolean;
}

const HELP = `Forge virtual shell — commands operate on the in-browser workspace only.
  help              Show this help
  clear             Clear the terminal
  pwd               Print current directory
  ls [path]         List directory contents
  cd <path>         Change directory (.. to go up, / for root)
  cat <file>        Print file contents
  touch <file>      Create an empty file
  mkdir <folder>    Create a folder
  rm <path>         Delete a file or folder (with its contents)
  echo <text>       Print text; "echo text > file" writes the file
  open <file>       Open a file in the editor
  run               Build and open the web preview
Note: this is not a system shell. Package managers, git, node, python
and other system commands are not available here.`;

const KNOWN_SYSTEM_COMMANDS = new Set([
  'npm', 'npx', 'yarn', 'pnpm', 'node', 'python', 'python3', 'pip', 'pip3',
  'git', 'sh', 'bash', 'zsh', 'curl', 'wget', 'make', 'cargo', 'go', 'java',
  'sudo', 'apt', 'brew', 'code', 'vim', 'nano', 'grep', 'find',
]);

export class VirtualTerminal {
  private cwdId: NodeId | null = null; // null = project root
  private io: TerminalIo;

  constructor(io: TerminalIo) {
    this.io = io;
  }

  /** Re-validate cwd (it may have been deleted). */
  private nodes(): Record<NodeId, FSNode> {
    const nodes = this.io.getNodes();
    if (this.cwdId && !nodes[this.cwdId]) this.cwdId = null;
    return nodes;
  }

  cwdPath(): string {
    const nodes = this.nodes();
    return this.cwdId ? `/${vfs.getPath(nodes, this.cwdId)}` : '/';
  }

  prompt(): string {
    return `${this.io.projectName()}:${this.cwdPath()}$`;
  }

  private resolve(nodes: Record<NodeId, FSNode>, arg: string): { id: NodeId | null; found: boolean } {
    if (arg === '/' || arg === '') return { id: null, found: true };
    let baseId: NodeId | null = arg.startsWith('/') ? null : this.cwdId;
    const segments = arg.split('/').filter((s) => s.length > 0);
    for (const seg of segments) {
      if (seg === '.') continue;
      if (seg === '..') {
        baseId = baseId ? nodes[baseId]?.parentId ?? null : null;
        continue;
      }
      const child: FSNode | undefined = vfs
        .childrenOf(nodes, baseId)
        .find((n) => n.name.toLowerCase() === seg.toLowerCase());
      if (!child) return { id: null, found: false };
      baseId = child.id;
    }
    return { id: baseId, found: true };
  }

  /** Resolve the parent folder and leaf name for a to-be-created path. */
  private resolveParent(
    nodes: Record<NodeId, FSNode>,
    arg: string,
  ): { parentId: NodeId | null; name: string } | null {
    const segments = arg.split('/').filter((s) => s.length > 0);
    const name = segments.pop();
    if (!name) return null;
    const dir = this.resolve(nodes, (arg.startsWith('/') ? '/' : '') + segments.join('/'));
    if (!dir.found) return null;
    if (dir.id !== null && nodes[dir.id]?.type !== 'folder') return null;
    return { parentId: dir.id, name };
  }

  execute(input: string): TerminalResult {
    const trimmed = input.trim();
    if (!trimmed) return { output: [] };
    const [cmd, ...rest] = trimmed.split(/\s+/);
    const argstr = trimmed.slice(cmd.length).trim();

    try {
      switch (cmd) {
        case 'help':
          return { output: HELP.split('\n') };
        case 'clear':
          return { output: [], clear: true };
        case 'pwd':
          return { output: [this.cwdPath()] };
        case 'ls':
          return this.ls(rest[0] ?? '');
        case 'cd':
          return this.cd(rest[0] ?? '/');
        case 'cat':
          return this.cat(argstr);
        case 'touch':
          return this.touch(argstr);
        case 'mkdir':
          return this.mkdir(argstr);
        case 'rm':
          return this.rm(argstr);
        case 'echo':
          return this.echo(argstr);
        case 'open':
          return this.open(argstr);
        case 'run':
          this.io.runProject();
          return { output: ['Building preview…'] };
        default:
          if (KNOWN_SYSTEM_COMMANDS.has(cmd)) {
            return {
              output: [
                `${cmd}: not available — this is Forge IDE's virtual shell, not a system shell.`,
                `No system command was executed. Type "help" for available commands.`,
              ],
              isError: true,
            };
          }
          return { output: [`${cmd}: command not found. Type "help".`], isError: true };
      }
    } catch (e) {
      if (e instanceof VfsError) return { output: [e.message], isError: true };
      return { output: [String(e)], isError: true };
    }
  }

  private ls(arg: string): TerminalResult {
    const nodes = this.nodes();
    const target = this.resolve(nodes, arg);
    if (!target.found) return { output: [`ls: ${arg}: no such file or directory`], isError: true };
    if (target.id !== null && nodes[target.id]?.type === 'file') {
      return { output: [nodes[target.id].name] };
    }
    const children = vfs.sortNodes(vfs.childrenOf(nodes, target.id));
    if (children.length === 0) return { output: ['(empty)'] };
    return {
      output: children.map((c) => (c.type === 'folder' ? `${c.name}/` : c.name)),
    };
  }

  private cd(arg: string): TerminalResult {
    const nodes = this.nodes();
    const target = this.resolve(nodes, arg);
    if (!target.found) return { output: [`cd: ${arg}: no such directory`], isError: true };
    if (target.id !== null && nodes[target.id]?.type !== 'folder') {
      return { output: [`cd: ${arg}: not a directory`], isError: true };
    }
    this.cwdId = target.id;
    return { output: [] };
  }

  private cat(arg: string): TerminalResult {
    if (!arg) return { output: ['cat: missing file argument'], isError: true };
    const nodes = this.nodes();
    const target = this.resolve(nodes, arg);
    if (!target.found || target.id === null) {
      return { output: [`cat: ${arg}: no such file`], isError: true };
    }
    const node = nodes[target.id];
    if (node.type !== 'file') return { output: [`cat: ${arg}: is a directory`], isError: true };
    return { output: node.content.split('\n') };
  }

  private touch(arg: string): TerminalResult {
    if (!arg) return { output: ['touch: missing file argument'], isError: true };
    const nodes = this.nodes();
    const existing = this.resolve(nodes, arg);
    if (existing.found && existing.id !== null) return { output: [] }; // already exists
    const spec = this.resolveParent(nodes, arg);
    if (!spec) return { output: [`touch: ${arg}: invalid path`], isError: true };
    const { nodes: next } = vfs.createFile(nodes, spec.parentId, spec.name, '');
    this.io.setNodes(next);
    return { output: [] };
  }

  private mkdir(arg: string): TerminalResult {
    if (!arg) return { output: ['mkdir: missing folder argument'], isError: true };
    const nodes = this.nodes();
    const spec = this.resolveParent(nodes, arg);
    if (!spec) return { output: [`mkdir: ${arg}: invalid path`], isError: true };
    const { nodes: next } = vfs.createFolder(nodes, spec.parentId, spec.name);
    this.io.setNodes(next);
    return { output: [] };
  }

  private rm(arg: string): TerminalResult {
    if (!arg) return { output: ['rm: missing argument'], isError: true };
    const nodes = this.nodes();
    const target = this.resolve(nodes, arg.replace(/^-rf?\s+/, ''));
    if (!target.found || target.id === null) {
      return { output: [`rm: ${arg}: no such file or directory`], isError: true };
    }
    const name = nodes[target.id].name;
    const { nodes: next } = vfs.deleteNode(nodes, target.id);
    if (this.cwdId && !next[this.cwdId]) this.cwdId = null;
    this.io.setNodes(next);
    return { output: [`removed ${name}`] };
  }

  private echo(argstr: string): TerminalResult {
    const redirect = argstr.match(/^(.*?)\s*(>>?)\s*(\S+)$/);
    if (!redirect) {
      return { output: [argstr.replace(/^["'](.*)["']$/, '$1')] };
    }
    const [, textRaw, op, pathArg] = redirect;
    const text = textRaw.replace(/^["'](.*)["']$/, '$1');
    const nodes = this.nodes();
    const existing = this.resolve(nodes, pathArg);
    if (existing.found && existing.id !== null) {
      const node = nodes[existing.id];
      if (node.type !== 'file') return { output: [`echo: ${pathArg}: is a directory`], isError: true };
      const content = op === '>>' ? node.content + (node.content && !node.content.endsWith('\n') ? '\n' : '') + text : text;
      this.io.setNodes({ ...nodes, [node.id]: { ...node, content } });
      return { output: [] };
    }
    const spec = this.resolveParent(nodes, pathArg);
    if (!spec) return { output: [`echo: ${pathArg}: invalid path`], isError: true };
    const { nodes: next } = vfs.createFile(nodes, spec.parentId, spec.name, text);
    this.io.setNodes(next);
    return { output: [] };
  }

  private open(arg: string): TerminalResult {
    if (!arg) return { output: ['open: missing file argument'], isError: true };
    const nodes = this.nodes();
    const target = this.resolve(nodes, arg);
    if (!target.found || target.id === null) {
      return { output: [`open: ${arg}: no such file`], isError: true };
    }
    if (nodes[target.id].type !== 'file') return { output: [`open: ${arg}: is a directory`], isError: true };
    this.io.openFile(target.id);
    return { output: [`Opened ${vfs.getPath(nodes, target.id)}`] };
  }
}
