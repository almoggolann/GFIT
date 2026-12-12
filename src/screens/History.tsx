import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Session } from '../db'
import { fmtDate, fmtDuration, fmtTime, paceStr } from '../lib'
import { Btn, Card, Sheet } from '../ui'

const RUN_LABEL = { easy: 'ריצה קלה', intervals: 'אינטרוולים', test3k: 'מבחן 3 ק"מ' }

export default function History() {
  const sessions = useLiveQuery(() => db.sessions.where('status').equals('done').reverse().sortBy('startedAt'), [])
  const exNames = useLiveQuery(async () => new Map((await db.exercises.toArray()).map(e => [e.id, e])), [])
  const [open, setOpen] = useState<Session | null>(null)
  const [confirmDel, setConfirmDel] = useState(false)

  if (!sessions || !exNames) return null

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold">היסטוריה</h1>
      {sessions.length === 0 && <Card className="text-center text-muted">עוד אין אימונים. האימון הראשון מחכה במסך הבית.</Card>}
      {sessions.map(s => (
        <button key={s.id} className="w-full rounded-2xl bg-card p-4 text-start" onClick={() => { setOpen(s); setConfirmDel(false) }}>
          <div className="flex items-baseline justify-between">
            <span className="font-bold">{s.workoutName}</span>
            <span className="text-sm text-muted">{fmtDate(s.startedAt)}</span>
          </div>
          <div className="tnum mt-1 text-sm text-muted">
            {s.type === 'run' && s.run
              ? `${s.run.distanceKm} ק"מ · ${fmtDuration(s.run.durationSec)} · ${paceStr(s.run.durationSec, s.run.distanceKm)}`
              : `${s.sets.length} סטים · ${s.endedAt ? fmtDuration((s.endedAt - s.startedAt) / 1000) : ''}`}
          </div>
        </button>
      ))}

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? `${open.workoutName} · ${fmtDate(open.startedAt)} ${fmtTime(open.startedAt)}` : ''}>
        {open && (
          <div className="space-y-3">
            {open.readiness && (
              <div className="text-sm text-muted">שינה {open.readiness.sleep}/5 · אנרגיה {open.readiness.energy}/5{open.readiness.afterShift ? ' · אחרי משמרת' : ''}</div>
            )}
            {open.run && (
              <Card className="bg-card2">
                <div>{RUN_LABEL[open.run.kind]}</div>
                <div className="tnum text-lg font-bold">{open.run.distanceKm} ק"מ · {fmtDuration(open.run.durationSec)} · {paceStr(open.run.durationSec, open.run.distanceKm)}</div>
              </Card>
            )}
            {open.exerciseIds.filter((id, i, a) => a.indexOf(id) === i).map(id => {
              const sets = open.sets.filter(x => x.exerciseId === id)
              if (!sets.length) return null
              const ex = exNames.get(id)
              return (
                <div key={id} className="rounded-xl bg-card2 p-3">
                  <div className="font-bold">{ex?.name ?? id}</div>
                  <div className="tnum mt-1 flex flex-wrap gap-2 text-sm">
                    {sets.map(x => (
                      <span key={x.id} className="tnum rounded bg-bg px-2 py-0.5">
                        {ex?.kind === 'time' ? `${x.seconds} שנ׳` : x.weight ? `${x.weight} ק"ג × ${x.reps}` : `${x.reps} חז׳`}{x.rpe ? ` @${x.rpe}` : ''}
                      </span>
                    ))}
                  </div>
                </div>
              )
            })}
            {open.feeling && <div className="text-sm">תחושה: {open.feeling}/5</div>}
            {open.notes && <div className="text-sm text-muted">{open.notes}</div>}
            {!confirmDel
              ? <Btn kind="danger" className="w-full" onClick={() => setConfirmDel(true)}>מחק אימון</Btn>
              : <Btn kind="danger" className="w-full" onClick={async () => { await db.sessions.delete(open.id); setOpen(null) }}>לחץ שוב לאישור מחיקה</Btn>}
          </div>
        )}
      </Sheet>
    </div>
  )
}
