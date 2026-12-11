import { useState } from 'react';
import { ArrowRight, Briefcase, Building2, FileSpreadsheet, Moon, ShieldCheck, Sun } from 'lucide-react';
import { signInWithGoogle } from '../../lib/firebase';

export function AuthGate({
  theme = 'light',
  onToggleTheme,
}: {
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    setLoading(true);
    setError('');
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to complete sign-in.';
      if (!msg.includes('popup-closed-by-user')) {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAF6] dark:bg-[#111214] flex flex-col justify-center px-4 py-12">
      <div className="max-w-3xl w-full mx-auto space-y-8">
        <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-[#B8B5AC] pb-3 border-b border-zinc-200 dark:border-[#3A3B40]">
          <span className="flex items-center justify-center h-14 px-3 rounded-lg bg-[#18191C] dark:bg-[#0E0F10] border border-zinc-800">
            <img src={`${import.meta.env.BASE_URL}brand/igs-logo.png`} alt="It's a Game Studio" className="h-11 w-auto object-contain" />
          </span>
          <div className="flex items-center gap-3">
            <span>Business Operations Workspace</span>
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="p-1.5 rounded-lg border border-zinc-200 dark:border-[#55545A] bg-white dark:bg-[#202124] text-zinc-700 dark:text-[#FFE45C] hover:border-zinc-400 transition-colors cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-[#FFE45C] bg-[#FFE45C]/45 dark:bg-[#FFE45C]/15 px-2.5 py-1 rounded-md">
            Client &amp; Job Management CRM
          </div>
          <h1 className="font-marker text-4xl sm:text-5xl text-zinc-950 dark:text-[#F5F2E9] leading-tight">
            IGS Studio CRM.
          </h1>
          <p className="text-base text-zinc-600 dark:text-[#B8B5AC] max-w-2xl leading-relaxed">
            Centralized prospecting, outreach tracking, contact management, and remote job operations designed for It&apos;s a Game Studio.
          </p>
        </div>

        <div className="nb-card p-6 sm:p-7 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 pb-6 border-b border-zinc-100 dark:border-[#3A3B40]">
            <div>
              <div className="text-xs text-zinc-500 dark:text-[#B8B5AC]">Workspace</div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-[#F5F2E9] mt-0.5">IGS Operations</div>
            </div>
            <div>
              <div className="text-xs text-zinc-500 dark:text-[#B8B5AC]">Modules</div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-[#F5F2E9] mt-0.5">CRM · Outreach · Jobs</div>
            </div>
            <div>
              <div className="text-xs text-zinc-500 dark:text-[#B8B5AC]">Spreadsheets</div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-[#F5F2E9] mt-0.5">.xlsx / .xls / .csv</div>
            </div>
            <div>
              <div className="text-xs text-zinc-500 dark:text-[#B8B5AC]">Access</div>
              <div className="text-sm font-semibold text-zinc-900 dark:text-[#F5F2E9] mt-0.5">Private Cloud Sync</div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-md">
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-[#F5F2E9]">
                <ShieldCheck className="w-4 h-4 text-[#15803D] dark:text-emerald-400" />
                <span>Sign in to access your private workspace</span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-[#B8B5AC] leading-relaxed">
                All companies, verified contacts, outreach history, job leads, and imported workbooks are privately scoped to your verified Google account.
              </p>
            </div>

            <div className="flex flex-col items-stretch sm:items-end gap-2 shrink-0">
              <button
                type="button"
                onClick={handleLogin}
                disabled={loading}
                className="nb-btn-primary px-6 py-2.5 text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{loading ? 'Signing in...' : 'Sign in with Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              {error && (
                <p className="text-xs text-[#B91C1C] dark:text-red-300 bg-[#FEF2F2] dark:bg-red-950/40 border border-[#FECACA] dark:border-red-900/60 rounded-lg px-3 py-1.5">
                  {error}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div className="nb-card-flat p-4 space-y-2">
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] dark:bg-blue-500/15 text-[#1D4ED8] dark:text-blue-400 flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-[#F5F2E9]">Excel Import &amp; Sync</h3>
            <p className="text-xs text-zinc-500 dark:text-[#B8B5AC] leading-relaxed">
              Import multi-sheet workbooks with smart auto-mapping, duplicate protection, and batch undo.
            </p>
          </div>
          <div className="nb-card-flat p-4 space-y-2">
            <div className="w-8 h-8 rounded-lg bg-[#FEF9C3] dark:bg-[#FFE45C]/15 text-zinc-900 dark:text-[#FFE45C] flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-[#F5F2E9]">Client Pipeline &amp; Outreach</h3>
            <p className="text-xs text-zinc-500 dark:text-[#B8B5AC] leading-relaxed">
              Track verified contacts, chronological outreach touchpoints, and overdue follow-ups effortlessly.
            </p>
          </div>
          <div className="nb-card-flat p-4 space-y-2">
            <div className="w-8 h-8 rounded-lg bg-[#ECFDF3] dark:bg-emerald-500/15 text-[#15803D] dark:text-emerald-400 flex items-center justify-center">
              <Briefcase className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-[#F5F2E9]">Remote Job Tracking</h3>
            <p className="text-xs text-zinc-500 dark:text-[#B8B5AC] leading-relaxed">
              Separate unverified hiring leads from confirmed vacancies and track India-remote applications.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
