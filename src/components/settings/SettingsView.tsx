import { useState } from 'react';
import { RotateCcw, TriangleAlert } from 'lucide-react';
import { useSettings } from '../../stores/settingsStore';
import type { ThemeName } from '../../types';
import { resetWorkspace } from '../../app/actions';
import { isConfigured } from '../../services/assistant';

const FONT_CHOICES = [
  "'JetBrains Mono', 'Fira Code', Menlo, Consolas, monospace",
  "'Fira Code', Menlo, Consolas, monospace",
  "Menlo, Monaco, 'Courier New', monospace",
  "Consolas, 'Courier New', monospace",
  "'SF Mono', SFMono-Regular, ui-monospace, monospace",
];

export function SettingsView() {
  const settings = useSettings((s) => s.settings);
  const update = useSettings((s) => s.update);
  const updateAssistant = useSettings((s) => s.updateAssistant);
  const resetSettings = useSettings((s) => s.reset);
  const [showKey, setShowKey] = useState(false);

  return (
    <div className="settings-view" role="form" aria-label="Settings">
      <div className="settings-inner">
        <h1>Settings</h1>
        <p className="muted">Changes apply immediately and persist in this browser.</p>

        <section>
          <h2>Appearance</h2>
          <SettingRow label="Color theme" hint="Applies to the whole IDE, including the editor.">
            <select
              className="text-input"
              aria-label="Color theme"
              value={settings.theme}
              onChange={(e) => update({ theme: e.target.value as ThemeName })}
            >
              <option value="forge-dark">Forge Dark</option>
              <option value="midnight">Midnight</option>
              <option value="light">Light</option>
            </select>
          </SettingRow>
          <SettingRow label="Editor font size">
            <input
              type="number" className="text-input input-narrow" min={9} max={28}
              aria-label="Editor font size"
              value={settings.fontSize}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (!Number.isNaN(v)) update({ fontSize: Math.min(Math.max(v, 9), 28) });
              }}
            />
          </SettingRow>
          <SettingRow label="Editor font family">
            <select
              className="text-input"
              aria-label="Editor font family"
              value={FONT_CHOICES.includes(settings.fontFamily) ? settings.fontFamily : FONT_CHOICES[0]}
              onChange={(e) => update({ fontFamily: e.target.value })}
            >
              {FONT_CHOICES.map((f) => (
                <option key={f} value={f}>{f.split(',')[0].replace(/'/g, '')}</option>
              ))}
            </select>
          </SettingRow>
          <SettingRow label="Minimap" hint="Code overview strip on the right edge of the editor.">
            <Toggle checked={settings.minimap} onChange={(v) => update({ minimap: v })} label="Minimap" />
          </SettingRow>
        </section>

        <section>
          <h2>Editing</h2>
          <SettingRow label="Tab size">
            <select
              className="text-input input-narrow"
              aria-label="Tab size"
              value={settings.tabSize}
              onChange={(e) => update({ tabSize: parseInt(e.target.value, 10) })}
            >
              {[2, 4, 8].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </SettingRow>
          <SettingRow label="Word wrap">
            <Toggle checked={settings.wordWrap} onChange={(v) => update({ wordWrap: v })} label="Word wrap" />
          </SettingRow>
          <SettingRow label="Auto save" hint="Saves files ~1s after you stop typing.">
            <Toggle checked={settings.autoSave} onChange={(v) => update({ autoSave: v })} label="Auto save" />
          </SettingRow>
          <SettingRow label="Format on save" hint="Runs the Monaco document formatter before saving (best for HTML, CSS, JSON, JS/TS).">
            <Toggle checked={settings.formatOnSave} onChange={(v) => update({ formatOnSave: v })} label="Format on save" />
          </SettingRow>
        </section>

        <section>
          <h2>Preview</h2>
          <SettingRow label="Auto-refresh preview" hint="Rebuild the preview shortly after edits while it is open.">
            <Toggle checked={settings.autoRefreshPreview} onChange={(v) => update({ autoRefreshPreview: v })} label="Auto refresh preview" />
          </SettingRow>
        </section>

        <section>
          <h2>Assistant</h2>
          <p className="muted settings-note">
            {isConfigured(settings.assistant)
              ? 'An API key is configured — assistant requests go to the configured Anthropic-compatible Messages API endpoint directly from your browser.'
              : 'No API key configured — the assistant runs in clearly-labelled demo mode with local heuristics only. Nothing leaves your browser.'}
          </p>
          <SettingRow label="API key" hint="Stored in this browser's localStorage only. Leave empty for demo mode.">
            <div className="key-row">
              <input
                type={showKey ? 'text' : 'password'}
                className="text-input"
                aria-label="Assistant API key"
                placeholder="sk-ant-…"
                value={settings.assistant.apiKey}
                onChange={(e) => updateAssistant({ apiKey: e.target.value })}
                autoComplete="off"
              />
              <button type="button" className="btn" onClick={() => setShowKey((v) => !v)}>
                {showKey ? 'Hide' : 'Show'}
              </button>
            </div>
          </SettingRow>
          <SettingRow label="Model">
            <input
              type="text" className="text-input"
              aria-label="Assistant model id"
              placeholder="claude-opus-4-8"
              value={settings.assistant.model}
              onChange={(e) => updateAssistant({ model: e.target.value })}
            />
          </SettingRow>
          <SettingRow label="Base URL" hint="Optional. Defaults to https://api.anthropic.com — set for a compatible proxy.">
            <input
              type="text" className="text-input"
              aria-label="Assistant API base URL"
              placeholder="https://api.anthropic.com"
              value={settings.assistant.baseUrl}
              onChange={(e) => updateAssistant({ baseUrl: e.target.value })}
            />
          </SettingRow>
        </section>

        <section>
          <h2>Danger zone</h2>
          <div className="danger-zone">
            <div>
              <div className="danger-title"><TriangleAlert size={14} aria-hidden /> Reset workspace</div>
              <p className="muted">Deletes every project, file, snapshot and setting, then reseeds the example project.</p>
            </div>
            <button type="button" className="btn btn-danger" onClick={() => void resetWorkspace()}>
              Reset workspace…
            </button>
          </div>
          <div className="danger-zone">
            <div>
              <div className="danger-title"><RotateCcw size={14} aria-hidden /> Restore default settings</div>
              <p className="muted">Resets the options on this page only; projects are untouched.</p>
            </div>
            <button type="button" className="btn" onClick={resetSettings}>
              Restore defaults
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

function SettingRow({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="setting-row">
      <div className="setting-label">
        <span>{label}</span>
        {hint && <span className="setting-hint">{hint}</span>}
      </div>
      <div className="setting-control">{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`toggle${checked ? ' on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-knob" />
    </button>
  );
}
