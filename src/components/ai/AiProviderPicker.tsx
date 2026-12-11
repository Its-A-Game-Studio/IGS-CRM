import { Cpu, Globe } from 'lucide-react';
import type { AiEngineStatus, AiProviderId } from '../../types/crm';

export function AiProviderPicker({
  provider,
  onChange,
  status,
  compact = false,
}: {
  provider: AiProviderId;
  onChange: (next: AiProviderId) => void;
  status: AiEngineStatus | null;
  compact?: boolean;
}) {
  const providers = status?.providers || [];
  const configuredEnrichers = (status?.enrichers || []).filter((e) => e.configured);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex items-center gap-1.5 bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-lg px-2.5 py-1.5 text-xs">
        <Cpu className="w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC] shrink-0" />
        {!compact && <span className="text-zinc-500 dark:text-[#B8B5AC] font-medium">AI Engine:</span>}
        <select
          value={provider}
          onChange={(e) => onChange(e.target.value as AiProviderId)}
          aria-label="Select AI Provider"
          className="bg-transparent font-semibold text-zinc-900 dark:text-[#F5F2E9] focus:outline-none cursor-pointer pr-1"
        >
          <option value="auto">
            Auto ({status ? status.providers.find((p) => p.id === status.defaultProvider)?.label.split(' ')[0] || 'Ready' : 'Smart Route'})
          </option>
          {providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label} {p.configured ? `(${p.model})` : '(Set in Secrets)'}
            </option>
          ))}
        </select>
      </div>

      {!compact && configuredEnrichers.length > 0 && (
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#ECFDF3] dark:bg-emerald-500/15 border border-[#BBF7D0] dark:border-emerald-500/30 text-[11px] font-medium text-[#15803D] dark:text-emerald-400">
          <Globe className="w-3 h-3" />
          <span>{configuredEnrichers.map((e) => e.label.split(' ')[0]).join(' + ')} active</span>
        </div>
      )}
    </div>
  );
}
