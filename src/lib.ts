import { db, getSetting, setSetting, uid, type Exercise, type PlannedExercise, type Session, type SetLog, type Workout } from './db'

export const e1rm = (w: number, r: number) => (r <= 1 ? w : w * (1 + r / 30))
export const round = (n: number, step = 0.5) => Math.round(n / step) * step

export function fmtDuration(sec: number) {
  sec = Math.max(0, Math.round(sec))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}
export function parseDuration(str: string): number {
  const parts = str.trim().split(':').map(Number)
  if (parts.some(isNaN)) return 0
  return parts.reduce((acc, p) => acc * 60 + p, 0)
}
export const paceStr = (sec: number, km: number) => (km > 0 ? `${fmtDuration(sec / km)} לק"מ` : '—')

const dateFmt = new Intl.DateTimeFormat('he-IL', { weekday: 'short', day: 'numeric', month: 'numeric' })
const timeFmt = new Intl.DateTimeFormat('he-IL', { hour: '2-digit', minute: '2-digit' })
export const fmtDate = (t: number) => dateFmt.format(t)
export const fmtTime = (t: number) => timeFmt.format(t)

export function daysAgo(t: number) {
  const start = new Date(); start.setHours(0, 0, 0, 0)
  const d = new Date(t); d.setHours(0, 0, 0, 0)
  const n = Math.round((start.getTime() - d.getTime()) / 86400000)
  return n === 0 ? 'היום' : n === 1 ? 'אתמול' : `לפני ${n} ימים`
}

/** Start of the current week (Sunday, as in Israel). */
export function weekStart() {
  const d = new Date(); d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - d.getDay())
  return d.getTime()
}

// ---------- rotation (two independent tracks: strength and runs) ----------
export type Track = 'strength' | 'run'
const KEYS: Record<Track, [string, string]> = {
  strength: ['rotation', 'rotationIndex'],
  run: ['runRotation', 'runRotationIndex'],
}
export async function getRotation(track: Track) {
  const [k, ki] = KEYS[track]
  const ids = await getSetting<string[]>(k, [])
  const idx = await getSetting<number>(ki, 0)
  return { ids, idx: ids.length ? idx % ids.length : 0 }
}
export async function setRotation(track: Track, ids: string[], idx: number) {
  const [k, ki] = KEYS[track]
  await setSetting(k, ids); await setSetting(ki, idx)
}
export async function setRotationIndex(track: Track, idx: number) {
  await setSetting(KEYS[track][1], idx)
}
export async function advanceRotation(fromWorkoutId: string, track: Track) {
  const { ids, idx } = await getRotation(track)
  if (!ids.length) return
  const pos = ids.indexOf(fromWorkoutId)
  await setRotationIndex(track, ((pos >= 0 ? pos : idx) + 1) % ids.length)
}
export async function skipRotation(track: Track) {
  const { ids, idx } = await getRotation(track)
  if (ids.length) await setRotationIndex(track, (idx + 1) % ids.length)
}

// ---------- history-driven prefill ----------
export async function lastSetsFor(exerciseId: string, excludeSessionId?: string): Promise<{ sets: SetLog[]; at: number } | null> {
  const sessions = await db.sessions.where('status').equals('done').reverse().sortBy('startedAt')
  for (const s of sessions) {
    if (s.id === excludeSessionId) continue
    const sets = s.sets.filter(x => x.exerciseId === exerciseId && x.done)
    if (sets.length) return { sets, at: s.startedAt }
  }
  return null
}

/** Simple progression hint (the full smart coach comes in phase 4). */
export function progressionHint(plan: PlannedExercise, ex: Exercise, last: SetLog[] | undefined) {
  if (!last?.length || ex.kind !== 'weight') return null
  const work = last.filter(s => s.done)
  const allTop = work.length >= plan.sets && work.every(s => s.reps >= plan.repsMax)
  const hardLast = (work[work.length - 1]?.rpe ?? 0) >= 9.5
  if (allTop && !hardLast) {
    const inc = plan.main ? ex.increment : Math.min(ex.increment, 2.5)
    return { up: inc, text: `בפעם הקודמת השלמת את כל החזרות. נסה +${inc} ק"ג` }
  }
  return null
}

export async function buildSets(sessionId: string, plan: PlannedExercise, ex: Exercise): Promise<SetLog[]> {
  const last = await lastSetsFor(ex.id, sessionId)
  const hint = progressionHint(plan, ex, last?.sets)
  const out: SetLog[] = []
  for (let i = 0; i < plan.sets; i++) {
    const prev = last?.sets[i] ?? last?.sets[last.sets.length - 1]
    let weight = prev?.weight ?? plan.startWeight ?? 0
    let reps = prev?.reps ?? plan.repsMin
    if (hint) { weight = weight + hint.up; reps = plan.repsMin }
    out.push({
      id: uid(), exerciseId: ex.id, setNo: i + 1, weight, reps,
      seconds: ex.kind === 'time' ? (prev?.seconds ?? plan.seconds ?? 30) : undefined,
      done: false,
    })
  }
  return out
}

export async function startSession(w: Workout, readiness?: Session['readiness']): Promise<string> {
  const id = uid()
  const exercises = await db.exercises.bulkGet(w.items.map(i => i.exerciseId))
  const sets: SetLog[] = []
  for (let i = 0; i < w.items.length; i++) {
    const ex = exercises[i]
    if (ex) sets.push(...(await buildSets(id, w.items[i], ex)))
  }
  const now = Date.now()
  await db.sessions.add({
    id, workoutId: w.id, workoutName: w.name, type: w.type, status: 'active', startedAt: now,
    readiness, exerciseIds: w.items.map(i => i.exerciseId), sets, updatedAt: now,
  })
  return id
}

// ---------- personal records ----------
export async function isPR(exerciseId: string, weight: number, reps: number, sessionId: string) {
  if (weight <= 0 || reps <= 0) return null
  const all = await db.sessions.toArray()
  let bestW = 0, best1 = 0, any = false
  for (const s of all) {
    for (const x of s.sets) {
      if (x.exerciseId !== exerciseId || !x.done) continue
      if (s.id === sessionId && x.weight === weight && x.reps === reps) continue
      any = true
      bestW = Math.max(bestW, x.weight)
      best1 = Math.max(best1, e1rm(x.weight, x.reps))
    }
  }
  if (!any) return null // first time is not a record
  if (weight > bestW) return `שיא משקל חדש: ${weight} ק"ג`
  if (e1rm(weight, reps) > best1 + 0.01) return `שיא 1RM משוער: ${round(e1rm(weight, reps))} ק"ג`
  return null
}

// ---------- readiness ----------
export function readinessAdvice(r?: Session['readiness'], type?: Workout['type']) {
  if (!r) return null
  const score = r.sleep + r.energy - (r.afterShift ? 2 : 0)
  if (score <= 4) return type === 'run'
    ? 'מוכנות נמוכה: עדיף ריצה קלה במקום אינטרוולים, או לקצר.'
    : 'מוכנות נמוכה: שמור על המשקלים של הפעם הקודמת ואפשר להוריד סט אחד בכל תרגיל.'
  if (score <= 6) return 'מוכנות בינונית: עבוד לפי התוכנית, בלי לחפש שיאים היום.'
  return 'מוכנות טובה. לך על זה.'
}

// ---------- Google Calendar link ----------
export function calendarUrl(w: Workout, start: Date, exNames: string[]) {
  const end = new Date(start.getTime() + w.estMinutes * 60000)
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const details = w.type === 'run' ? (w.description ?? '') : exNames.join('\n')
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: `GFIT · ${w.name}`,
    dates: `${f(start)}/${f(end)}`,
    details: `${w.subtitle}\n\n${details}`,
  })
  return `https://calendar.google.com/calendar/render?${q.toString()}`
}

// ---------- backup ----------
export async function exportData() {
  const data = {
    app: 'GFIT', version: 1, exportedAt: new Date().toISOString(),
    exercises: await db.exercises.toArray(),
    workouts: await db.workouts.toArray(),
    sessions: await db.sessions.toArray(),
    settings: await db.settings.toArray(),
  }
  const json = JSON.stringify(data)
  const name = `gfit-backup-${new Date().toISOString().slice(0, 10)}.json`
  const file = new File([json], name, { type: 'application/json' })
  let shared = false
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'GFIT גיבוי' }); shared = true }
    catch (e) { if ((e as Error).name === 'AbortError') return false }
  }
  if (!shared) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file); a.download = name; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  await setSetting('lastBackupAt', Date.now())
  return true
}

export async function importData(file: File) {
  const data = JSON.parse(await file.text())
  if (data?.app !== 'GFIT') throw new Error('זה לא קובץ גיבוי של GFIT')
  await db.transaction('rw', db.exercises, db.workouts, db.sessions, db.settings, async () => {
    await Promise.all([db.exercises.clear(), db.workouts.clear(), db.sessions.clear(), db.settings.clear()])
    await db.exercises.bulkPut(data.exercises ?? [])
    await db.workouts.bulkPut(data.workouts ?? [])
    await db.sessions.bulkPut(data.sessions ?? [])
    await db.settings.bulkPut(data.settings ?? [])
  })
}

// ---------- sound ----------
let ctx: AudioContext | null = null
export function unlockAudio() {
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    if (ctx.state === 'suspended') ctx.resume()
  } catch { /* ignore */ }
}
export function beep(times = 3) {
  try {
    unlockAudio()
    if (!ctx) return
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator(); const g = ctx.createGain()
      o.frequency.value = 880; o.connect(g); g.connect(ctx.destination)
      const t = ctx.currentTime + i * 0.35
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25)
      o.start(t); o.stop(t + 0.3)
    }
    navigator.vibrate?.([200, 100, 200])
  } catch { /* ignore */ }
}
