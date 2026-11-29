'use client';

import { useState, FormEvent } from 'react';
import { motion } from 'framer-motion';
import { Shield, Loader2, CheckCircle, XCircle, AlertTriangle } from 'lucide-react';

import { opencodeUrl } from '@/lib/config';

interface A11yResult {
 type: 'ok' | 'warning' | 'error';
 text: string;
}

export default function A11yTester() {
 const [url, setUrl] = useState('');
 const [loading, setLoading] = useState(false);
 const [results, setResults] = useState<A11yResult[]>([]);
 const [checked, setChecked] = useState(false);

 const test = async (e: FormEvent) => {
 e.preventDefault();
 if (!url) return;
 setLoading(true);
 setResults([]);
 setChecked(false);
 try {
 const res = await fetch(opencodeUrl('/mcp/a11y/test_accessibility'), {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ url, tags: ['wcag2aa'] }),
 });
 const data = await res.json();
 const parsed = data.results || data.violations || [];
 if (parsed.length === 0) {
 setResults([{ type: 'ok', text: 'Tidak ada masalah aksesibilitas WCAG 2.1 Level AA yang ditemukan' }]);
 } else {
 setResults(
 parsed.map((r: any) => ({
 type: r.impact === 'serious' ? 'error' : r.impact === 'moderate' ? 'warning' : 'ok',
 text: r.message || r.description || JSON.stringify(r),
 }))
 );
 }
 setChecked(true);
 } catch (err) {
 setResults([{ type: 'error', text: err instanceof Error ? err.message : 'Gagal menjalankan test a11y' }]);
 setChecked(true);
 }
 setLoading(false);
 };

 const iconFor = (type: A11yResult['type']) => {
 if (type === 'ok') return <CheckCircle className="w-4 h-4 shrink-0 text-emerald-500" />;
 if (type === 'warning') return <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />;
 return <XCircle className="w-4 h-4 shrink-0 text-red-500" />;
 };

 const bgFor = (type: A11yResult['type']) => {
 if (type === 'ok') return 'bg-emerald-50 border-emerald-200';
 if (type === 'warning') return 'bg-amber-50 border-amber-200';
 return 'bg-red-50 border-red-200';
 };

 return (
 <motion.div
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 transition={{ delay: 0.7 }}
 className="bg-white rounded-2xl p-7 shadow-md border border-slate-100"
 >
 <div className="flex items-center gap-3 mb-6">
 <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-violet-500 flex items-center justify-center shadow-lg">
 <Shield className="w-5 h-5 text-white" />
 </div>
 <h2 className="text-xl font-bold text-slate-800">Accessibility Testing</h2>
 </div>
 <form onSubmit={test} className="flex gap-3 flex-wrap mb-5">
 <input
 type="url"
 value={url}
 onChange={e => setUrl(e.target.value)}
 placeholder="https://example.com"
 required
 className="flex-1 min-w-[250px] bg-slate-50 border border-slate-200 rounded-xl px-5 py-3.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 transition-all"
 />
 <button
 type="submit"
 disabled={loading}
 className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-7 py-3.5 rounded-xl font-medium transition-all flex items-center gap-2 min-w-[180px] justify-center"
 >
 {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
 {loading ? 'Testing...' : 'Test WCAG'}
 </button>
 </form>
 {checked && results.length > 0 && (
 <div className="space-y-2 max-h-[200px] overflow-y-auto pr-2">
 {results.map((r, i) => (
 <motion.div
 key={i}
 initial={{ opacity: 0, x: -10 }}
 animate={{ opacity: 1, x: 0 }}
 transition={{ delay: i * 0.05 }}
 className={`p-3.5 rounded-lg border text-sm flex items-start gap-3 ${bgFor(r.type)}`}
 >
 {iconFor(r.type)}
 <span className="text-slate-700">{r.text}</span>
 </motion.div>
 ))}
 </div>
 )}
 </motion.div>
 );
}
