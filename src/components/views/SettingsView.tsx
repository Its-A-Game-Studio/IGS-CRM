import { useState } from 'react';
import { BookOpen, Cpu, Globe, Plus, RotateCcw, Save, Shield, Trash2, UserPlus, Users } from 'lucide-react';
import {
  DEFAULT_OUTREACH_STAGES,
  type AiEngineStatus,
  type SavedView,
  type UserProfile,
  type WorkspaceMember,
  type WorkspaceRole,
} from '../../types/crm';
import { StatusTag, StickyHeading } from '../ui/NotebookPrimitives';

export function SettingsView({
  profile,
  currentRole,
  workspaceMembers,
  aiStatus,
  onSaveProfile,
  onAddMember,
  onUpdateMemberRole,
  onRemoveMember,
  onOpenHelpDocs,
}: {
  profile: UserProfile;
  currentRole: WorkspaceRole;
  workspaceMembers: WorkspaceMember[];
  aiStatus: AiEngineStatus | null;
  onSaveProfile: (
    patch: Partial<
      Pick<
        UserProfile,
        'displayName' | 'studioName' | 'defaultOwnerName' | 'customOutreachStages' | 'savedViews' | 'readmeNotes'
      >
    >,
  ) => Promise<void>;
  onAddMember: (input: { memberEmail: string; displayName: string; role: WorkspaceRole }) => Promise<void>;
  onUpdateMemberRole: (member: WorkspaceMember, role: WorkspaceRole) => Promise<void>;
  onRemoveMember: (member: WorkspaceMember) => Promise<void>;
  onOpenHelpDocs?: () => void;
}) {
  const [studioName, setStudioName] = useState(profile.studioName);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [defaultOwnerName, setDefaultOwnerName] = useState(profile.defaultOwnerName);
  const [stages, setStages] = useState<string[]>(
    profile.customOutreachStages?.length ? profile.customOutreachStages : [...DEFAULT_OUTREACH_STAGES],
  );
  const [newStage, setNewStage] = useState('');
  const [savedViews, setSavedViews] = useState<SavedView[]>(profile.savedViews || []);
  const [readmeNotes, setReadmeNotes] = useState(profile.readmeNotes || '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  // Shared Workspace Member form
  const [memberEmail, setMemberEmail] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState<WorkspaceRole>('Manager');
  const [memberBusy, setMemberBusy] = useState(false);
  const [memberError, setMemberError] = useState('');

  const isAdmin = currentRole === 'Admin';

  const handleSave = async () => {
    setSaving(true);
    setSavedMsg('');
    try {
      await onSaveProfile({
        studioName,
        displayName,
        defaultOwnerName,
        customOutreachStages: stages,
        savedViews,
        readmeNotes,
      });
      setSavedMsg('Workspace settings saved.');
      setTimeout(() => setSavedMsg(''), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleInviteMember = async () => {
    const email = memberEmail.trim().toLowerCase();
    if (!email || !email.includes('@') || !isAdmin || memberBusy) return;
    setMemberBusy(true);
    setMemberError('');
    try {
      await onAddMember({
        memberEmail: email,
        displayName: memberName.trim() || email.split('@')[0],
        role: memberRole,
      });
      setMemberEmail('');
      setMemberName('');
      setMemberRole('Manager');
    } catch (err: unknown) {
      setMemberError(err instanceof Error ? err.message : 'Could not add team member.');
    } finally {
      setMemberBusy(false);
    }
  };

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-[#3A3B40]">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] mb-1">
            Workspace Configuration, Team Roles &amp; AI Engine Status
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-[#F5F2E9]">Settings</h1>
        </div>
        <div className="flex items-center gap-3">
          {savedMsg && <StatusTag tone="success">{savedMsg}</StatusTag>}
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="nb-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </div>

      {/* Top Row: Studio Profile + Shared Workspace Roles */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Studio & Operator Details */}
        <section className="nb-card p-6 space-y-4 xl:col-span-5">
          <StickyHeading color="yellow">Studio &amp; Operator Profile</StickyHeading>
          <div className="grid sm:grid-cols-3 xl:grid-cols-1 gap-4">
          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Studio Name</span>
            <input
              type="text"
              value={studioName}
              onChange={(e) => setStudioName(e.target.value)}
              className="nb-input w-full px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Display Name</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="nb-input w-full px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Default Assigned Owner</span>
            <input
              type="text"
              value={defaultOwnerName}
              onChange={(e) => setDefaultOwnerName(e.target.value)}
              className="nb-input w-full px-3 py-2 text-sm"
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular text-zinc-500 dark:text-[#B8B5AC] pt-1">
          <span>Signed-in account: {profile.email}</span>
          <StatusTag tone="info">{currentRole}</StatusTag>
        </div>
      </section>

        {/* Shared Workspace Team & Roles (Admin / Manager / Viewer) */}
        <section className="nb-card p-6 space-y-4 xl:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
            <StickyHeading color="blue">Shared Workspace Roles (Admin &amp; Manager Access)</StickyHeading>
          </div>
          <span className="text-xs text-zinc-500 dark:text-[#B8B5AC]">
            All active members collaborate on the exact same IGS CRM workspace
          </span>
        </div>

        <p className="text-xs text-zinc-600 dark:text-[#B8B5AC] leading-relaxed">
          <strong>Admin</strong> manages workspace members, roles, approvals, and all CRM/AI tools.{' '}
          <strong>Manager</strong> can run all AI tools, edit CRM records, and approve AI updates.{' '}
          <strong>Viewer</strong> has read-only access.
        </p>

        {isAdmin && (
          <div className="grid sm:grid-cols-4 gap-2.5 bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] rounded-xl p-3.5">
            <input
              type="email"
              value={memberEmail}
              onChange={(e) => setMemberEmail(e.target.value)}
              placeholder="teammate@studio.com"
              className="nb-input px-3 py-2 text-xs sm:col-span-2"
            />
            <input
              type="text"
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              placeholder="Display name"
              className="nb-input px-3 py-2 text-xs"
            />
            <div className="flex gap-1.5">
              <select
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value as WorkspaceRole)}
                className="nb-input flex-1 px-2 py-2 text-xs"
              >
                <option value="Manager">Manager</option>
                <option value="Admin">Admin</option>
                <option value="Viewer">Viewer</option>
              </select>
              <button
                type="button"
                disabled={memberBusy || !memberEmail.trim()}
                onClick={handleInviteMember}
                className="nb-btn-primary px-3 py-2 text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </div>
        )}

        {memberError && (
          <div className="p-2.5 rounded-lg bg-[#FEF2F2] dark:bg-red-500/15 border border-[#FECACA] dark:border-red-500/35 text-xs text-[#B91C1C] dark:text-red-400">
            {memberError}
          </div>
        )}

        {workspaceMembers.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-[#B8B5AC]">
            No additional team members invited yet. Add an Admin or Manager email above to share this workspace.
          </p>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-[#34353A] border border-zinc-200 dark:border-[#3A3B40] rounded-xl bg-white dark:bg-[#202124] overflow-hidden">
            {workspaceMembers.map((m) => (
              <div key={m.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-zinc-900 dark:text-[#F5F2E9]">{m.displayName || m.memberEmail}</div>
                  <div className="font-mono-tabular text-zinc-500 dark:text-[#B8B5AC]">{m.memberEmail}</div>
                </div>
                <div className="flex items-center gap-2">
                  {isAdmin ? (
                    <select
                      value={m.role}
                      onChange={(e) => onUpdateMemberRole(m, e.target.value as WorkspaceRole)}
                      className="nb-input px-2.5 py-1 text-xs font-medium"
                    >
                      <option value="Admin">Admin</option>
                      <option value="Manager">Manager</option>
                      <option value="Viewer">Viewer</option>
                    </select>
                  ) : (
                    <StatusTag tone="info">{m.role}</StatusTag>
                  )}
                  <StatusTag tone={m.status === 'Active' ? 'success' : 'neutral'}>{m.status}</StatusTag>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onRemoveMember(m)}
                      aria-label={`Remove ${m.memberEmail}`}
                      className="p-1.5 rounded-lg border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] text-zinc-500 dark:text-[#B8B5AC] hover:text-[#B91C1C] dark:hover:text-red-300 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      </div>

      {/* Multi-Provider AI & Enrichment Server Configuration (Read-Only Status — Keys Stay Strictly Server-Side) */}
      <section className="nb-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
            <StickyHeading color="green">AI Providers &amp; Data Enrichers (Server Secrets)</StickyHeading>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-[#B8B5AC]">
              <Shield className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400" />
              <span>Credentials are never stored in the browser</span>
            </span>
            {onOpenHelpDocs && (
              <button
                type="button"
                onClick={onOpenHelpDocs}
                className="nb-btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Open AI Config &amp; Setup Docs</span>
              </button>
            )}
          </div>
        </div>

        <p className="text-xs text-zinc-600 dark:text-[#B8B5AC] leading-relaxed">
          Switch between Google Gemini, OpenAI / ChatGPT, Anthropic Claude, Local AI (Ollama, LM Studio, vLLM), or any
          OpenAI-compatible endpoint (OpenRouter, Groq, DeepSeek, Perplexity, Mistral) right from the AI Hub. To enable
          additional providers, set the environment variables below in your server Secrets or <code className="font-mono-tabular">.env</code>.
        </p>

        {aiStatus ? (
          <div className="space-y-3">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {aiStatus.providers.map((p) => (
                <div
                  key={p.id}
                  className="p-3.5 rounded-xl border border-zinc-200 dark:border-[#3A3B40] bg-[#FAFAF6]/70 dark:bg-[#2A2B2F]/70 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs text-zinc-950 dark:text-[#F5F2E9]">{p.label}</span>
                    <StatusTag tone={p.configured ? 'success' : 'neutral'}>
                      {p.configured ? 'Active' : 'Not Configured'}
                    </StatusTag>
                  </div>
                  <div className="text-[11px] font-mono-tabular text-zinc-600 dark:text-[#B8B5AC]">
                    Model: {p.model}
                    {p.supportsWebSearch ? ' · Native Web Search' : ' · Hybrid Grounding'}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-zinc-500 dark:text-[#B8B5AC] break-all">
                    Env: {p.envHint}
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-zinc-100 dark:border-[#3A3B40]/80">
              <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400" />
                <span>Optional Contact &amp; Email Verification Enrichers</span>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {aiStatus.enrichers.map((e) => (
                  <div
                    key={e.id}
                    className="p-3 rounded-xl border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-zinc-900 dark:text-[#F5F2E9]">{e.label}</div>
                      <div className="font-mono-tabular text-[11px] text-zinc-500 dark:text-[#B8B5AC]">{e.envHint}</div>
                    </div>
                    <StatusTag tone={e.configured ? 'success' : 'neutral'}>
                      {e.configured ? 'Connected' : 'Optional'}
                    </StatusTag>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-xs text-zinc-500 dark:text-[#B8B5AC]">Checking configured server AI engines...</p>
        )}
      </section>

      {/* Bottom Row: Custom Outreach Stages + Saved Views & Read Me Notes */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Custom Outreach Pipeline Stages */}
        <section className="nb-card p-6 space-y-4 xl:col-span-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StickyHeading color="pink">Custom Outreach Stages</StickyHeading>
          <button
            type="button"
            onClick={() => setStages([...DEFAULT_OUTREACH_STAGES])}
            className="text-xs font-medium text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-950 dark:hover:text-zinc-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to default 16 stages</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {stages.map((st, idx) => (
            <div
              key={`${st}-${idx}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#3A3B40] text-xs text-zinc-800 dark:text-zinc-200"
            >
              <span>{st}</span>
              <button
                type="button"
                onClick={() => setStages((prev) => prev.filter((_, i) => i !== idx))}
                className="text-zinc-400 hover:text-[#B91C1C] dark:hover:text-red-300 transition-colors cursor-pointer"
                aria-label={`Remove ${st}`}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex gap-2 max-w-sm">
          <input
            type="text"
            value={newStage}
            onChange={(e) => setNewStage(e.target.value)}
            placeholder="Add custom stage..."
            className="nb-input flex-1 px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={() => {
              const trimmed = newStage.trim();
              if (!trimmed || stages.includes(trimmed) || stages.length >= 30) return;
              setStages((prev) => [...prev, trimmed]);
              setNewStage('');
            }}
            className="nb-btn px-3.5 py-2 bg-white dark:bg-[#202124] text-xs font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </div>
      </section>

        <div className="xl:col-span-6 space-y-6">
          {/* Saved Custom Filter Views */}
          <section className="nb-card p-6 space-y-3.5">
        <StickyHeading color="blue">Custom Saved Filter Views ({savedViews.length})</StickyHeading>
        {savedViews.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-[#B8B5AC] leading-relaxed">
            Save frequently used filter combinations directly from the Companies toolbar; they will appear here and in Global Search.
          </p>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-[#34353A] border border-zinc-200 dark:border-[#3A3B40] rounded-xl bg-white dark:bg-[#202124] overflow-hidden">
            {savedViews.map((v) => (
              <div key={v.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-zinc-900 dark:text-[#F5F2E9]">{v.name}</div>
                  <div className="font-mono-tabular text-zinc-500 dark:text-[#B8B5AC] mt-0.5">
                    {v.target} · {Object.entries(v.filters).map(([k, val]) => `${k}=${val}`).join(', ')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSavedViews((prev) => prev.filter((x) => x.id !== v.id))}
                  className="p-1.5 rounded-lg border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] text-zinc-500 dark:text-[#B8B5AC] hover:text-[#B91C1C] dark:hover:text-red-300 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 hover:border-[#FECACA] dark:hover:border-red-500/40 transition-colors cursor-pointer"
                  aria-label={`Delete view ${v.name}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Read Me / Data Quality Documentation */}
      <section className="nb-card p-6 space-y-3.5">
        <StickyHeading color="green">Read Me &amp; Data Quality Notes</StickyHeading>
        <p className="text-xs text-zinc-500 dark:text-[#B8B5AC] leading-relaxed">
          Preserves the imported &ldquo;Read Me&rdquo; sheet from your IGS workbook as permanent research guidelines.
        </p>
        <textarea
          rows={8}
          value={readmeNotes}
          onChange={(e) => setReadmeNotes(e.target.value)}
          placeholder="Import a workbook with a Read Me sheet or write your studio research and verification protocol here..."
          className="nb-input w-full p-3.5 text-xs font-mono-tabular leading-relaxed"
        />
      </section>
        </div>
      </div>
    </div>
  );
}
