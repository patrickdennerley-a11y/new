import { useEffect, useRef, useState } from 'react';
import {
  Bot, Send, Paperclip, TextCursorInput, Sparkles, Wrench, RefreshCcw,
  MessageSquarePlus, FlaskConical, Trash2, Check, X as XIcon, Loader2,
} from 'lucide-react';
import type { AssistantMessage, AssistantProposal } from '../../types';
import { runAssistant, isConfigured, type AssistantAction, type AssistantContext } from '../../services/assistant';
import { languageForFilename } from '../../services/language';
import { getPath } from '../../services/vfs';
import { MONACO_THEMES } from '../../services/monacoSetup';
import { MonacoDiff } from '../common/MonacoDiff';
import { useAssistant } from '../../stores/assistantStore';
import { useSettings } from '../../stores/settingsStore';
import { useEditor, activeFileId } from '../../stores/editorStore';
import { activeProject } from '../../stores/workspaceStore';
import { getEditorSelection } from '../../app/commands';
import { applyProposal } from '../../app/actions';
import { toast } from '../../stores/uiStore';

const QUICK_ACTIONS: { action: AssistantAction; label: string; icon: typeof Sparkles; title: string }[] = [
  { action: 'explain', label: 'Explain', icon: Sparkles, title: 'Explain selected code (or the active file)' },
  { action: 'fix', label: 'Fix', icon: Wrench, title: 'Fix selected code (or the active file)' },
  { action: 'refactor', label: 'Refactor', icon: RefreshCcw, title: 'Refactor selected code (or the active file)' },
  { action: 'comment', label: 'Comment', icon: MessageSquarePlus, title: 'Add comments to selected code (or the active file)' },
  { action: 'tests', label: 'Tests', icon: FlaskConical, title: 'Generate tests for the active file' },
];

function gatherContext(preferSelection: boolean): AssistantContext | null {
  const project = activeProject();
  const fileId = activeFileId();
  if (!project || !fileId) return null;
  const node = project.nodes[fileId];
  if (!node || node.type !== 'file') return null;
  const buffer = useEditor.getState().buffers[fileId] ?? node.content;
  const selection = preferSelection ? getEditorSelection() : null;
  return {
    path: getPath(project.nodes, fileId),
    language: languageForFilename(node.name),
    code: selection ?? buffer,
    isSelection: selection !== null,
  };
}

export function AssistantPanel() {
  const messages = useAssistant((s) => s.messages);
  const busy = useAssistant((s) => s.busy);
  const settings = useSettings((s) => s.settings);
  const [input, setInput] = useState('');
  const [attachNext, setAttachNext] = useState<'none' | 'file' | 'selection'>('none');
  const scrollRef = useRef<HTMLDivElement>(null);

  const configured = isConfigured(settings.assistant);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length, busy]);

  const dispatch = async (action: AssistantAction, message: string, ctx: AssistantContext | null) => {
    const store = useAssistant.getState();
    store.setBusy(true);
    try {
      const reply = await runAssistant(settings.assistant, action, message, ctx);
      let proposal: AssistantProposal | undefined;
      if (reply.proposedCode !== undefined && ctx) {
        if (reply.newFilePath) {
          proposal = {
            path: reply.newFilePath,
            language: languageForFilename(reply.newFilePath),
            original: '',
            proposed: reply.proposedCode,
            createsFile: true,
            status: 'pending',
          };
        } else {
          const project = activeProject();
          const fileId = activeFileId();
          const node = fileId ? project?.nodes[fileId] : undefined;
          if (node && node.type === 'file' && fileId) {
            const currentFull = useEditor.getState().buffers[fileId] ?? node.content;
            // Selection edits are applied to the full buffer by substitution.
            const proposedFull = ctx.isSelection
              ? currentFull.replace(ctx.code, reply.proposedCode)
              : reply.proposedCode;
            proposal = {
              path: ctx.path,
              fileId,
              language: ctx.language,
              original: currentFull,
              proposed: proposedFull,
              status: 'pending',
            };
          }
        }
      }
      store.addMessage({ role: 'assistant', text: reply.text, demo: reply.demo, proposal });
    } catch (e) {
      store.addMessage({
        role: 'assistant',
        text: `Request failed: ${e instanceof Error ? e.message : String(e)}`,
        demo: false,
      });
    } finally {
      store.setBusy(false);
    }
  };

  const runQuickAction = (action: AssistantAction) => {
    if (busy) return;
    const ctx = gatherContext(true);
    if (!ctx) {
      toast('warning', 'Open a file first — quick actions work on the active file or selection.');
      return;
    }
    const label = QUICK_ACTIONS.find((q) => q.action === action)?.label ?? action;
    useAssistant.getState().addMessage({
      role: 'user',
      text: `${label} ${ctx.isSelection ? 'the selected code' : `\`${ctx.path}\``}`,
      attachment: { label: `${ctx.path}${ctx.isSelection ? ' (selection)' : ''}`, content: ctx.code },
    });
    void dispatch(action, '', ctx);
  };

  const sendChat = () => {
    if (busy || !input.trim()) return;
    let ctx: AssistantContext | null = null;
    if (attachNext !== 'none') {
      ctx = gatherContext(attachNext === 'selection');
      if (!ctx) toast('warning', 'No active file to attach.');
    }
    useAssistant.getState().addMessage({
      role: 'user',
      text: input.trim(),
      attachment: ctx ? { label: `${ctx.path}${ctx.isSelection ? ' (selection)' : ''}`, content: ctx.code } : undefined,
    });
    void dispatch('chat', input.trim(), ctx);
    setInput('');
    setAttachNext('none');
  };

  return (
    <div className="assistant-panel" role="complementary" aria-label="Coding assistant">
      <div className="assistant-header">
        <Bot size={15} aria-hidden />
        <span className="assistant-title">Assistant</span>
        <span
          className={`badge ${configured ? 'badge-ok' : 'badge-demo'}`}
          title={configured
            ? 'API configured in Settings — real model responses'
            : 'No API configured — responses are local heuristics, clearly labelled. Configure a key in Settings → Assistant.'}
        >
          {configured ? 'API' : 'demo mode'}
        </span>
        <div className="assistant-header-actions">
          <button type="button" className="icon-btn" title="Clear conversation" aria-label="Clear conversation"
            onClick={() => useAssistant.getState().clear()}>
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      <div className="assistant-quick-actions">
        {QUICK_ACTIONS.map(({ action, label, icon: Icon, title }) => (
          <button key={action} type="button" className="quick-action" title={title} disabled={busy}
            onClick={() => runQuickAction(action)}>
            <Icon size={13} aria-hidden />
            {label}
          </button>
        ))}
      </div>

      <div className="assistant-messages" ref={scrollRef}>
        {messages.length === 0 && (
          <div className="assistant-empty">
            <Bot size={26} aria-hidden />
            <p>
              Ask about your code, or use a quick action on the current file/selection.
              {!configured && (
                <>
                  {' '}Running in <strong>demo mode</strong> — responses are local heuristics until an
                  API key is configured in Settings.
                </>
              )}
            </p>
          </div>
        )}
        {messages.map((m) => <MessageBubble key={m.id} message={m} />)}
        {busy && (
          <div className="assistant-msg role-assistant">
            <div className="assistant-busy"><Loader2 size={14} className="spin" aria-hidden /> {configured ? 'Waiting for the model…' : 'Working…'}</div>
          </div>
        )}
      </div>

      <div className="assistant-composer">
        <div className="composer-attach-row">
          <button
            type="button"
            className={`chip${attachNext === 'file' ? ' active' : ''}`}
            title="Attach the whole active file to the next message"
            aria-pressed={attachNext === 'file'}
            onClick={() => setAttachNext(attachNext === 'file' ? 'none' : 'file')}
          >
            <Paperclip size={12} aria-hidden /> Active file
          </button>
          <button
            type="button"
            className={`chip${attachNext === 'selection' ? ' active' : ''}`}
            title="Attach the current selection to the next message"
            aria-pressed={attachNext === 'selection'}
            onClick={() => setAttachNext(attachNext === 'selection' ? 'none' : 'selection')}
          >
            <TextCursorInput size={12} aria-hidden /> Selection
          </button>
        </div>
        <div className="composer-row">
          <textarea
            className="composer-input"
            rows={2}
            placeholder={configured ? 'Ask the assistant…' : 'Ask the assistant (demo mode)…'}
            aria-label="Assistant message"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendChat();
              }
            }}
          />
          <button type="button" className="btn btn-primary composer-send" title="Send (Enter)"
            aria-label="Send message" disabled={busy || !input.trim()} onClick={sendChat}>
            <Send size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

function MessageBubble({ message }: { message: AssistantMessage }) {
  return (
    <div className={`assistant-msg role-${message.role}`}>
      {message.attachment && (
        <div className="msg-attachment" title={`${message.attachment.content.split('\n').length} lines attached`}>
          <Paperclip size={11} aria-hidden /> {message.attachment.label}
        </div>
      )}
      <div className="msg-text">{renderMarkdownish(message.text)}</div>
      {message.proposal && <ProposalCard messageId={message.id} proposal={message.proposal} />}
    </div>
  );
}

function ProposalCard({ messageId, proposal }: { messageId: string; proposal: AssistantProposal }) {
  const theme = useSettings((s) => s.settings.theme);
  const [expanded, setExpanded] = useState(true);
  return (
    <div className="proposal-card">
      <div className="proposal-header">
        <span className="proposal-path">
          {proposal.createsFile ? `New file: ${proposal.path}` : `Edit: ${proposal.path}`}
        </span>
        <button type="button" className="icon-btn" title={expanded ? 'Collapse diff' : 'Expand diff'}
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}>
          {expanded ? '−' : '+'}
        </button>
      </div>
      {expanded && (
        <div className="proposal-diff">
          <MonacoDiff
            original={proposal.original}
            modified={proposal.proposed}
            language={proposal.language}
            theme={MONACO_THEMES[theme]}
            renderSideBySide={false}
            lineNumbers={false}
            fontSize={11}
            height="220px"
          />
        </div>
      )}
      {proposal.status === 'pending' ? (
        <div className="proposal-actions">
          <button type="button" className="btn btn-primary" onClick={() => {
            if (applyProposal(proposal)) {
              useAssistant.getState().updateProposalStatus(messageId, 'accepted');
            }
          }}>
            <Check size={13} aria-hidden /> Accept
          </button>
          <button type="button" className="btn" onClick={() => useAssistant.getState().updateProposalStatus(messageId, 'rejected')}>
            <XIcon size={13} aria-hidden /> Reject
          </button>
        </div>
      ) : (
        <div className={`proposal-verdict verdict-${proposal.status}`}>
          {proposal.status === 'accepted' ? 'Accepted — applied to the editor buffer.' : 'Rejected — no changes made.'}
        </div>
      )}
    </div>
  );
}

/** Minimal, safe markdown-ish renderer: bold, inline code, code fences, paragraphs. */
function renderMarkdownish(text: string): React.ReactNode {
  const parts = text.split(/```[\w-]*\n?([\s\S]*?)```/g);
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <pre key={i} className="msg-code"><code>{part}</code></pre>
    ) : (
      <span key={i}>
        {part.split('\n').map((line, j) => (
          <span key={j}>
            {j > 0 && <br />}
            {renderInline(line)}
          </span>
        ))}
      </span>
    ),
  );
}

function renderInline(line: string): React.ReactNode {
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('**') && tok.endsWith('**')) return <strong key={i}>{tok.slice(2, -2)}</strong>;
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) return <code key={i}>{tok.slice(1, -1)}</code>;
    return <span key={i}>{tok}</span>;
  });
}
