import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import Home from './screens/Home'
import PlanScreen from './screens/Plan'
import History from './screens/History'
import Settings from './screens/Settings'
import Learn from './screens/Learn'
import LiveWorkout from './screens/LiveWorkout'
import LiveRun from './screens/LiveRun'

type Tab = 'home' | 'plan' | 'learn' | 'history' | 'settings'

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: 'בית', icon: 'M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1z' },
  { id: 'plan', label: 'תוכנית', icon: 'M4 6h16M4 12h16M4 18h10' },
  { id: 'learn', label: 'מקצועי', icon: 'M12 6.5C10.5 5 8 4 4 4v14c4 0 6.5 1 8 2.5M12 6.5C13.5 5 16 4 20 4v14c-4 0-6.5 1-8 2.5M12 6.5v14' },
  { id: 'history', label: 'היסטוריה', icon: 'M12 8v5l3 2M21 12a9 9 0 11-9-9 9 9 0 019 9z' },
  { id: 'settings', label: 'הגדרות', icon: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 01-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 010-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 014 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 010 4h-.1a1.7 1.7 0 00-1.5 1z' },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('home')
  const active = useLiveQuery(() => db.sessions.where('status').equals('active').first(), [])

  if (active) {
    return active.type === 'run' ? <LiveRun session={active} /> : <LiveWorkout session={active} />
  }

  return (
    <div className="mx-auto flex h-full max-w-lg flex-col">
      <main className="flex-1 overflow-y-auto px-4 pb-28 pt-4 safe-top">
        {tab === 'home' && <Home />}
        {tab === 'plan' && <PlanScreen />}
        {tab === 'learn' && <Learn />}
        {tab === 'history' && <History />}
        {tab === 'settings' && <Settings />}
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur safe-bottom">
        <div className="mx-auto flex max-w-lg">
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex flex-1 flex-col items-center gap-0.5 py-2.5 text-xs ${tab === t.id ? 'text-accent' : 'text-muted'}`}>
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d={t.icon} /></svg>
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
