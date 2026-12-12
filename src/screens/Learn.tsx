import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Exercise } from '../db'
import { PRINCIPLES, techniqueFor } from '../technique'
import { TechniqueView } from '../TechniqueView'
import { Card, Sheet } from '../ui'

export default function Learn() {
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])
  const [open, setOpen] = useState<number | null>(0)
  const [ex, setEx] = useState<Exercise | null>(null)
  const byMuscle = useMemo(() => {
    const m = new Map<string, Exercise[]>()
    for (const e of exercises ?? []) if (techniqueFor(e.id, e.technique)) m.set(e.muscle, [...(m.get(e.muscle) ?? []), e])
    return [...m.entries()]
  }, [exercises])
  const card = ex ? techniqueFor(ex.id, ex.technique) : undefined

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">פינה מקצועית</h1>
      <p className="text-sm text-muted">איך לבנות שריר בצורה בריאה: העקרונות שהתוכנית שלך בנויה עליהם, וטכניקה לכל תרגיל.</p>

      <section className="space-y-2">
        <h2 className="font-bold text-accent">עקרונות אימון</h2>
        {PRINCIPLES.map((p, i) => (
          <Card key={p.title} className="p-0">
            <button className="flex w-full items-center justify-between p-4 text-start" onClick={() => setOpen(open === i ? null : i)}>
              <span className="font-bold">{p.title}</span><span className="text-muted">{open === i ? '▴' : '▾'}</span>
            </button>
            {open === i && (
              <ul className="space-y-2 px-4 pb-4 text-sm">
                {p.body.map(b => <li key={b} className="flex gap-2"><span className="text-accent">•</span><span>{b}</span></li>)}
              </ul>
            )}
          </Card>
        ))}
      </section>

      <section className="space-y-2">
        <h2 className="font-bold text-accent">טכניקה לפי תרגיל</h2>
        {byMuscle.map(([muscle, list]) => (
          <Card key={muscle}>
            <div className="mb-2 text-sm text-muted">{muscle}</div>
            <div className="flex flex-wrap gap-2">
              {list.map(e => (
                <button key={e.id} className="rounded-lg bg-card2 px-3 py-2 text-sm" onClick={() => setEx(e)}>{e.name}</button>
              ))}
            </div>
          </Card>
        ))}
      </section>

      <Sheet open={!!card} onClose={() => setEx(null)} title={ex?.name}>
        {card && <TechniqueView card={card} />}
      </Sheet>
    </div>
  )
}
