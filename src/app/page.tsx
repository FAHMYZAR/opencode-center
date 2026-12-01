'use client';

import { useState } from 'react';

import NavHeader from '@/components/layout/NavHeader';
import SettingsPanel from '@/components/settings/SettingsPanel';
import StatusPanel from '@/components/status/StatusPanel';
import WorkPanel from '@/components/work/WorkPanel';
import { useHealth } from '@/hooks/useHealth';

export default function Home() {
  const [activeSection, setActiveSection] = useState('status');
  const { health, history, refresh } = useHealth();

  return (
    <div className="h-dvh flex flex-col overflow-hidden overscroll-none">
      <NavHeader
        active={activeSection}
        onNavigate={setActiveSection}
        remoteName={health?.remote?.name}
      />
      {activeSection === 'work' ? (
        <WorkPanel remoteId={health?.remote?.id ?? 'local'} />
      ) : (
        <main className="flex-1 min-h-0 overflow-y-auto">
          <div className="max-w-6xl mx-auto px-4 md:px-6 py-6">
            {activeSection === 'settings' ? (
              <SettingsPanel onBack={() => setActiveSection('status')} />
            ) : (
              <StatusPanel health={health} history={history} onRefresh={refresh} />
            )}
          </div>
        </main>
      )}
    </div>
  );
}
