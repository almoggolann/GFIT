import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSetting, setSetting, type RunKind, type Session } from '../db'
import { advanceRotation, beep, fmtDuration, paceStr, parseDuration, readinessAdvice } from '../lib'
import { Btn, Card, Scale, Sheet, useNow } from '../ui'

interface Phase { label: string; sec: number; fast?: boolean }
function intervalPhases(reps = 6, on = 60, off = 90): Phase[] {
  const p: Phase[] = [{ label: 'חימום', sec: 600 }]
  for (let i = 1; i <= reps; i++) {
    p.push({ label: `מהיר ${i}/${reps}`, sec: on, fast: true })
    if (i < reps) p.push({ label: 'התאוששות', sec: off })
  }
  p.push({ label: 'שחרור', sec: 300 })
  return p
}

const KINDS: { id: RunKind; label: string }[] = [
  { id: 'easy', label: 'ריצה קלה' },
  { id: 'intervals', label: 'אינטרוולים' },
  { id: 'test3k', label: 'מבחן 3 ק"מ' },
]

export default function LiveRun({ session }: { session: Session }) {
  const workout = useLiveQuery(() => db.workouts.get(session.workoutId), [session.workoutId])
  const now = useNow(500)
  const [timerStart, setTimerStart] = useState(0)
  const [kind, setKind] = useState<RunKind>('easy')
  const [logging, setLogging] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const lastPhase = useRef(-1)

  useEffect(() => { getSetting<number>('runTimerStart', 0).then(setTimerStart) }, [])
  useEffect(() => { if (workout?.runKind) setKind(workout.runKind) }, [workout?.runKind])

  const phases = kind === 'intervals' ? intervalPhases() : null
  const elapsed = timerStart ? (now - timerStart) / 1000 : 0

  let phaseIdx = -1, phaseLeft = 0
  if (phases && timerStart) {
    let t = elapsed
    for (let i = 0; i < phases.length; i++) {
      if (t < phases[i].sec) { phaseIdx = i; phaseLeft = phases[i].sec - t; break }
      t -= phases[i].sec
    }
    if (phaseIdx === -1) phaseIdx = phases.length
  }
  useEffect(() => {
    if (phases && timerStart && phaseIdx !== lastPhase.current) {
      if (lastPhase.current !== -1) beep(phaseIdx < phases.length && phases[phaseIdx]?.fast ? 2 : 3)
      lastPhase.current = phaseIdx
    }
  }, [phaseIdx, phases, timerStart])

  const start = () => { const t = Date.now(); setTimerStart(t); setSetting('runTimerStart', t) }
  const reset = () => { setTimerStart(0); setSetting('runTimerStart', 0); lastPhase.current = -1 }
  const advice = readinessAdvice(session.readiness, 'run')
  const cur = phases && phaseIdx >= 0 && phaseIdx < phases.length ? phases[phaseIdx] : null

  return (
    <div className="mx-auto flex h-full max-w-lg flex-col">
      <header className="flex items-center justify-between border-b border-line px-4 pb-3 pt-3 safe-top">
        <div className="text-lg font-bold">{session.workoutName}</div>
        <Btn className="py-2" onClick={() => setLogging(true)}>רישום וסיום</Btn>
      </header>
      <main className="flex-1 space-y-4 overflow-y-auto px-4 pb-10 pt-4">
        {workout?.description && <Card className="text-sm">{workout.description}</Card>}
        {advice && <div className="rounded-xl border border-accent/40 p-3 text-sm">{advice}</div>}

        <div className="flex gap-2">
          {KINDS.map(k => (
            <button key={k.id} onClick={() => setKind(k.id)}
              className={`flex-1 rounded-xl py-2 text-sm ${kind === k.id ? 'bg-accent font-bold text-accent-ink' : 'bg-card2'}`}>{k.label}</button>
          ))}
        </div>

        <Card className={`text-center ${cur?.fast ? 'bg-accent text-accent-ink' : ''}`}>
          {phases && timerStart > 0 ? (
            phaseIdx < phases.length ? (
              <>
                <div className="text-lg font-bold">{cur?.label}</div>
                <div className="num text-6xl font-black">{fmtDuration(phaseLeft)}</div>
                <div className="tnum mt-1 text-sm opacity-70">סה"כ <span className="num">{fmtDuration(elapsed)}</span></div>
              </>
            ) : <div className="py-6 text-xl font-bold">סיימת את האינטרוולים 💪</div>
          ) : (
            <>
              <div className="text-sm text-muted">{timerStart ? 'זמן' : 'שעון עצר'}</div>
              <div className="num text-6xl font-black">{fmtDuration(elapsed)}</div>
            </>
          )}
        </Card>

        {phases && !timerStart && (
          <p className="text-center text-sm text-muted">חימום 10 דק׳ · 6 × 1 דק׳ מהיר (כ-4:30 לק"מ) עם 1.5 דק׳ קל · שחרור 5 דק׳. צפצוף בכל מעבר כשהמסך פתוח.</p>
        )}

        {!timerStart ? <Btn className="w-full text-lg" onClick={start}>התחל טיימר</Btn>
          : <Btn kind="soft" className="w-full" onClick={reset}>אפס טיימר</Btn>}

        <button className="w-full py-3 text-sm text-muted" onClick={() => setConfirmCancel(true)}>ביטול</button>
      </main>

      <LogSheet open={logging} onClose={() => setLogging(false)} session={session} kind={kind}
        elapsed={timerStart ? Math.round(elapsed) : 0} onSaved={reset} />

      <Sheet open={confirmCancel} onClose={() => setConfirmCancel(false)} title="לבטל את הריצה?">
        <div className="flex gap-2">
          <Btn kind="danger" className="flex-1" onClick={async () => { reset(); await db.sessions.delete(session.id) }}>כן, בטל</Btn>
          <Btn kind="soft" className="flex-1" onClick={() => setConfirmCancel(false)}>חזרה</Btn>
        </div>
      </Sheet>
    </div>
  )
}

function LogSheet({ open, onClose, session, kind, elapsed, onSaved }: {
  open: boolean; onClose: () => void; session: Session; kind: RunKind; elapsed: number; onSaved: () => void
}) {
  const [km, setKm] = useState(kind === 'test3k' ? '3' : '')
  const [time, setTime] = useState('')
  const [feeling, setFeeling] = useState(0)
  useEffect(() => { if (open && !time && elapsed) setTime(fmtDuration(elapsed)) }, [open]) // eslint-disable-line
  useEffect(() => { if (kind === 'test3k') setKm('3') }, [kind])
  const dist = parseFloat(km.replace(',', '.')) || 0
  const sec = parseDuration(time)

  const save = async () => {
    await db.sessions.update(session.id, {
      status: 'done', endedAt: Date.now(), updatedAt: Date.now(),
      run: { kind, distanceKm: dist, durationSec: sec, feeling: feeling || undefined },
    })
    await advanceRotation(session.workoutId, session.type)
    onSaved()
  }

  return (
    <Sheet open={open} onClose={onClose} title="רישום ריצה">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-sm text-muted">מרחק (ק"מ)</span>
            <input inputMode="decimal" value={km} onChange={e => setKm(e.target.value)} placeholder="5.0"
              className="num mt-1 w-full rounded-xl bg-card2 p-3 text-center text-2xl font-bold" />
          </label>
          <label className="block">
            <span className="text-sm text-muted">זמן (דק׳:שנ׳)</span>
            <input inputMode="numeric" value={time} onChange={e => setTime(e.target.value)} placeholder="28:30"
              className="num mt-1 w-full rounded-xl bg-card2 p-3 text-center text-2xl font-bold" />
          </label>
        </div>
        <div className="text-center text-lg">קצב: <span className="tnum font-bold text-accent">{paceStr(sec, dist)}</span></div>
        <div>
          <div className="mb-2">איך הרגיש?</div>
          <Scale value={feeling} onChange={setFeeling} labels={['קשה מאוד', 'קליל']} />
        </div>
        <Btn className="w-full text-lg" disabled={!dist || !sec} onClick={save}>שמור ריצה</Btn>
      </div>
    </Sheet>
  )
}
