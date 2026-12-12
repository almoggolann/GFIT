import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSetting, setSetting, uid, type Exercise, type PlannedExercise, type Session, type SetLog } from '../db'
import { advanceRotation, beep, buildSets, e1rm, fmtDuration, isPR, lastSetsFor, progressionHint, readinessAdvice, round } from '../lib'
import { TECHNIQUE } from '../technique'
import { Btn, Scale, Sheet, Stepper, Toast, useNow } from '../ui'

export default function LiveWorkout({ session }: { session: Session }) {
  const now = useNow(500)
  const workout = useLiveQuery(() => db.workouts.get(session.workoutId), [session.workoutId])
  const exercises = useLiveQuery(async () => {
    const list = await db.exercises.bulkGet(session.exerciseIds)
    return new Map(list.filter(Boolean).map(e => [e!.id, e!]))
  }, [session.exerciseIds.join(',')])
  const [restEnd, setRestEnd] = useState<number>(0)
  const [restTotal, setRestTotal] = useState(0)
  const [toast, setToast] = useState<string | null>(null)
  const [tech, setTech] = useState<string | null>(null)
  const [swapIdx, setSwapIdx] = useState<number | null>(null)
  const [finishing, setFinishing] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const beeped = useRef(0)

  useEffect(() => { getSetting<{ end: number; total: number }>('rest', { end: 0, total: 0 }).then(r => { setRestEnd(r.end); setRestTotal(r.total) }) }, [])
  const restLeft = Math.max(0, Math.ceil((restEnd - now) / 1000))
  useEffect(() => {
    if (restEnd && now >= restEnd && beeped.current !== restEnd) { beeped.current = restEnd; beep() }
  }, [now, restEnd])

  const startRest = (sec: number) => {
    const end = Date.now() + sec * 1000
    setRestEnd(end); setRestTotal(sec); setSetting('rest', { end, total: sec })
  }
  const stopRest = () => { setRestEnd(0); setSetting('rest', { end: 0, total: 0 }) }

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3000) }

  const saveSets = (sets: SetLog[], extra: Partial<Session> = {}) =>
    db.sessions.update(session.id, { sets, ...extra, updatedAt: Date.now() })

  const updateSet = (id: string, patch: Partial<SetLog>) =>
    saveSets(session.sets.map(s => (s.id === id ? { ...s, ...patch } : s)))

  const toggleDone = async (s: SetLog, plan?: PlannedExercise) => {
    if (s.done) { await updateSet(s.id, { done: false, doneAt: undefined }); return }
    // carry weight/reps forward to the next undone sets of the same exercise if they were untouched
    await updateSet(s.id, { done: true, doneAt: Date.now() })
    const pr = await isPR(s.exerciseId, s.weight, s.reps, session.id)
    if (pr) flash(`🏆 ${pr}`)
    startRest(plan?.restSec ?? 90)
  }

  const addSet = (exerciseId: string) => {
    const ofEx = session.sets.filter(s => s.exerciseId === exerciseId)
    const last = ofEx[ofEx.length - 1]
    const ns: SetLog = { id: uid(), exerciseId, setNo: ofEx.length + 1, weight: last?.weight ?? 0, reps: last?.reps ?? 8, seconds: last?.seconds, done: false }
    const idx = session.sets.lastIndexOf(last) + 1 || session.sets.length
    const sets = [...session.sets.slice(0, idx), ns, ...session.sets.slice(idx)]
    saveSets(sets)
  }
  const removeSet = (id: string) => saveSets(session.sets.filter(s => s.id !== id))

  const swap = async (i: number, newEx: Exercise) => {
    const oldId = session.exerciseIds[i]
    const plan = workout?.items[i] ?? { exerciseId: newEx.id, sets: 3, repsMin: 8, repsMax: 12, restSec: 90 }
    const fresh = await buildSets(session.id, { ...plan, exerciseId: newEx.id, startWeight: undefined }, newEx)
    const first = session.sets.findIndex(s => s.exerciseId === oldId)
    const rest = session.sets.filter(s => s.exerciseId !== oldId)
    const at = first < 0 ? rest.length : first
    const sets = [...rest.slice(0, at), ...fresh, ...rest.slice(at)]
    const exerciseIds = session.exerciseIds.map((id, k) => (k === i ? newEx.id : id))
    await saveSets(sets, { exerciseIds })
    setSwapIdx(null)
  }

  const elapsed = fmtDuration((now - session.startedAt) / 1000)
  const doneCount = session.sets.filter(s => s.done).length
  const advice = readinessAdvice(session.readiness, 'strength')

  if (!exercises) return null

  return (
    <div className="mx-auto flex h-full max-w-lg flex-col">
      <Toast msg={toast} />
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/95 px-4 pb-3 pt-3 backdrop-blur safe-top">
        <div>
          <div className="text-lg font-bold">{session.workoutName}</div>
          <div className="tnum text-sm text-muted"><span className="num">{elapsed}</span> · {doneCount} מתוך {session.sets.length} סטים</div>
        </div>
        <Btn className="py-2" onClick={() => setFinishing(true)}>סיום</Btn>
      </header>

      <main className="flex-1 space-y-3 overflow-y-auto px-4 pb-40 pt-3">
        {advice && session.readiness && (session.readiness.sleep + session.readiness.energy - (session.readiness.afterShift ? 2 : 0)) <= 6 && (
          <div className="rounded-xl border border-accent/40 p-3 text-sm">{advice}</div>
        )}
        {session.exerciseIds.map((exId, i) => {
          const ex = exercises.get(exId)
          if (!ex) return null
          return (
            <ExerciseBlock key={exId + i} ex={ex} plan={workout?.items[i]} sessionId={session.id}
              sets={session.sets.filter(s => s.exerciseId === exId)}
              onUpdate={updateSet} onToggle={toggleDone} onAdd={() => addSet(exId)} onRemove={removeSet}
              onTech={ex.technique ? () => setTech(ex.technique!) : undefined}
              onSwap={() => setSwapIdx(i)} />
          )
        })}
        <button className="w-full py-3 text-sm text-muted" onClick={() => setConfirmCancel(true)}>ביטול האימון</button>
      </main>

      {restEnd > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 safe-bottom">
          <div className="mx-auto max-w-lg px-4 pb-3">
            <div className={`flex items-center gap-3 rounded-2xl p-3 shadow-2xl ${restLeft === 0 ? 'bg-accent text-accent-ink' : 'bg-card2'}`}>
              <div className="flex-1">
                <div className="text-xs opacity-70">{restLeft === 0 ? 'המנוחה נגמרה, לסט הבא!' : 'מנוחה'}</div>
                <div className="num text-3xl font-black">{fmtDuration(restLeft)}</div>
                <div className="mt-1 h-1.5 rounded-full bg-black/20">
                  <div className="h-1.5 rounded-full bg-current" style={{ width: `${restTotal ? (1 - restLeft / restTotal) * 100 : 0}%` }} />
                </div>
              </div>
              <button className="rounded-lg bg-black/20 px-3 py-2 text-sm" onClick={() => setRestEnd(e => { const v = e + 30000; setSetting('rest', { end: v, total: restTotal + 30 }); setRestTotal(t => t + 30); return v })}>+30</button>
              <button className="rounded-lg bg-black/20 px-3 py-2 text-sm" onClick={stopRest}>סגור</button>
            </div>
          </div>
        </div>
      )}

      <Sheet open={!!tech} onClose={() => setTech(null)} title={tech ? TECHNIQUE[tech]?.title : ''}>
        {tech && TECHNIQUE[tech] && <TechniqueView id={tech} />}
      </Sheet>

      <SwapSheet open={swapIdx !== null} current={swapIdx !== null ? exercises.get(session.exerciseIds[swapIdx]) : undefined}
        onClose={() => setSwapIdx(null)} onPick={ex => swapIdx !== null && swap(swapIdx, ex)} />

      <FinishSheet open={finishing} session={session} exercises={exercises} onClose={() => setFinishing(false)} onDone={stopRest} />

      <Sheet open={confirmCancel} onClose={() => setConfirmCancel(false)} title="לבטל את האימון?">
        <p className="mb-4 text-muted">כל מה שנרשם באימון הזה יימחק.</p>
        <div className="flex gap-2">
          <Btn kind="danger" className="flex-1" onClick={async () => { stopRest(); await db.sessions.delete(session.id) }}>כן, מחק</Btn>
          <Btn kind="soft" className="flex-1" onClick={() => setConfirmCancel(false)}>חזרה</Btn>
        </div>
      </Sheet>
    </div>
  )
}

function ExerciseBlock({
  ex, plan, sets, sessionId, onUpdate, onToggle, onAdd, onRemove, onTech, onSwap,
}: {
  ex: Exercise; plan?: PlannedExercise; sets: SetLog[]; sessionId: string
  onUpdate: (id: string, p: Partial<SetLog>) => void
  onToggle: (s: SetLog, plan?: PlannedExercise) => void
  onAdd: () => void; onRemove: (id: string) => void
  onTech?: () => void; onSwap: () => void
}) {
  const last = useLiveQuery(() => lastSetsFor(ex.id, sessionId), [ex.id, sessionId])
  const allDone = sets.length > 0 && sets.every(s => s.done)
  const [open, setOpen] = useState(true)
  useEffect(() => { if (allDone) setOpen(false) }, [allDone])
  const hint = plan && last ? progressionHint(plan, ex, last.sets) : null
  const target = plan ? (plan.seconds ? `${plan.sets} סטים × ${plan.seconds} שנ׳` : `${plan.sets} סטים × ${plan.repsMin === plan.repsMax ? plan.repsMin : `${plan.repsMin}–${plan.repsMax}`} חזרות`) : ''
  const lastTxt = last?.sets.map(s => (ex.kind === 'time' ? `${s.seconds}ש׳` : ex.kind === 'bodyweight' && !s.weight ? `${s.reps}` : `${s.weight}×${s.reps}`)).join(' | ')
  const lastSet = sets[sets.length - 1]
  const weightStep = ex.equipment === 'מוט' ? 2.5 : ex.perHand ? 1 : 2.5

  return (
    <section className={`rounded-2xl bg-card ${allDone ? 'opacity-70' : ''}`}>
      <button className="flex w-full items-start justify-between gap-2 p-4 text-start" onClick={() => setOpen(o => !o)}>
        <div>
          <div className="flex items-center gap-2 text-lg font-bold">
            {allDone && <span className="text-accent">✓</span>}{ex.name}
            {plan?.main && <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] text-accent">מרכזי</span>}
          </div>
          <div className="text-sm text-muted">{target}{plan ? ` · מנוחה ${fmtDuration(plan.restSec)}` : ''}{ex.perHand ? ' · משקל ליד' : ''}</div>
        </div>
        <span className="mt-1 text-muted">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="space-y-2 px-4 pb-4">
          {plan?.note && <div className="text-sm text-muted">💡 {plan.note}</div>}
          {lastTxt && <div className="text-xs text-muted">פעם קודמת (ק"ג×חזרות): <span className="num">{lastTxt}</span></div>}
          {hint && <div className="text-xs text-accent">↑ {hint.text}</div>}
          <div className="flex gap-2">
            {onTech && <button className="rounded-lg bg-card2 px-3 py-1.5 text-xs" onClick={onTech}>טכניקה</button>}
            <button className="rounded-lg bg-card2 px-3 py-1.5 text-xs" onClick={onSwap}>החלף תרגיל</button>
          </div>
          {sets.map(s => (
            <div key={s.id} className={`flex items-center gap-2 rounded-xl p-2 ${s.done ? 'bg-accent/10' : 'bg-bg'}`}>
              <span className="num w-5 text-center text-sm text-muted">{s.setNo}</span>
              <div className="flex flex-1 items-center justify-around gap-1">
                {ex.kind === 'time' ? (
                  <Stepper value={s.seconds ?? 30} step={5} suffix="שניות" onChange={v => onUpdate(s.id, { seconds: v })} />
                ) : (
                  <>
                    {ex.kind === 'weight' || s.weight > 0
                      ? <Stepper value={s.weight} step={weightStep} suffix={ex.kind === 'bodyweight' ? 'תוספת ק"ג' : 'ק"ג'} onChange={v => onUpdate(s.id, { weight: v })} />
                      : <button className="text-xs text-muted" onClick={() => onUpdate(s.id, { weight: 2.5 })}>+ משקל</button>}
                    <Stepper value={s.reps} step={1} suffix="חזרות" onChange={v => onUpdate(s.id, { reps: v })} />
                  </>
                )}
              </div>
              <button onClick={() => onToggle(s, plan)}
                className={`h-11 w-11 shrink-0 rounded-xl text-xl font-black ${s.done ? 'bg-accent text-accent-ink' : 'border-2 border-line text-muted'}`}>✓</button>
            </div>
          ))}
          {lastSet?.done && ex.kind === 'weight' && (
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted">RPE סט אחרון:</span>
              {[6, 7, 8, 9, 10].map(r => (
                <button key={r} onClick={() => onUpdate(lastSet.id, { rpe: lastSet.rpe === r ? undefined : r })}
                  className={`num h-8 w-8 rounded-lg ${lastSet.rpe === r ? 'bg-accent text-accent-ink font-bold' : 'bg-card2'}`}>{r}</button>
              ))}
            </div>
          )}
          <div className="flex gap-2 pt-1">
            <button className="flex-1 rounded-lg border border-dashed border-line py-2 text-sm text-muted" onClick={onAdd}>+ סט</button>
            {sets.length > 1 && !lastSet.done && <button className="rounded-lg border border-dashed border-line px-3 py-2 text-sm text-muted" onClick={() => onRemove(lastSet.id)}>− סט</button>}
          </div>
        </div>
      )}
    </section>
  )
}

export function TechniqueView({ id }: { id: string }) {
  const t = TECHNIQUE[id]
  return (
    <div className="space-y-3">
      {t.intro && <p className="text-sm text-muted">{t.intro}</p>}
      <ol className="space-y-2">
        {t.steps.map((s, i) => (
          <li key={i} className="flex gap-3 rounded-xl bg-card2 p-3">
            <span className="num font-bold text-accent">{i + 1}</span>
            <div><div className="font-bold">{s.h}</div><div className="text-sm">{s.t}</div></div>
          </li>
        ))}
      </ol>
      {t.stop && <p className="rounded-xl border border-danger/50 p-3 text-sm">⚠️ {t.stop}</p>}
    </div>
  )
}

export function SwapSheet({ open, current, onClose, onPick }: { open: boolean; current?: Exercise; onClose: () => void; onPick: (e: Exercise) => void }) {
  const all = useLiveQuery(() => db.exercises.toArray(), [])
  const [showAll, setShowAll] = useState(false)
  const list = useMemo(() => {
    if (!all || !current) return all ?? []
    const same = all.filter(e => e.id !== current.id && e.muscle === current.muscle)
    return showAll ? all.filter(e => e.id !== current.id).sort((a, b) => a.muscle.localeCompare(b.muscle)) : same
  }, [all, current, showAll])
  return (
    <Sheet open={open} onClose={onClose} title={current ? `תחליף ל${current.name}` : 'בחר תרגיל'}>
      <div className="space-y-2">
        {list.map(e => (
          <button key={e.id} className="flex w-full justify-between rounded-xl bg-card2 p-3 text-start" onClick={() => onPick(e)}>
            <span>{e.name}</span><span className="text-sm text-muted">{e.muscle} · {e.equipment}</span>
          </button>
        ))}
        {!showAll && <button className="w-full py-2 text-sm text-accent" onClick={() => setShowAll(true)}>הצג את כל התרגילים</button>}
      </div>
    </Sheet>
  )
}

function FinishSheet({ open, session, exercises, onClose, onDone }: {
  open: boolean; session: Session; exercises: Map<string, Exercise>; onClose: () => void; onDone: () => void
}) {
  const [feeling, setFeeling] = useState(0)
  const [notes, setNotes] = useState('')
  const done = session.sets.filter(s => s.done)
  const volume = done.reduce((a, s) => {
    const ex = exercises.get(s.exerciseId)
    return a + (ex?.kind === 'time' ? 0 : s.weight * s.reps * (ex?.perHand ? 2 : 1))
  }, 0)
  const best = new Map<string, number>()
  for (const s of done) best.set(s.exerciseId, Math.max(best.get(s.exerciseId) ?? 0, e1rm(s.weight, s.reps)))

  const finish = async () => {
    const sets = session.sets.filter(s => s.done)
    await db.sessions.update(session.id, {
      status: 'done', endedAt: Date.now(), sets, feeling: feeling || undefined, notes: notes || undefined, updatedAt: Date.now(),
    })
    await advanceRotation(session.workoutId)
    onDone()
  }

  return (
    <Sheet open={open} onClose={onClose} title="סיכום אימון">
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat label="זמן" value={fmtDuration((Date.now() - session.startedAt) / 1000)} />
          <Stat label="סטים" value={String(done.length)} />
          <Stat label='נפח (ק"ג)' value={Math.round(volume).toLocaleString('he-IL')} />
        </div>
        {done.length < session.sets.length && (
          <p className="text-sm text-muted">{session.sets.length - done.length} סטים לא סומנו ולא יישמרו.</p>
        )}
        <div>
          <div className="mb-2">איך הרגיש האימון?</div>
          <Scale value={feeling} onChange={setFeeling} labels={['קשה מאוד', 'מעולה']} />
        </div>
        <textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="הערות (לא חובה)"
          className="h-20 w-full rounded-xl bg-card2 p-3" />
        <Btn className="w-full text-lg" onClick={finish} disabled={done.length === 0}>שמור וסיים</Btn>
        {[...best.entries()].length > 0 && (
          <div className="text-xs text-muted">1RM משוער: {[...best.entries()].filter(([, v]) => v > 0).map(([id, v]) => `${exercises.get(id)?.name} ${round(v)}`).join(' · ')}</div>
        )}
      </div>
    </Sheet>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-card2 p-3">
      <div className="num text-xl font-bold">{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  )
}
