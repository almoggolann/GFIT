import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, uid, type Exercise, type Muscle, type PlannedExercise, type Workout } from '../db'
import { getRotation, setRotation, setRotationIndex, fmtDuration, type Track } from '../lib'
import { techniqueFor, type TechniqueCard } from '../technique'
import { TechniqueView } from '../TechniqueView'
import { Btn, Card, Sheet, Stepper } from '../ui'
import { SwapSheet } from './LiveWorkout'

const MUSCLES: Muscle[] = ['רגליים', 'ישבן', 'ירך אחורית', 'חזה', 'גב', 'כתפיים', 'יד קדמית', 'יד אחורית', 'בטן']

export default function PlanScreen() {
  const data = useLiveQuery(async () => {
    const strength = await getRotation('strength')
    const run = await getRotation('run')
    const workouts = new Map((await db.workouts.toArray()).map(w => [w.id, w]))
    const exercises = new Map((await db.exercises.toArray()).map(e => [e.id, e]))
    return { strength, run, workouts, exercises }
  }, [])
  const [openW, setOpenW] = useState<string | null>(null)
  const [tech, setTech] = useState<TechniqueCard | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [newEx, setNewEx] = useState(false)

  if (!data) return null
  const { workouts, exercises } = data

  const section = (track: Track, title: string, desc: string) => {
    const { ids, idx } = data[track]
    const move = async (i: number, d: number) => {
      const j = i + d
      if (j < 0 || j >= ids.length) return
      const r = [...ids]; const nextId = r[idx];
      [r[i], r[j]] = [r[j], r[i]]
      await setRotation(track, r, r.indexOf(nextId))
    }
    return (
      <section className="space-y-2">
        <div>
          <h2 className="text-lg font-bold text-accent">{title}</h2>
          <p className="text-sm text-muted">{desc}</p>
        </div>
        {ids.map((id, i) => {
          const w = workouts.get(id)
          if (!w) return null
          const isOpen = openW === id
          return (
            <Card key={id} className="p-0">
              <div className="flex items-center gap-2 p-3">
                <div className="flex flex-col">
                  <button className="px-2 text-muted disabled:opacity-20" disabled={i === 0} onClick={() => move(i, -1)}>▲</button>
                  <button className="px-2 text-muted disabled:opacity-20" disabled={i === ids.length - 1} onClick={() => move(i, 1)}>▼</button>
                </div>
                <button className="flex-1 text-start" onClick={() => setOpenW(isOpen ? null : id)}>
                  <div className="flex items-center gap-2 font-bold">{w.name}
                    {i === idx && <span className="rounded bg-accent px-1.5 text-[10px] text-accent-ink">הבא</span>}
                  </div>
                  <div className="text-sm text-muted">{w.subtitle}</div>
                </button>
                {i !== idx && <button className="rounded-lg bg-card2 px-2 py-1 text-xs" onClick={() => setRotationIndex(track, i)}>קבע כבא</button>}
              </div>
              {isOpen && <WorkoutEditor w={w} exercises={exercises} onTech={setTech} />}
            </Card>
          )
        })}
      </section>
    )
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">תוכנית</h1>
        <p className="text-sm text-muted">שני מסלולים נפרדים שרצים בסבב, בלי קשר לימי השבוע. סיום אימון מקדם רק את המסלול שלו, אז אפשר לשלב ריצה בכל מקום: A, B, ריצה, C, ריצה...</p>
      </div>

      {section('strength', 'מסלול כוח · גוף מלא', 'מטרה: 3 בשבוע.')}
      {section('run', 'מסלול ריצה', 'מטרה: 2 בשבוע. פעם בחודש: מבחן 3 ק"מ במקום הריצה האיכותית.')}

      <Card className="space-y-2">
        <div className="font-bold">איפוס הסבב</div>
        <p className="text-sm text-muted">מחזיר את שני המסלולים להתחלה ({workouts.get(data.strength.ids[0])?.name} ו{workouts.get(data.run.ids[0])?.name}). ההיסטוריה לא נמחקת.</p>
        {!confirmReset
          ? <Btn kind="soft" className="w-full" onClick={() => setConfirmReset(true)}>אפס את הסבב להתחלה</Btn>
          : <div className="flex gap-2">
              <Btn className="flex-1" onClick={async () => { await setRotationIndex('strength', 0); await setRotationIndex('run', 0); setConfirmReset(false) }}>כן, אפס</Btn>
              <Btn kind="soft" className="flex-1" onClick={() => setConfirmReset(false)}>ביטול</Btn>
            </div>}
      </Card>

      <Btn kind="soft" className="w-full" onClick={() => setNewEx(true)}>+ תרגיל חדש לספרייה</Btn>

      <Sheet open={!!tech} onClose={() => setTech(null)} title={tech?.title ?? ''}>
        {tech && <TechniqueView card={tech} />}
      </Sheet>
      <NewExerciseSheet open={newEx} onClose={() => setNewEx(false)} />
    </div>
  )
}

function WorkoutEditor({ w, exercises, onTech }: { w: Workout; exercises: Map<string, Exercise>; onTech: (c: TechniqueCard) => void }) {
  const [edit, setEdit] = useState<number | null>(null)
  const [swapIdx, setSwapIdx] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  const save = (items: PlannedExercise[]) => db.workouts.update(w.id, { items, updatedAt: Date.now() })
  const patch = (i: number, p: Partial<PlannedExercise>) => save(w.items.map((it, k) => (k === i ? { ...it, ...p } : it)))
  const moveItem = (i: number, d: number) => {
    const j = i + d; if (j < 0 || j >= w.items.length) return
    const items = [...w.items];[items[i], items[j]] = [items[j], items[i]]; save(items)
  }

  if (w.type === 'run') return <div className="border-t border-line p-3 text-sm">{w.description}</div>

  return (
    <div className="space-y-2 border-t border-line p-3">
      {w.items.map((it, i) => {
        const ex = exercises.get(it.exerciseId)
        const reps = it.seconds ? `${it.seconds} שנ׳` : it.repsMin === it.repsMax ? `${it.repsMin}` : `${it.repsMin}–${it.repsMax}`
        return (
          <div key={i} className="rounded-xl bg-card2 p-3">
            <button className="flex w-full items-start justify-between text-start" onClick={() => setEdit(edit === i ? null : i)}>
              <div>
                <div className="font-bold">{ex?.name}</div>
                <div className="tnum text-sm text-muted">{it.sets} סטים × {reps}{it.seconds ? '' : ' חזרות'} · מנוחה {fmtDuration(it.restSec)}{it.startWeight ? ` · פתיחה ${it.startWeight} ק"ג` : ''}</div>
              </div>
              <span className="text-xs text-muted">ערוך</span>
            </button>
            {edit === i && (
              <div className="mt-3 space-y-3 border-t border-line pt-3">
                <Row label="סטים"><Stepper value={it.sets} step={1} min={1} onChange={v => patch(i, { sets: v })} /></Row>
                {it.seconds ? (
                  <Row label="שניות"><Stepper value={it.seconds} step={5} onChange={v => patch(i, { seconds: v })} /></Row>
                ) : (
                  <>
                    <Row label="חזרות מינ׳"><Stepper value={it.repsMin} step={1} min={1} onChange={v => patch(i, { repsMin: v, repsMax: Math.max(v, it.repsMax) })} /></Row>
                    <Row label="חזרות מקס׳"><Stepper value={it.repsMax} step={1} min={1} onChange={v => patch(i, { repsMax: v, repsMin: Math.min(v, it.repsMin) })} /></Row>
                  </>
                )}
                <Row label="מנוחה (שנ׳)"><Stepper value={it.restSec} step={15} min={15} onChange={v => patch(i, { restSec: v })} /></Row>
                {ex?.kind === 'weight' && <Row label='משקל פתיחה'><Stepper value={it.startWeight ?? 0} step={2.5} onChange={v => patch(i, { startWeight: v })} /></Row>}
                <input value={it.note ?? ''} onChange={e => patch(i, { note: e.target.value })} placeholder="הערה"
                  className="w-full rounded-lg bg-bg p-2 text-sm" />
                <div className="flex flex-wrap gap-2 text-sm">
                  <button className="rounded-lg bg-bg px-3 py-1.5" onClick={() => moveItem(i, -1)}>הזז למעלה</button>
                  <button className="rounded-lg bg-bg px-3 py-1.5" onClick={() => moveItem(i, 1)}>הזז למטה</button>
                  <button className="rounded-lg bg-bg px-3 py-1.5" onClick={() => setSwapIdx(i)}>החלף</button>
                  {ex && techniqueFor(ex.id, ex.technique) && <button className="rounded-lg bg-bg px-3 py-1.5" onClick={() => onTech(techniqueFor(ex.id, ex.technique)!)}>טכניקה</button>}
                  <button className="rounded-lg px-3 py-1.5 text-danger" onClick={() => { setEdit(null); save(w.items.filter((_, k) => k !== i)) }}>הסר</button>
                </div>
              </div>
            )}
          </div>
        )
      })}
      <button className="w-full rounded-lg border border-dashed border-line py-2 text-sm text-muted" onClick={() => setAdding(true)}>+ הוסף תרגיל</button>
      <SwapSheet open={swapIdx !== null} current={swapIdx !== null ? exercises.get(w.items[swapIdx].exerciseId) : undefined}
        onClose={() => setSwapIdx(null)} onPick={e => { if (swapIdx !== null) patch(swapIdx, { exerciseId: e.id, startWeight: undefined }); setSwapIdx(null) }} />
      <SwapSheet open={adding} onClose={() => setAdding(false)}
        onPick={e => { save([...w.items, { exerciseId: e.id, sets: 3, repsMin: 8, repsMax: 12, restSec: 90, ...(e.kind === 'time' ? { seconds: 30, repsMin: 1, repsMax: 1 } : {}) }]); setAdding(false) }} />
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex items-center justify-between"><span className="text-sm">{label}</span>{children}</div>
}

function NewExerciseSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState('')
  const [muscle, setMuscle] = useState<Muscle>('חזה')
  const [kind, setKind] = useState<Exercise['kind']>('weight')
  const [equipment, setEquipment] = useState('מכונה')
  const [perHand, setPerHand] = useState(false)
  const save = async () => {
    await db.exercises.add({ id: uid(), name: name.trim(), muscle, kind, equipment, perHand, increment: 2.5, custom: true, updatedAt: Date.now() })
    setName(''); onClose()
  }
  const sel = 'w-full rounded-xl bg-card2 p-3'
  return (
    <Sheet open={open} onClose={onClose} title="תרגיל חדש">
      <div className="space-y-3">
        <input value={name} onChange={e => setName(e.target.value)} placeholder="שם התרגיל" className={sel} />
        <select value={muscle} onChange={e => setMuscle(e.target.value as Muscle)} className={sel}>
          {MUSCLES.map(m => <option key={m}>{m}</option>)}
        </select>
        <select value={kind} onChange={e => setKind(e.target.value as Exercise['kind'])} className={sel}>
          <option value="weight">משקל + חזרות</option>
          <option value="bodyweight">משקל גוף (חזרות)</option>
          <option value="time">זמן</option>
        </select>
        <select value={equipment} onChange={e => setEquipment(e.target.value)} className={sel}>
          {['מוט', 'משקולות', 'משקולת', 'כבל', 'מכונה', 'משקל גוף', 'קטלבל', 'גומייה'].map(x => <option key={x}>{x}</option>)}
        </select>
        <label className="flex items-center justify-between rounded-xl bg-card2 p-3">
          <span>המשקל נרשם לכל יד</span>
          <input type="checkbox" checked={perHand} onChange={e => setPerHand(e.target.checked)} className="h-5 w-5" />
        </label>
        <Btn className="w-full" disabled={!name.trim()} onClick={save}>הוסף לספרייה</Btn>
      </div>
    </Sheet>
  )
}
