'use client';

import { motion } from 'framer-motion';
import { LucideIcon } from 'lucide-react';

interface FeatureCardProps {
 title: string;
 desc: string;
 icon: LucideIcon;
 gradient: string;
 delay: number;
}

export default function FeatureCard({ title, desc, icon: Icon, gradient, delay }: FeatureCardProps) {
 return (
 <motion.div
 initial={{ opacity: 0, y: 30 }}
 animate={{ opacity: 1, y: 0 }}
 transition={{ delay: delay * 0.15, duration: 0.5 }}
 whileHover={{ y: -8, rotateX: 2 }}
 className="card-hover relative bg-white rounded-2xl p-7 shadow-md border border-slate-100 overflow-hidden"
 >
 <div className={`icon-3d w-14 h-14 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center mb-5 shadow-lg`}>
 <Icon className="w-7 h-7 text-white" />
 </div>
 <h3 className="text-lg font-semibold text-slate-800 mb-3">{title}</h3>
 <p className="text-slate-500 leading-relaxed text-sm">{desc}</p>
 </motion.div>
 );
}
