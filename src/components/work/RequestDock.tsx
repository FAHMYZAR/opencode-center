'use client';

import { useEffect, useState } from 'react';

import { X } from 'lucide-react';

import type { PendingForm, PendingPermission } from '@/hooks/useWork';

interface RequestDockProps {
  forms: PendingForm[];
  permissions: PendingPermission[];
  onReplyForm: (formId: string, answer: Record<string, unknown>) => Promise<void>;
  onDismissForm: (formId: string) => Promise<void>;
  onReplyPermission: (
    requestId: string,
    decision: 'once' | 'always' | 'reject'
  ) => Promise<void>;
}

const CUSTOM = '__custom__';

function FormCard({
  form,
  onReplyForm,
  onDismissForm,
}: {
  form: PendingForm;
  onReplyForm: RequestDockProps['onReplyForm'];
  onDismissForm: RequestDockProps['onDismissForm'];
}) {
  const [page, setPage] = useState(0);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [customText, setCustomText] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);

  // Form berganti -> mulai dari halaman pertama dengan jawaban kosong.
  useEffect(() => {
    setPage(0);
    setAnswers({});
    setCustomText({});
    setSending(false);
  }, [form.id]);

  const field = form.fields[page];
  if (!field) return null;
  const multi = field.type === 'multiselect';
  const selected = answers[field.key];
  const selectedList = Array.isArray(selected) ? (selected as string[]) : [];
  const singleValue = typeof selected === 'string' ? selected : '';
  const isCustom = multi
    ? selectedList.includes(CUSTOM)
    : singleValue === CUSTOM;
  const customValue = customText[field.key] ?? '';

  const setSingle = (value: string) =>
    setAnswers((prev) => ({ ...prev, [field.key]: value }));
  const toggleMulti = (value: string) =>
    setAnswers((prev) => {
      const cur = Array.isArray(prev[field.key]) ? (prev[field.key] as string[]) : [];
      return {
        ...prev,
        [field.key]: cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value],
      };
    });

  const answered = multi
    ? selectedList.filter((v) => v !== CUSTOM).length > 0 || (isCustom && customValue.trim() !== '')
    : field.type === 'boolean'
      ? typeof selected === 'boolean'
      : isCustom
        ? customValue.trim() !== ''
        : singleValue !== '' || (field.options.length === 0 && customValue.trim() !== '');
  const canProceed = answered || !field.required;

  const finalAnswer = (): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const f of form.fields) {
      const raw = answers[f.key];
      if (raw === undefined) continue;
      if (Array.isArray(raw)) {
        const values = raw
          .filter((v) => v !== CUSTOM)
          .concat(raw.includes(CUSTOM) && customText[f.key]?.trim() ? [customText[f.key].trim()] : []);
        if (values.length) out[f.key] = values;
      } else if (raw === CUSTOM) {
        const text = customText[f.key]?.trim();
        if (text) out[f.key] = f.type === 'number' || f.type === 'integer' ? Number(text) : text;
      } else if (f.options.length === 0 && typeof raw === 'string') {
        out[f.key] = f.type === 'number' || f.type === 'integer' ? Number(raw) : raw;
      } else {
        out[f.key] = raw;
      }
    }
    return out;
  };

  const next = async () => {
    if (page < form.fields.length - 1) {
      setPage(page + 1);
      return;
    }
    setSending(true);
    await onReplyForm(form.id, finalAnswer());
    setSending(false);
  };

  return (
    <div className="rounded-2xl bg-[#101012] border border-white/10 px-4 py-3.5 space-y-3">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-[11px] uppercase tracking-wide text-amber-300/90">Butuh jawabanmu</p>
          <p className="text-sm font-medium text-zinc-100 mt-0.5">
            {form.title || 'Pertanyaan dari agent'}
            {form.fields.length > 1 && (
              <span className="ml-2 text-xs font-normal text-zinc-500">
                {page + 1} dari {form.fields.length}
              </span>
            )}
          </p>
        </div>
        <button
          onClick={() => void onDismissForm(form.id)}
          aria-label="Tutup pertanyaan"
          className="p-1 rounded-full text-zinc-500 hover:bg-white/10 hover:text-zinc-200 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div>
        <p className="text-sm text-zinc-200">{field.title}</p>
        {field.description && <p className="text-sm text-zinc-500 mt-0.5">{field.description}</p>}
      </div>

      {field.type === 'boolean' ? (
        <div className="flex gap-2">
          {[
            { label: 'Ya', value: true },
            { label: 'Tidak', value: false },
          ].map((opt) => (
            <button
              key={opt.label}
              onClick={() => setAnswers((prev) => ({ ...prev, [field.key]: opt.value }))}
              className={`px-4 py-2 rounded-full text-sm border transition-colors ${
                selected === opt.value
                  ? 'bg-white text-black border-white font-medium'
                  : 'bg-white/5 text-zinc-200 border-white/10 hover:border-white/25'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      ) : field.options.length > 0 ? (
        <div className="space-y-1">
          {field.options.map((opt) => {
            const active = multi ? selectedList.includes(opt.value) : singleValue === opt.value;
            return (
              <button
                key={opt.value}
                onClick={() => (multi ? toggleMulti(opt.value) : setSingle(opt.value))}
                className={`w-full flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-left border transition-colors ${
                  active
                    ? 'bg-white/10 border-white/30'
                    : 'bg-white/[0.03] border-white/5 hover:border-white/15'
                }`}
              >
                <span
                  className={`mt-0.5 w-4 h-4 shrink-0 ${
                    multi ? 'rounded-[4px]' : 'rounded-full'
                  } border ${active ? 'bg-white border-white' : 'border-zinc-500'}`}
                />
                <span className="min-w-0">
                  <span className="block text-sm text-zinc-100">{opt.label}</span>
                  {opt.description && (
                    <span className="block text-xs text-zinc-500 mt-0.5">{opt.description}</span>
                  )}
                </span>
              </button>
            );
          })}
          {field.custom && (
            <button
              onClick={() => (multi ? toggleMulti(CUSTOM) : setSingle(CUSTOM))}
              className={`w-full flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-left border transition-colors ${
                isCustom
                  ? 'bg-white/10 border-white/30'
                  : 'bg-white/[0.03] border-white/5 hover:border-white/15'
              }`}
            >
              <span
                className={`mt-0.5 w-4 h-4 shrink-0 ${
                  multi ? 'rounded-[4px]' : 'rounded-full'
                } border ${isCustom ? 'bg-white border-white' : 'border-zinc-500'}`}
              />
              <span className="text-sm text-zinc-100">Jawaban sendiri…</span>
            </button>
          )}
          {isCustom && (
            <input
              autoFocus
              value={customValue}
              onChange={(e) => setCustomText((prev) => ({ ...prev, [field.key]: e.target.value }))}
              placeholder="Tulis jawabanmu"
              className="w-full bg-[#0a0a0b] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-white/30"
            />
          )}
        </div>
      ) : (
        <input
          value={typeof selected === 'string' ? selected : ''}
          onChange={(e) => setSingle(e.target.value)}
          placeholder="Tulis jawabanmu"
          inputMode={field.type === 'number' || field.type === 'integer' ? 'numeric' : undefined}
          className="w-full bg-[#0a0a0b] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-white/30"
        />
      )}

      <div className="flex justify-end">
        <button
          onClick={() => void next()}
          disabled={!canProceed || sending}
          className="rounded-full bg-white text-black text-sm font-medium px-4 py-2 disabled:opacity-40"
        >
          {page < form.fields.length - 1 ? 'Lanjut' : 'Kirim jawaban'}
        </button>
      </div>
    </div>
  );
}

function PermissionCard({
  permission,
  onReplyPermission,
}: {
  permission: PendingPermission;
  onReplyPermission: RequestDockProps['onReplyPermission'];
}) {
  const [sending, setSending] = useState(false);
  const decide = async (decision: 'once' | 'always' | 'reject') => {
    setSending(true);
    await onReplyPermission(permission.id, decision);
    setSending(false);
  };
  return (
    <div className="rounded-2xl bg-[#101012] border border-white/10 px-4 py-3.5 space-y-3">
      <div>
        <p className="text-[11px] uppercase tracking-wide text-amber-300/90">Izin diperlukan</p>
        <p className="text-sm font-medium text-zinc-100 mt-0.5">{permission.action}</p>
        {permission.resources.length > 0 && (
          <p className="text-xs text-zinc-500 font-mono mt-1 break-all">
            {permission.resources.join(', ')}
          </p>
        )}
      </div>
      {permission.filePreview && (
        <details className="rounded-xl bg-[#0a0a0b] border border-white/5 px-3 py-2">
          <summary className="text-xs text-zinc-400 cursor-pointer">
            Perubahan: {permission.filePreview.file}
          </summary>
          <pre className="text-[11px] leading-relaxed text-zinc-400 font-mono overflow-x-auto max-h-48 overflow-y-auto mt-2 whitespace-pre">
            {permission.filePreview.patch}
          </pre>
        </details>
      )}
      <div className="flex gap-2 justify-end">
        <button
          onClick={() => void decide('reject')}
          disabled={sending}
          className="rounded-full text-sm text-red-300 border border-red-500/30 hover:bg-red-500/10 px-4 py-2 disabled:opacity-40"
        >
          Tolak
        </button>
        <button
          onClick={() => void decide('always')}
          disabled={sending}
          className="rounded-full text-sm text-zinc-100 bg-white/5 border border-white/10 hover:border-white/25 px-4 py-2 disabled:opacity-40"
        >
          Selalu
        </button>
        <button
          onClick={() => void decide('once')}
          disabled={sending}
          className="rounded-full bg-white text-black text-sm font-medium px-4 py-2 disabled:opacity-40"
        >
          Sekali
        </button>
      </div>
    </div>
  );
}

/**
 * Dock request menunggu di atas composer: form pertanyaan didahulukan,
 * lalu permission — satu kartu dalam satu waktu, seperti aplikasi resmi.
 */
export default function RequestDock({
  forms,
  permissions,
  onReplyForm,
  onDismissForm,
  onReplyPermission,
}: RequestDockProps) {
  if (forms.length > 0) {
    return (
      <FormCard form={forms[0]} onReplyForm={onReplyForm} onDismissForm={onDismissForm} />
    );
  }
  if (permissions.length > 0) {
    return <PermissionCard permission={permissions[0]} onReplyPermission={onReplyPermission} />;
  }
  return null;
}
