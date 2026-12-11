import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  Check,
  CheckSquare,
  ChevronDown,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import type { NavTab, WorkspaceRole } from '../../types/crm';

interface NavSubItem {
  id: NavTab;
  label: string;
  description: string;
  icon: typeof Building2;
}

interface NavDropdownSection {
  subheading: string;
  items: NavSubItem[];
}

interface NavGroup {
  id: 'crm' | 'operations' | 'workspace';
  label: string;
  sections: NavDropdownSection[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'crm',
    label: 'CRM',
    sections: [
      {
        subheading: 'Pipeline & Directory',
        items: [
          {
            id: 'companies',
            label: 'Companies',
            description: 'Studios, agencies & target prospects',
            icon: Building2,
          },
          {
            id: 'contacts',
            label: 'Contacts',
            description: 'Founders, HR & key decision-makers',
            icon: Users,
          },
          {
            id: 'outreach',
            label: 'Outreach',
            description: 'Campaigns & communication logs',
            icon: Mail,
          },
        ],
      },
    ],
  },
  {
    id: 'operations',
    label: 'Operations',
    sections: [
      {
        subheading: 'Execution & Hiring',
        items: [
          {
            id: 'jobs',
            label: 'Jobs',
            description: 'Unity, Unreal, 3D & XR openings',
            icon: Briefcase,
          },
          {
            id: 'tasks',
            label: 'Tasks',
            description: 'Follow-ups & daily action planner',
            icon: CheckSquare,
          },
        ],
      },
      {
        subheading: 'Performance',
        items: [
          {
            id: 'analytics',
            label: 'Analytics',
            description: 'Pipeline metrics & outreach charts',
            icon: BarChart3,
          },
        ],
      },
    ],
  },
  {
    id: 'workspace',
    label: 'Workspace',
    sections: [
      {
        subheading: 'Data & Administration',
        items: [
          {
            id: 'import-export',
            label: 'Import / Export',
            description: 'Excel workbooks & batch undo',
            icon: FileSpreadsheet,
          },
          {
            id: 'settings',
            label: 'Settings',
            description: 'Studio profile, roles & stages',
            icon: Settings,
          },
        ],
      },
      {
        subheading: 'Documentation & AI Setup',
        items: [
          {
            id: 'help-docs',
            label: 'Help & Docs',
            description: 'Configure cloud/local AI & guides',
            icon: BookOpen,
          },
        ],
      },
    ],
  },
];

function groupContainsTab(group: NavGroup, tab: NavTab): NavSubItem | undefined {
  for (const section of group.sections) {
    const found = section.items.find((i) => i.id === tab);
    if (found) return found;
  }
  return undefined;
}

export function TopNav({
  activeTab,
  onSelectTab,
  onOpenSearch,
  onOpenAssistant,
  userEmail,
  userRole,
  onSignOut,
  overdueCount,
  pendingApprovalsCount = 0,
  theme,
  onToggleTheme,
}: {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenSearch: () => void;
  onOpenAssistant: () => void;
  userEmail: string;
  userRole?: WorkspaceRole;
  onSignOut: () => void;
  overdueCount: number;
  pendingApprovalsCount?: number;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}) {
  const [openMenu, setOpenMenu] = useState<'crm' | 'operations' | 'workspace' | 'account' | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);

  const userInitial = (userEmail || 'U').charAt(0).toUpperCase();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenu(null);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleSelect = (tab: NavTab) => {
    onSelectTab(tab);
    setOpenMenu(null);
    setMobileOpen(false);
  };

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 bg-white/95 dark:bg-[#18191C]/95 backdrop-blur-sm border-b border-zinc-200/90 dark:border-[#3A3B40]"
    >
      <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('overview')}
          className="group flex items-center gap-2 shrink-0 cursor-pointer focus-visible:outline-none"
        >
          <span className="flex items-center justify-center h-11 px-2.5 rounded-lg bg-[#18191C] dark:bg-[#0E0F10] border border-zinc-800">
            <img
              src={`${import.meta.env.BASE_URL}brand/igs-logo.png`}
              alt="It's a Game Studio"
              className="h-8 w-auto object-contain"
            />
          </span>
          <span className="font-marker text-lg text-zinc-950 dark:text-[#F5F2E9] tracking-wide relative whitespace-nowrap">
            CRM
            <span
              aria-hidden="true"
              className="block h-[3px] w-full bg-[#FFE45C] -mt-0.5 rounded-full transition-transform group-hover:scale-x-105"
            />
          </span>
        </button>

        {/* Zone 2: Clean Grouped Navigation (5 Top-Level Items) */}
        <nav className="hidden lg:flex items-center gap-1.5" aria-label="Main navigation">
          {/* 1. Overview */}
          <button
            type="button"
            onClick={() => handleSelect('overview')}
            className={`relative px-3 py-2 rounded-lg text-[13px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-[#FFE45C]/35 dark:bg-[#FFE45C]/15 text-zinc-950 dark:text-[#FFE45C] font-semibold'
                : 'text-zinc-600 dark:text-[#B8B5AC] font-medium hover:text-zinc-950 dark:hover:text-zinc-100 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/80'
            }`}
          >
            <span>Overview</span>
            {activeTab === 'overview' && (
              <span
                aria-hidden="true"
                className="absolute left-2.5 right-2.5 -bottom-[11px] h-[2px] bg-zinc-950 dark:bg-[#FFE45C] rounded-full"
              />
            )}
          </button>

          {/* 2 & 3. CRM & Operations Dropdown Groups */}
          {NAV_GROUPS.slice(0, 2).map((group) => {
            const activeChild = groupContainsTab(group, activeTab);
            const isOpen = openMenu === group.id;
            const showOverdueBadge = group.id === 'operations' && overdueCount > 0;

            return (
              <div key={group.id} className="relative">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-haspopup="menu"
                  onClick={() => setOpenMenu((cur) => (cur === group.id ? null : group.id))}
                  className={`relative px-3 py-2 rounded-lg text-[13px] whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    activeChild
                      ? 'bg-[#FFE45C]/35 dark:bg-[#FFE45C]/15 text-zinc-950 dark:text-[#FFE45C] font-semibold'
                      : isOpen
                        ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-[#F5F2E9] font-medium'
                        : 'text-zinc-600 dark:text-[#B8B5AC] font-medium hover:text-zinc-950 dark:hover:text-zinc-100 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/80'
                  }`}
                >
                  <span>{group.label}</span>
                  {activeChild && (
                    <span className="text-[11px] font-medium text-zinc-500 dark:text-[#B8B5AC]">
                      · {activeChild.label}
                    </span>
                  )}
                  {showOverdueBadge && (
                    <span className="tabular-nums text-[11px] font-semibold text-[#B91C1C] dark:text-red-300 bg-[#FEF2F2] dark:bg-red-500/20 border border-[#FECACA] dark:border-red-500/30 rounded-md px-1.5 leading-4">
                      {overdueCount}
                    </span>
                  )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC] transition-transform duration-150 ${
                      isOpen ? 'rotate-180 text-zinc-900 dark:text-[#F5F2E9]' : ''
                    }`}
                  />
                  {activeChild && (
                    <span
                      aria-hidden="true"
                      className="absolute left-2.5 right-2.5 -bottom-[11px] h-[2px] bg-zinc-950 dark:bg-[#FFE45C] rounded-full"
                    />
                  )}
                </button>

                {isOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 mt-2 w-72 bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl shadow-[0_16px_40px_-10px_rgba(24,24,27,0.16)] dark:shadow-[0_20px_50px_-10px_rgba(0,0,0,0.7)] p-2 z-50 space-y-2"
                  >
                    {group.sections.map((section, idx) => (
                      <div
                        key={section.subheading}
                        className={idx > 0 ? 'pt-2 border-t border-zinc-100 dark:border-[#3A3B40]' : ''}
                      >
                        <div className="px-2.5 py-1 text-[11px] font-semibold text-zinc-400 dark:text-zinc-500">
                          {section.subheading}
                        </div>
                        <div className="space-y-0.5">
                          {section.items.map((item) => {
                            const selected = activeTab === item.id;
                            const Icon = item.icon;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                role="menuitem"
                                onClick={() => handleSelect(item.id)}
                                className={`w-full px-2.5 py-2 rounded-lg flex items-start gap-2.5 text-left transition-colors cursor-pointer ${
                                  selected
                                    ? 'bg-[#FEF3B3]/70 dark:bg-[#FFE45C]/15 text-zinc-950 dark:text-[#FFE45C]'
                                    : 'text-zinc-700 dark:text-zinc-300 hover:bg-[#FAFAF6] dark:hover:bg-[#2A2B2F] hover:text-zinc-950 dark:hover:text-zinc-100'
                                }`}
                              >
                                <Icon className="w-4 h-4 mt-0.5 shrink-0 text-zinc-600 dark:text-[#B8B5AC]" />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className={`text-xs ${selected ? 'font-semibold' : 'font-medium'}`}>
                                      {item.label}
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      {item.id === 'tasks' && overdueCount > 0 && (
                                        <span className="tabular-nums text-[10px] font-semibold text-[#B91C1C] dark:text-red-300 bg-[#FEF2F2] dark:bg-red-500/20 border border-[#FECACA] dark:border-red-500/30 rounded px-1.5 py-0.25">
                                          {overdueCount} overdue
                                        </span>
                                      )}
                                      {selected && <Check className="w-3.5 h-3.5 text-zinc-900 dark:text-[#FFE45C]" />}
                                    </div>
                                  </div>
                                  <p className="text-[11px] text-zinc-500 dark:text-[#B8B5AC] mt-0.5 truncate">
                                    {item.description}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {/* 4. AI Hub (Direct Priority Link) */}
          <button
            type="button"
            onClick={() => handleSelect('ai-hub')}
            className={`relative px-3 py-2 rounded-lg text-[13px] whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'ai-hub'
                ? 'bg-[#FFE45C]/35 dark:bg-[#FFE45C]/15 text-zinc-950 dark:text-[#FFE45C] font-semibold'
                : 'text-zinc-600 dark:text-[#B8B5AC] font-medium hover:text-zinc-950 dark:hover:text-zinc-100 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/80'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-[#FFE45C]" />
            <span>AI Hub</span>
            {pendingApprovalsCount > 0 && (
              <span className="tabular-nums text-[11px] font-semibold text-[#1D4ED8] dark:text-blue-300 bg-[#EFF6FF] dark:bg-blue-500/20 border border-[#BFDBFE] dark:border-blue-500/30 rounded-md px-1.5 leading-4">
                {pendingApprovalsCount}
              </span>
            )}
            {activeTab === 'ai-hub' && (
              <span
                aria-hidden="true"
                className="absolute left-2.5 right-2.5 -bottom-[11px] h-[2px] bg-zinc-950 dark:bg-[#FFE45C] rounded-full"
              />
            )}
          </button>

          {/* 5. Workspace Dropdown (Import/Export, Settings, Help & Docs) */}
          {(() => {
            const group = NAV_GROUPS[2];
            const activeChild = groupContainsTab(group, activeTab);
            const isOpen = openMenu === 'workspace';
            return (
              <div className="relative">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-haspopup="menu"
                  onClick={() => setOpenMenu((cur) => (cur === 'workspace' ? null : 'workspace'))}
                  className={`relative px-3 py-2 rounded-lg text-[13px] whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    activeChild
                      ? 'bg-[#FFE45C]/35 dark:bg-[#FFE45C]/15 text-zinc-950 dark:text-[#FFE45C] font-semibold'
                      : isOpen
                        ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-[#F5F2E9] font-medium'
                        : 'text-zinc-600 dark:text-[#B8B5AC] font-medium hover:text-zinc-950 dark:hover:text-zinc-100 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/80'
                  }`}
                >
                  <span>{group.label}</span>
                  {activeChild && (
                    <span className="text-[11px] font-medium text-zinc-500 dark:text-[#B8B5AC]">
                      · {activeChild.label}
                    </span>
                  )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC] transition-transform duration-150 ${
                      isOpen ? 'rotate-180 text-zinc-900 dark:text-[#F5F2E9]' : ''
                    }`}
                  />
                  {activeChild && (
                    <span
                      aria-hidden="true"
                      className="absolute left-2.5 right-2.5 -bottom-[11px] h-[2px] bg-zinc-950 dark:bg-[#FFE45C] rounded-full"
                    />
                  )}
                </button>

                {isOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-72 bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl shadow-[0_16px_40px_-10px_rgba(24,24,27,0.16)] dark:shadow-[0_20px_50px_-10px_rgba(0,0,0,0.7)] p-2 z-50 space-y-2"
                  >
                    {group.sections.map((section, idx) => (
                      <div
                        key={section.subheading}
                        className={idx > 0 ? 'pt-2 border-t border-zinc-100 dark:border-[#3A3B40]' : ''}
                      >
                        <div className="px-2.5 py-1 text-[11px] font-semibold text-zinc-400 dark:text-zinc-500">
                          {section.subheading}
                        </div>
                        <div className="space-y-0.5">
                          {section.items.map((item) => {
                            const selected = activeTab === item.id;
                            const Icon = item.icon;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                role="menuitem"
                                onClick={() => handleSelect(item.id)}
                                className={`w-full px-2.5 py-2 rounded-lg flex items-start gap-2.5 text-left transition-colors cursor-pointer ${
                                  selected
                                    ? 'bg-[#FEF3B3]/70 dark:bg-[#FFE45C]/15 text-zinc-950 dark:text-[#FFE45C]'
                                    : 'text-zinc-700 dark:text-zinc-300 hover:bg-[#FAFAF6] dark:hover:bg-[#2A2B2F] hover:text-zinc-950 dark:hover:text-zinc-100'
                                }`}
                              >
                                <Icon className="w-4 h-4 mt-0.5 shrink-0 text-zinc-600 dark:text-[#B8B5AC]" />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className={`text-xs ${selected ? 'font-semibold' : 'font-medium'}`}>
                                      {item.label}
                                    </span>
                                    {selected && <Check className="w-3.5 h-3.5 text-zinc-900 dark:text-[#FFE45C]" />}
                                  </div>
                                  <p className="text-[11px] text-zinc-500 dark:text-[#B8B5AC] mt-0.5 truncate">
                                    {item.description}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </nav>

        {/* Zone 3: Search, Theme Toggle, Ask AI & Compact Account Dropdown */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex items-center gap-2 px-2.5 py-1.5 bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200/90 dark:border-[#55545A] hover:border-zinc-400 dark:hover:border-zinc-500 hover:bg-white dark:hover:bg-[#323338] rounded-lg text-xs text-zinc-500 dark:text-[#B8B5AC] hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Search...</span>
            <kbd className="hidden lg:inline font-mono-tabular text-[10px] text-zinc-500 dark:text-[#B8B5AC] bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#55545A] rounded px-1.5 py-0.5">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-2 rounded-lg bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200/90 dark:border-[#55545A] text-zinc-700 dark:text-[#FFE45C] hover:border-zinc-400 dark:hover:border-zinc-500 hover:bg-white dark:hover:bg-[#323338] transition-colors cursor-pointer shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onOpenAssistant}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FEF3B3] dark:bg-[#FFE45C] border border-[#18181B] dark:border-[#E2C033] shadow-[0_1px_0_#18181B] dark:shadow-[0_1px_0_#000] hover:bg-[#FFE45C] dark:hover:bg-[#FBE274] rounded-lg text-xs font-semibold text-zinc-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Bot className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Ask AI</span>
          </button>

          {/* Compact Account Dropdown */}
          <div className="relative hidden sm:block pl-1.5 border-l border-zinc-200 dark:border-[#3A3B40]">
            <button
              type="button"
              aria-expanded={openMenu === 'account'}
              aria-haspopup="menu"
              onClick={() => setOpenMenu((cur) => (cur === 'account' ? null : 'account'))}
              title={`${userEmail}${userRole ? ` (${userRole})` : ''}`}
              className="flex items-center gap-1.5 p-1 pr-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <div className="w-7 h-7 rounded-lg bg-[#FFE45C] border border-zinc-900/20 text-zinc-950 text-xs font-semibold flex items-center justify-center shrink-0">
                {userInitial}
              </div>
              <ChevronDown
                className={`w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC] transition-transform duration-150 ${
                  openMenu === 'account' ? 'rotate-180 text-zinc-900 dark:text-[#F5F2E9]' : ''
                }`}
              />
            </button>

            {openMenu === 'account' && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl shadow-[0_16px_40px_-10px_rgba(24,24,27,0.16)] dark:shadow-[0_20px_50px_-10px_rgba(0,0,0,0.7)] p-2 z-50"
              >
                <div className="px-2.5 py-2 border-b border-zinc-100 dark:border-[#3A3B40]">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-[#F5F2E9] truncate">{userEmail}</div>
                  {userRole && (
                    <div className="text-[11px] text-zinc-500 dark:text-[#B8B5AC] mt-0.5">
                      Workspace role · {userRole}
                    </div>
                  )}
                </div>
                <div className="py-1 space-y-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleSelect('settings')}
                    className="w-full px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-[#FAFAF6] dark:hover:bg-[#2A2B2F] hover:text-zinc-950 dark:hover:text-zinc-100 flex items-center gap-2 cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC]" />
                    <span>Workspace Settings</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleSelect('help-docs')}
                    className="w-full px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-[#FAFAF6] dark:hover:bg-[#2A2B2F] hover:text-zinc-950 dark:hover:text-zinc-100 flex items-center gap-2 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC]" />
                    <span>Help &amp; AI Setup Docs</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onToggleTheme();
                      setOpenMenu(null);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-[#FAFAF6] dark:hover:bg-[#2A2B2F] hover:text-zinc-950 dark:hover:text-zinc-100 flex items-center gap-2 cursor-pointer"
                  >
                    {theme === 'dark' ? (
                      <Sun className="w-3.5 h-3.5 text-[#FFE45C]" />
                    ) : (
                      <Moon className="w-3.5 h-3.5 text-zinc-500" />
                    )}
                    <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
                  </button>
                </div>
                <div className="pt-1 border-t border-zinc-100 dark:border-[#3A3B40]">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenMenu(null);
                      onSignOut();
                    }}
                    className="w-full px-2.5 py-2 rounded-lg text-xs font-medium text-[#B91C1C] dark:text-red-400 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="lg:hidden p-2 rounded-lg bg-[#FAFAF6] dark:bg-[#2A2B2F] border border-zinc-200 dark:border-[#55545A] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile/Tablet Menu Organized Under Subheadings */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] px-4 py-4 space-y-4 shadow-lg max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleSelect('overview')}
              className={`px-3 py-2 text-left text-xs rounded-lg border inline-flex items-center gap-2 cursor-pointer ${
                activeTab === 'overview'
                  ? 'bg-[#FFE45C]/40 dark:bg-[#FFE45C]/20 border-zinc-900 dark:border-[#FFE45C] text-zinc-950 dark:text-[#FFE45C] font-semibold'
                  : 'bg-[#FAFAF6] dark:bg-[#2A2B2F] border-zinc-200 dark:border-[#55545A] text-zinc-700 dark:text-zinc-300 font-medium'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Overview</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelect('ai-hub')}
              className={`px-3 py-2 text-left text-xs rounded-lg border inline-flex items-center gap-2 cursor-pointer ${
                activeTab === 'ai-hub'
                  ? 'bg-[#FFE45C]/40 dark:bg-[#FFE45C]/20 border-zinc-900 dark:border-[#FFE45C] text-zinc-950 dark:text-[#FFE45C] font-semibold'
                  : 'bg-[#FAFAF6] dark:bg-[#2A2B2F] border-zinc-200 dark:border-[#55545A] text-zinc-700 dark:text-zinc-300 font-medium'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-[#FFE45C]" />
              <span>
                AI Hub{pendingApprovalsCount > 0 ? ` (${pendingApprovalsCount})` : ''}
              </span>
            </button>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 pt-2 border-t border-zinc-100 dark:border-[#3A3B40]">
            {NAV_GROUPS.map((group) => (
              <div key={group.id} className="space-y-2.5">
                {group.sections.map((section) => (
                  <div key={section.subheading} className="space-y-1">
                    <div className="text-[11px] font-semibold text-zinc-400 dark:text-zinc-500 px-1">
                      {group.label} · {section.subheading}
                    </div>
                    <div className="space-y-1">
                      {section.items.map((item) => {
                        const active = activeTab === item.id;
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelect(item.id)}
                            className={`w-full px-3 py-2 text-left text-xs rounded-lg border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#FFE45C]/40 dark:bg-[#FFE45C]/20 border-zinc-900 dark:border-[#FFE45C] text-zinc-950 dark:text-[#FFE45C] font-semibold'
                                : 'bg-[#FAFAF6] dark:bg-[#2A2B2F] border-zinc-200 dark:border-[#55545A] text-zinc-700 dark:text-zinc-300 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2">
                              <Icon className="w-3.5 h-3.5" />
                              <span>{item.label}</span>
                            </span>
                            {item.id === 'tasks' && overdueCount > 0 && (
                              <span className="tabular-nums text-[10px] font-semibold text-[#B91C1C] dark:text-red-400">
                                {overdueCount}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-zinc-200 dark:border-[#3A3B40] flex items-center justify-between text-xs text-zinc-500 dark:text-[#B8B5AC]">
            <span className="truncate">
              {userEmail} {userRole ? `· ${userRole}` : ''}
            </span>
            <button
              type="button"
              onClick={onSignOut}
              className="px-3 py-1.5 rounded-lg bg-[#FEF2F2] dark:bg-red-950/50 text-[#B91C1C] dark:text-red-400 font-medium hover:bg-[#FEE2E2] dark:hover:bg-red-950 cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
