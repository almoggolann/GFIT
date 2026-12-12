import Dexie, { type EntityTable } from 'dexie'

export type MeasureKind = 'weight' | 'bodyweight' | 'time'
export type Muscle =
  | 'רגליים' | 'ישבן' | 'ירך אחורית' | 'חזה' | 'גב' | 'כתפיים' | 'יד קדמית' | 'יד אחורית' | 'בטן'

export interface Exercise {
  id: string
  name: string
  kind: MeasureKind
  muscle: Muscle
  secondary?: Muscle[]
  equipment: string
  /** dumbbell-style: weight is per hand */
  perHand?: boolean
  /** default weight jump in kg */
  increment: number
  /** key into technique cards */
  technique?: string
  custom?: boolean
  updatedAt: number
}

export interface PlannedExercise {
  exerciseId: string
  sets: number
  repsMin: number
  repsMax: number
  /** seconds, for time-based exercises */
  seconds?: number
  restSec: number
  /** starting weight before any history exists */
  startWeight?: number
  note?: string
  /** main lift: progression +2.5/+5 kg; accessory: double progression */
  main?: boolean
}

export type WorkoutType = 'strength' | 'run'
export type RunKind = 'easy' | 'intervals' | 'test3k'

export interface Workout {
  id: string
  name: string
  subtitle: string
  type: WorkoutType
  runKind?: RunKind
  items: PlannedExercise[]
  /** text instructions for runs */
  description?: string
  estMinutes: number
  updatedAt: number
}

export interface SetLog {
  id: string
  exerciseId: string
  setNo: number
  weight: number
  reps: number
  seconds?: number
  rpe?: number
  done: boolean
  doneAt?: number
}

export interface RunLog {
  kind: RunKind
  distanceKm: number
  durationSec: number
  feeling?: number
}

export interface Readiness {
  sleep: number
  energy: number
  afterShift: boolean
}

export interface Session {
  id: string
  workoutId: string
  workoutName: string
  type: WorkoutType
  status: 'active' | 'done'
  startedAt: number
  endedAt?: number
  readiness?: Readiness
  feeling?: number
  notes?: string
  /** exercise order as performed (allows swaps) */
  exerciseIds: string[]
  sets: SetLog[]
  run?: RunLog
  updatedAt: number
}

export interface Setting {
  key: string
  value: unknown
}

export const db = new Dexie('gfit') as Dexie & {
  exercises: EntityTable<Exercise, 'id'>
  workouts: EntityTable<Workout, 'id'>
  sessions: EntityTable<Session, 'id'>
  settings: EntityTable<Setting, 'key'>
}

db.version(1).stores({
  exercises: 'id, name, muscle',
  workouts: 'id',
  sessions: 'id, startedAt, status, workoutId',
  settings: 'key',
})

export const uid = () =>
  (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36))

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const s = await db.settings.get(key)
  return (s?.value as T) ?? fallback
}
export async function setSetting(key: string, value: unknown) {
  await db.settings.put({ key, value })
}
