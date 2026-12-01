'use client';

import { useState } from 'react';
import {
  Bot,
  Check,
  ChevronRight,
  FilePen,
  FilePlus2,
  FileText,
  FolderSearch,
  Globe,
  ListTodo,
  Loader2,
  Search,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import type { OcPart } from '@/hooks/useWork';

const TOOL_UI: Record<string, { icon: LucideIcon; label: string }> = {
  shell: { icon: Terminal, label: 'Shell' },
  read: { icon: FileText, label: 'Baca file' },
  edit: { icon: FilePen, label: 'Edit file' },
  write: { icon: FilePlus2, label: 'Tulis file' },
  grep: { icon: Search, label: 'Cari teks' },
  glob: { icon: FolderSearch, label: 'Cari file' },
  task: { icon: Bot, label: 'Subagent' },
  webfetch: { icon: Globe, label: 'Ambil halaman web' },
  websearch: { icon: Globe, label: 'Cari di web' },
  todowrite: { icon: ListTodo, label: 'Perbarui rencana' },
};

function summarize(part: OcPart): string {
  const input = part.state?.input ?? {};
  const pick = (...keys: string[]) => {
    for (const k of keys) {
      const v = input[k];
      if (typeof v === 'string' && v.trim()) return v;
    }
    return '';
  };
  switch (part.name) {
    case 'shell':
      return pick('command');
    case 'read':
    case 'edit':
    case 'write':
      return pick('filePath', 'path', 'file');
    case 'grep':
    case 'glob':
      return pick('pattern');
    case 'task':
      return pick('description', 'prompt');
    case 'webfetch':
      return pick('url');
    case 'websearch':
      return pick('query');
    default: {
      const first = Object.values(input).find((v) => typeof v === 'string' && v.trim());
      return typeof first === 'string' ? first : '';
    }
  }
}

function truncate(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max)}\n... (dipotong)` : s;
}

export default function StepRow({ part }: { part: OcPart }) {
  const [open, setOpen] = useState(false);
  const ui = TOOL_UI[part.name ?? ''] ?? { icon: Wrench, label: part.name ?? 'Tool' };
  const Icon = ui.icon;
  const status = part.state?.status ?? 'completed';
  const summary = summarize(part);
  const output = (part.state?.content ?? [])
    .filter((c) => c.type === 'text' && c.text)
    .map((c) => c.text as string)
    .join('\n');
  const inputJson = part.state?.input ? truncate(JSON.stringify(part.state.input, null, 2), 4000) : '';
  const exit = part.state?.metadata?.exit;
  const hasDetail = Boolean(inputJson || output);
  const durationMs =
    part.time?.ran != null && part.time?.completed != null ? part.time.completed - part.time.ran : null;

  return (
    <div>
      <button
        onClick={() => hasDetail && setOpen((v) => !v)}
        className={`w-full flex items-center gap-2.5 py-1.5 text-left ${hasDetail ? '' : 'cursor-default'}`}
        aria-expanded={hasDetail ? open : undefined}
      >
        <Icon className="w-4 h-4 text-zinc-500 shrink-0" />
        <span className="text-sm text-zinc-300 shrink-0">{ui.label}</span>
        {summary && <span className="font-mono text-xs text-zinc-500 truncate">{summary}</span>}
        <span className="ml-auto flex items-center gap-1.5 shrink-0">
          {durationMs != null && status === 'completed' && (
            <span className="text-[11px] text-zinc-600">{(durationMs / 1000).toFixed(1)} dtk</span>
          )}
          {status === 'running' ? (
            <Loader2 className="w-3.5 h-3.5 text-zinc-400 animate-spin" />
          ) : status === 'error' ? (
            <X className="w-3.5 h-3.5 text-red-400" />
          ) : (
            <Check className="w-3.5 h-3.5 text-zinc-600" />
          )}
          {hasDetail && (
            <ChevronRight className={`w-3.5 h-3.5 text-zinc-600 transition-transform ${open ? 'rotate-90' : ''}`} />
          )}
        </span>
      </button>
      {open && hasDetail && (
        <div className="ml-6 mb-2 space-y-2">
          {inputJson && (
            <div>
              <div className="text-[11px] uppercase tracking-wider text-zinc-600 mb-1">Input</div>
              <pre className="font-mono text-xs bg-[#0e0e10] border border-white/5 rounded-lg p-3 overflow-x-auto whitespace-pre text-zinc-400">
                {inputJson}
              </pre>
            </div>
          )}
          {output && (
            <div>
              <div className="text-[11px] uppercase tracking-wider text-zinc-600 mb-1">
                Output{exit != null ? ` · exit ${String(exit)}` : ''}
              </div>
              <pre className="font-mono text-xs bg-[#0e0e10] border border-white/5 rounded-lg p-3 overflow-x-auto whitespace-pre-wrap break-words text-zinc-400 max-h-64 overflow-y-auto">
                {truncate(output, 6000)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
