'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Monitor, Terminal, Shield, Search, RefreshCw, Server } from 'lucide-react';

import ThreeBackground from './ThreeBackground';
import NavHeader from './NavHeader';
import StatsBar from './StatsBar';
import FeatureCard from './FeatureCard';
import ServerCard from './ServerCard';
import TerminalPanel from './TerminalPanel';
import AIChecker from './AIChecker';
import A11yTester from './A11yTester';

const servers = [
 { name: 'Playwright', status: 'connected', tools: '25 automation tools', gradient: 'from-emerald-500 to-emerald-600' },
 { name: 'NightMarquee', status: 'connected', tools: '9 design tools', gradient: 'from-indigo-500 to-purple-500' },
 { name: 'A11y', status: 'connected', tools: '6 accessibility tools', gradient: 'from-cyan-500 to-blue-500' },
];

const features = [
 {
 title: 'Monitoring Real-time',
 desc: 'Pantau status semua MCP server secara real-time dengan animasi dan indikator visual yang indah',
 icon: Monitor,
 gradient: 'from-blue-500 to-blue-600',
 },
 {
 title: 'Terminal Interaktif',
 desc: 'Jalankan perintah OpenCode langsung dari browser dengan highlight dan riwayat perintah',
 icon: Terminal,
 gradient: 'from-cyan-500 to-teal-500',
 },
 {
 title: 'Cek AI Look',
 desc: 'Deteksi website yang terlihat seperti hasil AI generatif menggunakan analisis NightMarquee',
 icon: Search,
 gradient: 'from-orange-500 to-red-500',
 },
 {
 title: 'Accessibility Testing',
 desc: 'Test aksesibilitas website dengan standar WCAG Level AA menggunakan a11y tools terintegrasi',
 icon: Shield,
 gradient: 'from-purple-500 to-violet-500',
 },
];

export default function Home() {
 const [activeSection, setActiveSection] = useState('status');

 return (
 <div className="relative min-h-screen overflow-x-hidden">
 <ThreeBackground />
 <NavHeader active={activeSection} onNavigate={setActiveSection} />
 <main className="pt-24 pb-16 max-w-7xl mx-auto px-6 md:px-10">
 <motion.div
 initial={{ opacity: 0, y: 40 }}
 animate={{ opacity: 1, y: 0 }}
 transition={{ duration: 0.7 }}
 className="text-center py-12 md:py-16"
 >
 <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-100/80 border border-blue-200 mb-6 text-sm text-blue-700 font-medium">
 <RefreshCw className="w-4 h-4 animate-spin" style={{ animationDuration: '3s' }} />
 <span>Connected to OpenCode</span>
 </div>
 <h1 className="text-4xl md:text-6xl font-black tracking-tight mb-6">
 <span className="gradient-text">OpenCode Command Center</span>
 </h1>
 <p className="text-slate-600 text-lg md:text-xl max-w-2xl mx-auto leading-relaxed">
 Kendalikan OpenCode MCP dari browser. Pantau server, jalankan perintah, dan periksa website untuk masalah AI look dengan satu dashboard.
 </p>
 </motion.div>
 <StatsBar />
 <AnimatePresence mode="wait">
 {activeSection === 'status' && (
 <motion.div
 key="status"
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 exit={{ opacity: 0, y: -20 }}
 transition={{ duration: 0.4 }}
 className="mt-10 space-y-10"
 >
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
 {features.map((f, i) => (
 <FeatureCard key={f.title} {...f} delay={i} />
 ))}
 </div>
 <div className="bg-white rounded-2xl p-7 shadow-md border border-slate-100">
 <div className="flex items-center justify-between mb-6">
 <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-3">
 <Server className="w-6 h-6 text-blue-600" />
 Server Status
 </h2>
 <button
 onClick={() => window.location.reload()}
 className="text-sm px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
 >
 Refresh
 </button>
 </div>
 <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
 {servers.map((s, i) => (
 <ServerCard key={s.name} {...s} delay={i} />
 ))}
 </div>
 </div>
 </motion.div>
 )}
 {activeSection === 'terminal' && (
 <motion.div
 key="terminal"
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 exit={{ opacity: 0, y: -20 }}
 transition={{ duration: 0.4 }}
 className="mt-10"
 >
 <TerminalPanel />
 </motion.div>
 )}
 {activeSection === 'checker' && (
 <motion.div
 key="checker"
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 exit={{ opacity: 0, y: -20 }}
 transition={{ duration: 0.4 }}
 className="mt-10 space-y-6"
 >
 <AIChecker />
 <A11yTester />
 </motion.div>
 )}
 </AnimatePresence>
 </main>
 <footer className="glass border-t border-slate-200 py-6 text-center text-sm text-slate-500">
 OpenCode Command Center · bexx.my.id · 2026
 </footer>
 </div>
 );
}
