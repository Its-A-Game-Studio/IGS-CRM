import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { CONTACT_TYPES, type Company, type Contact } from '../../types/crm';
import { exportContacts } from '../../lib/excelService';
import { formatShortDate, isOverdueDate, isValidEmail } from '../../lib/validators';
import { ConfirmDialog, EmptyState, Modal, SafeLink, StatusTag } from '../ui/NotebookPrimitives';

const EMPTY_CONTACT: Partial<Contact> = {
  companyId: '',
  companyName: '',
  fullName: '',
  designation: '',
  department: '',
  email: '',
  phone: '',
  linkedinProfile: '',
  contactType: 'Founder',
  contactSource: '',
  relationshipStatus: 'New',
  lastContacted: '',
  nextFollowUp: '',
  notes: '',
};

function getRelationshipTone(status: string): 'success' | 'info' | 'accent' | 'neutral' {
  if (status === 'Partner / Client' || status === 'Active Discussion') return 'success';
  if (status === 'Warm') return 'accent';
  if (status === 'Contacted') return 'info';
  return 'neutral';
}

export function ContactsView({
  contacts,
  companies,
  prefillCompany,
  onClearPrefill,
  onSaveContact,
  onDeleteContact,
  onOpenCompany,
}: {
  contacts: Contact[];
  companies: Company[];
  prefillCompany?: Company | null;
  onClearPrefill?: () => void;
  onSaveContact: (data: Partial<Contact>, existing?: Contact | null) => Promise<void>;
  onDeleteContact: (contact: Contact) => Promise<void>;
  onOpenCompany: (company: Company) => void;
}) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [form, setForm] = useState<Partial<Contact>>(EMPTY_CONTACT);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Contact | null>(null);

  useEffect(() => {
    if (prefillCompany) {
      setEditing(null);
      setForm({
        ...EMPTY_CONTACT,
        companyId: prefillCompany.id,
        companyName: prefillCompany.name,
      });
      setError('');
      setModalOpen(true);
      onClearPrefill?.();
    }
  }, [prefillCompany, onClearPrefill]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (q) {
        const hay = [c.fullName, c.companyName, c.designation, c.department, c.email, c.phone, c.notes]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (typeFilter && c.contactType !== typeFilter) return false;
      if (companyFilter && c.companyId !== companyFilter) return false;
      return true;
    });
  }, [contacts, search, typeFilter, companyFilter]);

  const openNew = () => {
    setEditing(null);
    setForm(EMPTY_CONTACT);
    setError('');
    setModalOpen(true);
  };

  const openEdit = (c: Contact) => {
    setEditing(c);
    setForm({ ...c });
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName?.trim()) {
      setError('Full name is required.');
      return;
    }
    if (form.email && !isValidEmail(form.email)) {
      setError('Please enter a valid verified email address or leave blank.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const matched = companies.find((c) => c.id === form.companyId);
      await onSaveContact(
        {
          ...form,
          companyName: matched ? matched.name : form.companyName || '',
        },
        editing,
      );
      setModalOpen(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save contact.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-[#3A3B40]">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-[#B8B5AC] mb-1 tabular-nums">
            Decision-Makers &amp; HR Directory · {filtered.length.toLocaleString()} Contacts
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-[#F5F2E9]">Contacts</h1>
          <p className="text-sm text-zinc-500 dark:text-[#B8B5AC] mt-1">
            Store multiple verified contacts per company. Never assume or guess personal email addresses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => exportContacts(filtered, 'xlsx')}
            className="nb-btn px-3.5 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-zinc-500 dark:text-[#B8B5AC]" />
            <span>Export Contacts</span>
          </button>
          <button
            type="button"
            onClick={openNew}
            className="nb-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Contact</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="nb-card p-4 grid sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, role, phone..."
            className="nb-input w-full pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="nb-input px-3 py-2 text-xs">
          <option value="">All Contact Types</option>
          {CONTACT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select value={companyFilter} onChange={(e) => setCompanyFilter(e.target.value)} className="nb-input px-3 py-2 text-xs">
          <option value="">All Companies</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No contacts found"
          description="Add verified decision-makers, studio founders, HR leads, or hiring managers connected to your companies."
          actionLabel="Add First Contact"
          onAction={openNew}
        />
      ) : (
        <div className="nb-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAFAF6] dark:bg-[#2A2B2F] border-b border-zinc-200 dark:border-[#3A3B40] font-medium text-zinc-500 dark:text-[#B8B5AC]">
                  <th className="py-3 px-4 font-medium">Full Name</th>
                  <th className="py-3 px-4 font-medium">Company</th>
                  <th className="py-3 px-4 font-medium">Designation / Type</th>
                  <th className="py-3 px-4 font-medium">Email &amp; Phone</th>
                  <th className="py-3 px-4 font-medium">LinkedIn</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Next Follow-up</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-[#34353A]">
                {filtered.map((c) => {
                  const linkedCompany = companies.find((cmp) => cmp.id === c.companyId);
                  const overdue = isOverdueDate(c.nextFollowUp);
                  return (
                    <tr key={c.id} className="hover:bg-[#FAFAF6]/80 dark:hover:bg-[#2A2B2F] transition-colors">
                      <td className="py-3 px-4 font-semibold text-sm text-zinc-900 dark:text-[#F5F2E9] whitespace-nowrap">
                        {c.fullName}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {linkedCompany ? (
                          <button
                            type="button"
                            onClick={() => onOpenCompany(linkedCompany)}
                            className="font-medium text-zinc-800 dark:text-zinc-200 hover:text-[#1D4ED8] dark:hover:text-blue-300 hover:underline underline-offset-2 cursor-pointer"
                          >
                            {linkedCompany.name}
                          </button>
                        ) : (
                          <span className="text-zinc-600 dark:text-[#B8B5AC]">{c.companyName || '—'}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-zinc-800 dark:text-zinc-200 font-medium">{c.designation || '—'}</div>
                        <div className="text-zinc-500 dark:text-[#B8B5AC] mt-0.5">
                          {c.contactType}
                          {c.department ? ` · ${c.department}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono-tabular whitespace-nowrap">
                        {c.email ? (
                          <div className="flex items-center gap-1.5 text-zinc-800 dark:text-zinc-200">
                            <span>{c.email}</span>
                            <button
                              type="button"
                              onClick={async () => {
                                await navigator.clipboard.writeText(c.email);
                                setCopiedId(c.id);
                                setTimeout(() => setCopiedId(null), 1500);
                              }}
                              aria-label="Copy email"
                              className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 dark:text-[#B8B5AC] hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                            >
                              {copiedId === c.id ? <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        ) : (
                          <span className="text-zinc-400">No email</span>
                        )}
                        {c.phone && <div className="text-zinc-500 dark:text-[#B8B5AC] mt-0.5">{c.phone}</div>}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <SafeLink href={c.linkedinProfile} label="Profile" />
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusTag tone={getRelationshipTone(c.relationshipStatus)}>
                          {c.relationshipStatus}
                        </StatusTag>
                      </td>
                      <td className="py-3 px-4 font-mono-tabular whitespace-nowrap">
                        {overdue ? (
                          <StatusTag tone="danger">{formatShortDate(c.nextFollowUp)}</StatusTag>
                        ) : (
                          <span className="text-zinc-500 dark:text-[#B8B5AC]">{formatShortDate(c.nextFollowUp)}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            className="p-1.5 rounded-lg border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] text-zinc-600 dark:text-[#B8B5AC] hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-50 dark:hover:bg-[#2A2B2F] transition-colors cursor-pointer"
                            aria-label={`Edit ${c.fullName}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            className="p-1.5 rounded-lg border border-zinc-200 dark:border-[#3A3B40] bg-white dark:bg-[#202124] text-zinc-500 dark:text-[#B8B5AC] hover:text-[#B91C1C] dark:hover:text-red-300 hover:bg-[#FEF2F2] dark:hover:bg-red-950/40 hover:border-[#FECACA] dark:hover:border-red-500/40 transition-colors cursor-pointer"
                            aria-label={`Delete ${c.fullName}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Contact Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Contact' : 'Add Contact'}
        accentColor="blue"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 bg-[#FEF2F2] dark:bg-red-500/15 border border-[#FECACA] dark:border-red-500/35 rounded-lg text-xs font-medium text-[#B91C1C] dark:text-red-400">
              {error}
            </div>
          )}
          <div className="bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl p-5 grid sm:grid-cols-2 gap-3.5">
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Full Name *</span>
              <input
                type="text"
                required
                value={form.fullName || ''}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Linked Company</span>
              <select
                value={form.companyId || ''}
                onChange={(e) => {
                  const found = companies.find((c) => c.id === e.target.value);
                  setForm((f) => ({ ...f, companyId: e.target.value, companyName: found?.name || '' }));
                }}
                className="nb-input w-full px-3 py-2 text-sm"
              >
                <option value="">Select company...</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Designation</span>
              <input
                type="text"
                value={form.designation || ''}
                onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Department</span>
              <input
                type="text"
                value={form.department || ''}
                onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Verified Email (Leave blank if unverified)</span>
              <input
                type="email"
                value={form.email || ''}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm font-mono-tabular"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Phone</span>
              <input
                type="text"
                value={form.phone || ''}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm font-mono-tabular"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Contact Type</span>
              <select
                value={form.contactType || 'Other'}
                onChange={(e) => setForm((f) => ({ ...f, contactType: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm"
              >
                {CONTACT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Relationship Status</span>
              <select
                value={form.relationshipStatus || 'New'}
                onChange={(e) => setForm((f) => ({ ...f, relationshipStatus: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm"
              >
                {['New', 'Contacted', 'Warm', 'Active Discussion', 'Partner / Client', 'Dormant'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">LinkedIn Profile URL</span>
              <input
                type="text"
                value={form.linkedinProfile || ''}
                onChange={(e) => setForm((f) => ({ ...f, linkedinProfile: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Contact Source</span>
              <input
                type="text"
                value={form.contactSource || ''}
                onChange={(e) => setForm((f) => ({ ...f, contactSource: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm"
                placeholder="Company website / LinkedIn / Referral"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Last Contacted</span>
              <input
                type="date"
                value={form.lastContacted || ''}
                onChange={(e) => setForm((f) => ({ ...f, lastContacted: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm font-mono-tabular"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Next Follow-up</span>
              <input
                type="date"
                value={form.nextFollowUp || ''}
                onChange={(e) => setForm((f) => ({ ...f, nextFollowUp: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm font-mono-tabular"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Notes</span>
              <textarea
                rows={3}
                value={form.notes || ''}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2.5 pt-1">
            <button type="button" onClick={() => setModalOpen(false)} className="nb-btn px-4 py-2 bg-white dark:bg-[#202124] text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="nb-btn-primary px-4 py-2 text-xs cursor-pointer">
              {saving ? 'Saving...' : editing ? 'Save Contact' : 'Create Contact'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Contact"
        message={`Delete contact "${deleteTarget?.fullName}" permanently?`}
        onConfirm={() => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (target) void onDeleteContact(target);
        }}
      />
    </div>
  );
}
