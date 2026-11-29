'use client';

import { motion } from 'framer-motion';
import { Server as ServerIcon } from 'lucide-react';

interface ServerCardProps {
 name: string;
 status: string;
 tools: string;
 gradient: string;
 delay: number;
}

export default function ServerCard({ name, status, tools, gradient, delay }: ServerCardProps) {
 const isConnected = status === 'connected';

 return (
 <motion.div
 initial={{ opacity: 0, x: -20 }}
 animate={{ opacity: 1, x: 0 }}
 transition={{ delay: delay * 0.1, duration: 0.4 }}
 whileHover={{ x: 8, borderColor: '#2563eb' }}
 className="server-hover bg-gradient-to-br from-slate-50 to-white border border-slate-200 rounded-xl p-5 flex items-center gap-4"
 >
 <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center shadow-lg`}>
 <ServerIcon className="w-6 h-6 text-white" />
 </div>
 <div className="flex-1">
 <div className="font-semibold text-slate-800 mb-1">{name}</div>
 <div className="text-sm text-slate-500">{tools}</div>
 </div>
 <div className="flex items-center gap-2 text-sm font-medium">
 <span className={`w-2.5 h-2.5 rounded-full ${isConnected ? 'dot-connected' : 'dot-pending'}`} />
 <span className={isConnected ? 'text-emerald-600' : 'text-amber-600'}>
 {isConnected ? 'Connected' : 'Pending'}
 </span>
 </div>
 </motion.div>
 );
}
