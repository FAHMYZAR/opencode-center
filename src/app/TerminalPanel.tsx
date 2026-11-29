'use client';

import { useState, KeyboardEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Terminal as TerminalIcon } from 'lucide-react';

import { opencodeUrl } from '@/lib/config';

interface TermLine {
 type: 'prompt' | 'output' | 'error';
 text: string;
}

export default function TerminalPanel() {
 const [lines, setLines] = useState<TermLine[]>([
 { type: 'output', text: 'Selamat datang di OpenCode Terminal' },
 { type: 'output', text: 'Ketik perintah untuk menjalankan...' },
 ]);
 const [input, setInput] = useState('');
 const [loading, setLoading] = useState(false);

 const runCommand = async () => {
 if (!input.trim() || loading) return;
 const cmd = input.trim();
 setLines(prev => [...prev, { type: 'prompt', text: cmd }]);
 setInput('');
 setLoading(true);
 try {
 const res = await fetch(opencodeUrl('/api/run'), {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ prompt: cmd }),
 });
 const data = await res.json();
 setLines(prev => [...prev, { type: 'output', text: data.response || 'Command executed' }]);
 } catch {
 setLines(prev => [...prev, { type: 'error', text: 'Connection error - OpenCode may not be running' }]);
 }
 setLoading(false);
 };

 const handleKey = (e: KeyboardEvent<HTMLInputElement>) => {
 if (e.key === 'Enter') runCommand();
 };

 return (
 <div>
 <motion.div
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 transition={{ duration: 0.4 }}
 className="terminal-bg rounded-2xl p-6 text-slate-100 font-mono"
 >
 <div className="flex items-center justify-between mb-4">
 <div className="flex items-center gap-2 text-slate-200 font-semibold">
 <TerminalIcon className="w-5 h-5" />
 <span>Terminal</span>
 </div>
 <div className="flex gap-2">
 <span className="term-dot-r w-3 h-3 rounded-full" />
 <span className="term-dot-y w-3 h-3 rounded-full" />
 <span className="term-dot-g w-3 h-3 rounded-full" />
 </div>
 </div>
 <div className="bg-slate-800 rounded-xl p-4 min-h-[200px] max-h-[300px] overflow-y-auto mb-4">
 <AnimatePresence>
 {lines.map((line, i) => (
 <motion.div
 key={i}
 initial={{ opacity: 0, x: -10 }}
 animate={{ opacity: 1, x: 0 }}
 className="flex items-start gap-2 mb-2 text-sm"
 >
 <span className={line.type === 'prompt' ? 'text-cyan-400' : line.type === 'error' ? 'text-red-400' : 'text-slate-400'}>
 {line.type === 'prompt' ? '$' : '>'}
 </span>
 <span className={line.type === 'error' ? 'text-red-400' : ''}>{line.text}</span>
 </motion.div>
 ))}
 </AnimatePresence>
 {loading && (
 <div className="flex items-center gap-2 text-cyan-400 text-sm">
 <span className="animate-spin">&#10227;</span> Executing...
 </div>
 )}
 </div>
 <div className="flex gap-3">
 <input
 type="text"
 value={input}
 onChange={e => setInput(e.target.value)}
 onKeyDown={handleKey}
 placeholder="Ketik perintah OpenCode..."
 className="flex-1 bg-slate-800 border border-slate-600 rounded-lg px-4 py-3 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/30 transition-all"
 />
 <button
 onClick={runCommand}
 disabled={loading || !input.trim()}
 className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-3 rounded-lg font-medium transition-all flex items-center gap-2"
 >
 <Send className="w-4 h-4" />
 </button>
 </div>
 </motion.div>
 </div>
 );
}
