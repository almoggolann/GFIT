import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSetting, type Workout } from '../db'
import { calendarUrl, daysAgo, fmtTime, exportData, getRotation, readinessAdvice, skipRotation, startSession, unlockAudio, weekStart, type Track } from '../lib'
import { Btn, Card, Scale, Sheet } from '../ui'
import { TIPS } from '../technique'
import { getCal, isShift, matchWorkout, recentShift, syncCalendar, type CalEvent } from '../calendar'

export default function Home() {
  const data = useLiveQuery(async () => {
    const workouts = await db.workouts.toArray()
    const byId = new Map(workouts.map(w => [w.id, w]))
    const tracks = { strength: await getRotation('strength'), run: await getRotation('run') }
    const nextOfType = (t: Track) => byId.get(tracks[t].ids[tracks[t].idx])
    const done = await db.sessions.where('status').equals('done').toArray()
    const ws = weekStart()
    const week = done.filter(s => s.startedAt >= ws)
    const lastByWorkout = new Map<string, number>()
    for (const s of done) lastByWorkout.set(s.workoutId, Math.max(lastByWorkout.get(s.workoutId) ?? 0, s.startedAt))
    const lastBackupAt = await getSetting<number>('lastBackupAt', 0)
    const cal = await getCal()
    const now = Date.now()
    const dayKey = (t: number) => new Date(t).toDateString()
    const doneDays = new Set(done.map(s => `${s.workoutId}|${dayKey(s.startedAt)}`))
    const upcoming = cal.events
      .filter(e => e.end > now - 3600000 && e.start < now + 7 * 86400000)
      .sort((a, b) => a.start - b.start)
      .map(e => {
        const w = matchWorkout(e, workouts, nextOfType)
        return { e, w, shift: isShift(e), done: !!w && doneDays.has(`${w.id}|${dayKey(e.start)}`) }
      })
      .filter(x => x.shift || x.w)
    const todayOf = (t: Track) => upcoming.find(x => x.w?.type === t && !x.done && dayKey(x.e.start) === dayKey(now))
    const tS = todayOf('strength'), tR = todayOf('run')
    const soonest = [tS, tR].filter(Boolean).map(x => x!.e).sort((a, b) => a.start - b.start)[0]
    const row = (t: Track) => ({ list: tracks[t].ids.map(id => byId.get(id)).filter(Boolean) as Workout[], idx: tracks[t].idx })
    return {
      nextStrength: tS?.w ?? nextOfType('strength'), plannedStrength: tS?.e,
      nextRun: tR?.w ?? nextOfType('run'), plannedRun: tR?.e,
      soonest,
      upcoming,
      calConnected: !!cal.url,
      calError: cal.error,
      afterShift: !!recentShift(cal.events),
      strengthRow: row('strength'), runRow: row('run'),
      all: workouts,
      strengthWeek: week.filter(s => s.type === 'strength').length,
      runWeek: week.filter(s => s.type === 'run').length,
      lastByWorkout,
      lastBackupAt,
      hasSessions: done.length > 0,
    }
  }, [])

  const [startFor, setStartFor] = useState<Workout | null>(null)
  const [pickOther, setPickOther] = useState(false)
  const [calFor, setCalFor] = useState<Workout | null>(null)
  const now = Date.now()
  useEffect(() => { syncCalendar() }, [])

  if (!data) return null
  const { strengthWeek, runWeek, lastByWorkout, lastBackupAt, hasSessions, soonest, upcoming, calConnected, calError, afterShift } = data
  const soon = soonest && soonest.start - now < 3600000 && now - soonest.start < 3600000
  const backupDue = hasSessions && Date.now() - lastBackupAt > 7 * 86400000
  const start = (w: Workout) => { unlockAudio(); setStartFor(w) }

  return (
    <div className="space-y-4">
      <header className="flex items-baseline justify-between">
        <h1 className="text-3xl font-black tracking-tight">GFIT</h1>
        <span className="text-sm text-muted">{new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}</span>
      </header>

      {backupDue && (
        <Card className="flex items-center justify-between gap-3 border border-accent/40">
          <span className="text-sm">{lastBackupAt ? 'עברו יותר מ-7 ימים מהגיבוי האחרון.' : 'עוד לא גיבית את הנתונים.'}</span>
          <Btn kind="soft" className="shrink-0 py-2 text-sm" onClick={() => exportData()}>גבה עכשיו</Btn>
        </Card>
      )}

      {soon && soonest && (
        <div className="rounded-2xl bg-accent p-4 font-bold text-accent-ink">
          ⏰ {soonest.start > now ? `האימון שלך מתחיל ב-${fmtTime(soonest.start)}` : `האימון שלך התחיל ב-${fmtTime(soonest.start)}`}. בהצלחה!
        </div>
      )}

      {data.nextStrength && (
        <NextCard w={data.nextStrength} planned={data.plannedStrength} label="אימון הכוח הבא" big
          last={lastByWorkout.get(data.nextStrength.id)} onStart={start}
          onSkip={() => skipRotation('strength')} onCal={setCalFor} />
      )}
      {data.nextRun && (
        <NextCard w={data.nextRun} planned={data.plannedRun} label="הריצה הבאה"
          last={lastByWorkout.get(data.nextRun.id)} onStart={start}
          onSkip={() => skipRotation('run')} onCal={setCalFor} />
      )}
      <button className="w-full text-center text-sm text-muted" onClick={() => setPickOther(true)}>בחר אימון אחר</button>

      <Card className="flex gap-3">
        <span className="text-xl">💡</span>
        <div><div className="text-xs text-accent">טיפ היום</div><div className="text-sm">{TIPS[Math.floor(Date.now() / 86400000) % TIPS.length]}</div></div>
      </Card>

      <Card>
        <div className="mb-3 text-sm text-muted">השבוע (מיום ראשון)</div>
        <div className="grid grid-cols-2 gap-3">
          <Progress label="אימוני כוח" value={strengthWeek} target={3} />
          <Progress label="ריצות" value={runWeek} target={2} />
        </div>
      </Card>

      <Card className="space-y-3">
        <TrackRow title="מסלול כוח" row={data.strengthRow} />
        <TrackRow title="מסלול ריצה" row={data.runRow} />
      </Card>

      {calConnected && (
        <Card>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-sm text-muted">ביומן, 7 הימים הקרובים</span>
            <button className="text-xs text-accent" onClick={() => syncCalendar(true)}>רענן</button>
          </div>
          {calError && <div className="mb-2 text-xs text-danger">{calError}</div>}
          {upcoming.length === 0 && <div className="text-sm text-muted">אין אימונים או משמרות ביומן. הוסף אירוע עם המילה "אימון" או "ריצה" בכותרת.</div>}
          <div className="space-y-1.5">
            {upcoming.map(({ e, w, shift, done }) => (
              <CalRow key={e.id} e={e} label={shift ? e.title : w!.name} shift={shift} done={done} />
            ))}
          </div>
        </Card>
      )}

      <StartSheet workout={startFor} onClose={() => setStartFor(null)} afterShiftDefault={afterShift} />

      <Sheet open={pickOther} onClose={() => setPickOther(false)} title="בחר אימון">
        <div className="space-y-2">
          {data.all.map(w => (
            <button key={w.id} className="w-full rounded-xl bg-card2 p-3 text-start"
              onClick={() => { setPickOther(false); unlockAudio(); setStartFor(w) }}>
              <div className="font-bold">{w.name}</div>
              <div className="text-sm text-muted">{w.subtitle}</div>
            </button>
          ))}
        </div>
      </Sheet>

      <CalendarSheet workout={calFor} onClose={() => setCalFor(null)} />
    </div>
  )
}

function Progress({ label, value, target }: { label: string; value: number; target: number }) {
  const pct = Math.min(100, (value / target) * 100)
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-sm">{label}</span>
        <span className="num text-xl font-bold">{value}/{target}</span>
      </div>
      <div className="mt-1.5 h-2 rounded-full bg-card2">
        <div className="h-2 rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

function StartSheet({ workout, onClose, afterShiftDefault }: { workout: Workout | null; onClose: () => void; afterShiftDefault: boolean }) {
  const [sleep, setSleep] = useState(0)
  const [energy, setEnergy] = useState(0)
  const [afterShift, setAfterShift] = useState(false)
  useEffect(() => { if (workout) setAfterShift(afterShiftDefault) }, [workout, afterShiftDefault])
  const ready = sleep > 0 && energy > 0
  const readiness = ready ? { sleep, energy, afterShift } : undefined
  const advice = readinessAdvice(readiness, workout?.type)

  const go = async (withReadiness: boolean) => {
    if (!workout) return
    await startSession(workout, withReadiness ? readiness : undefined)
    setSleep(0); setEnergy(0); setAfterShift(false)
    onClose()
  }

  return (
    <Sheet open={!!workout} onClose={onClose} title={`${workout?.name ?? ''} · בדיקת מוכנות`}>
      <div className="space-y-4">
        <div>
          <div className="mb-2">איך ישנת?</div>
          <Scale value={sleep} onChange={setSleep} labels={['גרוע', 'מצוין']} />
        </div>
        <div>
          <div className="mb-2">כמה אנרגיה יש לך?</div>
          <Scale value={energy} onChange={setEnergy} labels={['אין', 'מלא']} />
        </div>
        <label className="flex items-center justify-between rounded-xl bg-card2 p-3">
          <span>אני אחרי משמרת{afterShiftDefault ? ' (זוהתה ביומן)' : ''}</span>
          <input type="checkbox" className="h-6 w-6 accent-[#a3e635]" checked={afterShift} onChange={e => setAfterShift(e.target.checked)} />
        </label>
        {advice && <div className="rounded-xl border border-accent/40 p-3 text-sm">{advice}</div>}
        <Btn className="w-full text-lg" disabled={!ready} onClick={() => go(true)}>יאללה, מתחילים</Btn>
        <button className="w-full py-1 text-sm text-muted" onClick={() => go(false)}>דלג על הבדיקה</button>
      </div>
    </Sheet>
  )
}

function CalendarSheet({ workout, onClose }: { workout: Workout | null; onClose: () => void }) {
  const def = () => {
    const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(18, 0, 0, 0)
    const off = d.getTimezoneOffset() * 60000
    return new Date(d.getTime() - off).toISOString().slice(0, 16)
  }
  const [when, setWhen] = useState(def)
  const names = useLiveQuery(async () => {
    if (!workout) return []
    const ex = await db.exercises.bulkGet(workout.items.map(i => i.exerciseId))
    return workout.items.map((it, i) => `${ex[i]?.name ?? ''} · ${it.sets} סטים × ${it.seconds ? `${it.seconds} שנ׳` : (it.repsMin === it.repsMax ? it.repsMin : `${it.repsMin}–${it.repsMax}`) + ' חזרות'}`)
  }, [workout])

  return (
    <Sheet open={!!workout} onClose={onClose} title={`הוספה ליומן גוגל: ${workout?.name ?? ''}`}>
      <div className="space-y-4">
        <input type="datetime-local" value={when} onChange={e => setWhen(e.target.value)}
          className="w-full rounded-xl bg-card2 p-3 text-lg" />
        <p className="text-sm text-muted">ייפתח יומן גוגל עם אירוע מוכן. בדוק שאין התנגשות עם משמרת, הוסף התראה ושמור.</p>
        <Btn className="w-full" onClick={() => {
          if (!workout) return
          window.open(calendarUrl(workout, new Date(when), names ?? []), '_blank')
          onClose()
        }}>פתח ביומן גוגל</Btn>
      </div>
    </Sheet>
  )
}

function CalRow({ e, label, shift, done }: { e: CalEvent; label: string; shift: boolean; done: boolean }) {
  const day = new Intl.DateTimeFormat('he-IL', { weekday: 'short', day: 'numeric', month: 'numeric' }).format(e.start)
  return (
    <div className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm ${shift ? 'bg-bg text-muted' : 'bg-card2'}`}>
      <span>{done ? '✓ ' : ''}{label}</span>
      <span className="tnum text-muted">{day}{e.allDay ? '' : ` · ${fmtTime(e.start)}`}</span>
    </div>
  )
}

function NextCard({ w, planned, label, big, last, onStart, onSkip, onCal }: {
  w: Workout; planned?: CalEvent; label: string; big?: boolean; last?: number
  onStart: (w: Workout) => void; onSkip: () => void; onCal: (w: Workout) => void
}) {
  return (
    <Card className={`space-y-3 ${big || planned ? 'bg-gradient-to-bl from-card2 to-card' : ''}`}>
      <div className="flex items-baseline justify-between">
        <div className="text-sm text-accent">{planned ? `מתוכנן ביומן להיום · ${fmtTime(planned.start)}` : label}</div>
        {last && <div className="text-xs text-muted">בפעם הקודמת: {daysAgo(last)}</div>}
      </div>
      <div>
        <div className={`${big ? 'text-2xl' : 'text-xl'} font-bold`}>{w.name}</div>
        <div className="text-sm text-muted">{w.subtitle} · כ-{w.estMinutes} דק׳</div>
      </div>
      <div className="flex gap-2">
        <Btn className={`flex-[2] ${big ? 'text-lg' : ''}`} kind={big || planned ? 'primary' : 'soft'} onClick={() => onStart(w)}>התחל</Btn>
        <Btn kind="ghost" className="flex-1 py-2 text-sm" onClick={onSkip}>דלג</Btn>
        <Btn kind="ghost" className="flex-1 py-2 text-sm" onClick={() => onCal(w)}>ליומן</Btn>
      </div>
    </Card>
  )
}

function TrackRow({ title, row }: { title: string; row: { list: Workout[]; idx: number } }) {
  return (
    <div>
      <div className="mb-1.5 text-sm text-muted">{title}</div>
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        {row.list.map((w, i) => (
          <span key={w.id} className="flex items-center gap-1.5">
            <span className={`rounded-full px-3 py-1 ${i === row.idx ? 'bg-accent font-bold text-accent-ink' : 'bg-card2'}`}>{w.name}</span>
            {i < row.list.length - 1 && <span className="text-muted">←</span>}
          </span>
        ))}
        {row.list.length > 1 && <span className="text-muted">↺</span>}
      </div>
    </div>
  )
}
