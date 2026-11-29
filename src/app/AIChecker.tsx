'use client';

import { useState, FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, CheckCircle, XCircle, Loader2 } from 'lucide-react';

import { opencodeUrl } from '@/lib/config';

type CheckState = 'idle' | 'checking' | 'success' | 'slop' | 'error';

export default function AIChecker() {
 const [url, setUrl] = useState('');
 const [state, setState] = useState<CheckState>('idle');
 const [message, setMessage] = useState('');

 const check = async (e: FormEvent) => {
 e.preventDefault();
 if (!url) return;
 setState('checking');
 setMessage('');
 try {
 const res = await fetch(opencodeUrl('/mcp/nightmarquee/check_site'), {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ url }),
 });
 const data = await res.json();
 if (data.problems && data.problems.length > 0) {
 setState('slop');
 setMessage(data.problems.join('\n'));
 } else {
 setState('success');
 setMessage('Website terlihat alami, tidak ada indikasi AI look');
 }
 } catch (err) {
 setState('error');
 setMessage(err instanceof Error ? err.message : 'Gagal terhubung ke NightMarquee');
 }
 };

 return (
 <motion.div
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 transition={{ delay: 0.6 }}
 className="bg-white rounded-2xl p-7 shadow-md border border-slate-100"
 >
 <div className="flex items-center gap-3 mb-6">
 <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-red-500 flex items-center justify-center shadow-lg">
 <Search className="w-5 h-5 text-white" />
 </div>
 <h2 className="text-xl font-bold text-slate-800">Cek AI Look</h2>
 </div>
 <form onSubmit={check} className="flex gap-3 flex-wrap">
 <input
 type="url"
 value={url}
 onChange={e => setUrl(e.target.value)}
 placeholder="https://example.com"
 required
 className="flex-1 min-w-[250px] bg-slate-50 border border-slate-200 rounded-xl px-5 py-3.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
 />
 <button
 type="submit"
 disabled={state === 'checking'}
 className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-7 py-3.5 rounded-xl font-medium transition-all flex items-center gap-2 min-w-[180px] justify-center"
 >
 {state === 'checking' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
 {state === 'checking' ? 'Mengecek...' : 'Cek Sekarang'}
 </button>
 </form>
 <AnimatePresence>
 {state !== 'idle' && (
 <motion.div
 initial={{ opacity: 0, height: 0 }}
 animate={{ opacity: 1, height: 'auto' }}
 exit={{ opacity: 0, height: 0 }}
 className={`mt-5 p-5 rounded-xl border ${
 state === 'success'
 ? 'bg-emerald-50 border-emerald-200'
 : state === 'slop'
 ? 'bg-red-50 border-red-200'
 : 'bg-amber-50 border-amber-200'
 }`}
 >
 <div className="flex items-center gap-2 mb-3">
 {state === 'success' ? <CheckCircle className="w-5 h-5 text-emerald-600" /> : <XCircle className="w-5 h-5 text-red-600" />}
 <span className={`font-semibold ${state === 'success' ? 'text-emerald-700' : 'text-red-700'}`}>
 {state === 'success' ? 'Tidak Ada Masalah AI Look' : 'Hasil Pemeriksaan'}
 </span>
 </div>
 <p className="text-sm text-slate-700 whitespace-pre-line">{message}</p>
 </motion.div>
 )}
 </AnimatePresence>
 </motion.div>
 );
}
