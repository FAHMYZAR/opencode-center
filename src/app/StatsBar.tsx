'use client';

import { motion } from 'framer-motion';
import { Server, Zap, Globe, Activity } from 'lucide-react';

const stats = [
 { label: 'MCP Servers', value: '3', sub: 'active', icon: Server, gradient: 'from-blue-500 to-blue-600' },
 { label: 'Tools Total', value: '40+', sub: 'available', icon: Zap, gradient: 'from-cyan-500 to-teal-500' },
 { label: 'Browsers', value: '3', sub: 'headless', icon: Globe, gradient: 'from-violet-500 to-purple-500' },
 { label: 'Status', value: 'Live', sub: 'monitoring', icon: Activity, gradient: 'from-emerald-500 to-emerald-600' },
];

export default function StatsBar() {
 return (
 <motion.div
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 transition={{ delay: 0.4 }}
 className="grid grid-cols-2 md:grid-cols-4 gap-4"
 >
 {stats.map((s, i) => (
 <motion.div
 key={s.label}
 initial={{ opacity: 0, scale: 0.9 }}
 animate={{ opacity: 1, scale: 1 }}
 transition={{ delay: 0.4 + i * 0.1 }}
 whileHover={{ y: -4, scale: 1.02 }}
 className="card-hover relative bg-white rounded-2xl p-5 shadow-md border border-slate-100 overflow-hidden"
 >
 <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${s.gradient} flex items-center justify-center mb-3 shadow-lg`}>
 <s.icon className="w-5 h-5 text-white" />
 </div>
 <div className="text-2xl font-bold text-slate-800">{s.value}</div>
 <div className="text-xs text-slate-500">{s.label} · {s.sub}</div>
 </motion.div>
 ))}
 </motion.div>
 );
}
