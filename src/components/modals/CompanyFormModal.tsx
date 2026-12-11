import React, { useEffect, useState } from 'react';
import {
  BUSINESS_PIPELINE_STAGES,
  DATA_QUALITY_LEVELS,
  PRIORITY_LEVELS,
  type Company,
} from '../../types/crm';
import { isValidEmail } from '../../lib/validators';
import { Modal } from '../ui/NotebookPrimitives';

const EMPTY_FORM: Partial<Company> = {
  name: '',
  region: '',
  country: '',
  cityBase: '',
  businessCategory: '',
  servicesMarket: '',
  technologySkills: '',
  officialWebsite: '',
  contactEnquiryPage: '',
  publicGeneralEmail: '',
  publicCareersHrEmail: '',
  publicPhone: '',
  publicFounderLeader: '',
  publicRole: '',
  publicDirectContact: '',
  remoteFromIndiaStatus: '',
  hiringEvidenceRole: '',
  sourceVerificationUrl: '',
  notes: '',
  linkedinCompanySearch: '',
  contactDataQuality: 'Needs Verification',
  suggestedOutreachRoute: '',
  igsPriority: 'Medium',
  pipelineStage: 'New Lead',
  outreachStatus: 'Not Contacted',
  assignedOwner: '',
  nextAction: '',
  nextFollowUpDate: '',
  lastContactedDate: '',
  tags: [],
};

export function CompanyFormModal({
  open,
  onClose,
  initialCompany,
  outreachStages,
  defaultOwner,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  initialCompany?: Company | null;
  outreachStages: string[];
  defaultOwner: string;
  onSave: (data: Partial<Company>, existing?: Company | null) => Promise<void>;
}) {
  const [form, setForm] = useState<Partial<Company>>(EMPTY_FORM);
  const [tagsText, setTagsText] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      if (initialCompany) {
        setForm({ ...initialCompany });
        setTagsText((initialCompany.tags || []).join(', '));
      } else {
        setForm({ ...EMPTY_FORM, assignedOwner: defaultOwner });
        setTagsText('');
      }
      setError('');
    }
  }, [open, initialCompany, defaultOwner]);

  const setField = (key: keyof Company, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name?.trim()) {
      setError('Company name is required.');
      return;
    }
    if (form.publicGeneralEmail && !isValidEmail(form.publicGeneralEmail)) {
      setError('Public General Email does not look like a valid email address.');
      return;
    }
    if (form.publicCareersHrEmail && !isValidEmail(form.publicCareersHrEmail)) {
      setError('Public Careers / HR Email does not look like a valid email address.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      await onSave({ ...form, tags }, initialCompany);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save company.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialCompany ? 'Edit Company' : 'Add New Company'}
      accentColor="yellow"
      maxWidth="max-w-4xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="p-3.5 bg-[#FEF2F2] dark:bg-red-500/15 border border-[#FECACA] dark:border-red-500/35 rounded-lg text-xs font-medium text-[#B91C1C] dark:text-red-400">
            {error}
          </div>
        )}

        {/* Section 1: Core Identity */}
        <div className="bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl p-5 space-y-4">
          <div className="text-sm font-semibold text-zinc-900 dark:text-[#F5F2E9] border-b border-zinc-100 dark:border-[#3A3B40]/80 pb-2">
            1. Company Overview &amp; Location
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <label className="block sm:col-span-2 lg:col-span-1">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Company Name *</span>
              <input
                type="text"
                required
                value={form.name || ''}
                onChange={(e) => setField('name', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
                placeholder="e.g. Kinetic Spatial Labs"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Business Category</span>
              <input
                type="text"
                value={form.businessCategory || ''}
                onChange={(e) => setField('businessCategory', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
                placeholder="Experiential Tech / Game Studio"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Region</span>
              <input
                type="text"
                value={form.region || ''}
                onChange={(e) => setField('region', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
                placeholder="South Asia / Europe / North America"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Country</span>
              <input
                type="text"
                value={form.country || ''}
                onChange={(e) => setField('country', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
                placeholder="India / UK / USA"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">City / Base</span>
              <input
                type="text"
                value={form.cityBase || ''}
                onChange={(e) => setField('cityBase', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
                placeholder="Bengaluru"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Tags (comma separated)</span>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
                placeholder="Unity, AR/VR, Co-Dev"
              />
            </label>
            <label className="block sm:col-span-2 lg:col-span-3">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Services / Market</span>
              <input
                type="text"
                value={form.servicesMarket || ''}
                onChange={(e) => setField('servicesMarket', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block sm:col-span-2 lg:col-span-3">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Technology / Skills</span>
              <input
                type="text"
                value={form.technologySkills || ''}
                onChange={(e) => setField('technologySkills', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
                placeholder="Unity, Unreal Engine 5, TouchDesigner, WebGL"
              />
            </label>
          </div>
        </div>

        {/* Section 2: Public Contact & Links */}
        <div className="bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl p-5 space-y-4">
          <div className="text-sm font-semibold text-zinc-900 dark:text-[#F5F2E9] border-b border-zinc-100 dark:border-[#3A3B40]/80 pb-2">
            2. Verified Public Contact Information &amp; Links
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Official Website</span>
              <input
                type="text"
                value={form.officialWebsite || ''}
                onChange={(e) => setField('officialWebsite', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
                placeholder="https://..."
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Contact / Enquiry Page</span>
              <input
                type="text"
                value={form.contactEnquiryPage || ''}
                onChange={(e) => setField('contactEnquiryPage', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">LinkedIn Company Search</span>
              <input
                type="text"
                value={form.linkedinCompanySearch || ''}
                onChange={(e) => setField('linkedinCompanySearch', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Public General Email</span>
              <input
                type="email"
                value={form.publicGeneralEmail || ''}
                onChange={(e) => setField('publicGeneralEmail', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm font-mono-tabular"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Public Careers / HR Email</span>
              <input
                type="email"
                value={form.publicCareersHrEmail || ''}
                onChange={(e) => setField('publicCareersHrEmail', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm font-mono-tabular"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Public Phone</span>
              <input
                type="text"
                value={form.publicPhone || ''}
                onChange={(e) => setField('publicPhone', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm font-mono-tabular"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Public Founder / Leader</span>
              <input
                type="text"
                value={form.publicFounderLeader || ''}
                onChange={(e) => setField('publicFounderLeader', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Public Role</span>
              <input
                type="text"
                value={form.publicRole || ''}
                onChange={(e) => setField('publicRole', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Public Direct Contact</span>
              <input
                type="text"
                value={form.publicDirectContact || ''}
                onChange={(e) => setField('publicDirectContact', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
          </div>
        </div>

        {/* Section 3: Business Development & Research */}
        <div className="bg-white dark:bg-[#202124] border border-zinc-200 dark:border-[#3A3B40] rounded-xl p-5 space-y-4">
          <div className="text-sm font-semibold text-zinc-900 dark:text-[#F5F2E9] border-b border-zinc-100 dark:border-[#3A3B40]/80 pb-2">
            3. Business Development, Hiring Evidence &amp; Research
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">IGS Priority</span>
              <select
                value={form.igsPriority || 'Medium'}
                onChange={(e) => setField('igsPriority', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
              >
                {PRIORITY_LEVELS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Pipeline Stage</span>
              <select
                value={form.pipelineStage || 'New Lead'}
                onChange={(e) => setField('pipelineStage', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
              >
                {BUSINESS_PIPELINE_STAGES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Outreach Status</span>
              <select
                value={form.outreachStatus || 'Not Contacted'}
                onChange={(e) => setField('outreachStatus', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
              >
                {outreachStages.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Contact Data Quality</span>
              <select
                value={form.contactDataQuality || 'Needs Verification'}
                onChange={(e) => setField('contactDataQuality', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
              >
                {DATA_QUALITY_LEVELS.map((q) => (
                  <option key={q} value={q}>{q}</option>
                ))}
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Suggested Outreach Route</span>
              <input
                type="text"
                value={form.suggestedOutreachRoute || ''}
                onChange={(e) => setField('suggestedOutreachRoute', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Assigned Owner</span>
              <input
                type="text"
                value={form.assignedOwner || ''}
                onChange={(e) => setField('assignedOwner', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Next Follow-up Date</span>
              <input
                type="date"
                value={form.nextFollowUpDate || ''}
                onChange={(e) => setField('nextFollowUpDate', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm font-mono-tabular"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Next Action</span>
              <input
                type="text"
                value={form.nextAction || ''}
                onChange={(e) => setField('nextAction', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Remote-from-India Status</span>
              <input
                type="text"
                value={form.remoteFromIndiaStatus || ''}
                onChange={(e) => setField('remoteFromIndiaStatus', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Hiring Evidence / Role</span>
              <input
                type="text"
                value={form.hiringEvidenceRole || ''}
                onChange={(e) => setField('hiringEvidenceRole', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Source / Verification URL</span>
              <input
                type="text"
                value={form.sourceVerificationUrl || ''}
                onChange={(e) => setField('sourceVerificationUrl', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
            <label className="block sm:col-span-2 lg:col-span-4">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 block mb-1.5">Internal Research Notes</span>
              <textarea
                rows={3}
                value={form.notes || ''}
                onChange={(e) => setField('notes', e.target.value)}
                className="nb-input w-full px-3 py-2 text-sm"
              />
            </label>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="nb-btn px-4 py-2 bg-white dark:bg-[#202124] text-sm text-zinc-700 dark:text-zinc-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="nb-btn-primary px-5 py-2 text-sm cursor-pointer"
          >
            {saving ? 'Saving...' : initialCompany ? 'Save Changes' : 'Create Company'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
