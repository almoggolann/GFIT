import { db, setSetting, type Exercise, type Workout, type PlannedExercise } from './db'

type Ex = Omit<Exercise, 'updatedAt'>
const ex = (
  id: string, name: string, muscle: Exercise['muscle'], equipment: string,
  increment: number, extra: Partial<Ex> = {},
): Ex => ({ id, name, kind: 'weight', muscle, equipment, increment, ...extra })

export const EXERCISES: Ex[] = [
  // legs
  ex('squat', 'סקוואט עם מוט', 'רגליים', 'מוט', 5, { secondary: ['ישבן'], technique: 'squat' }),
  ex('deadlift', 'דדליפט', 'ירך אחורית', 'מוט', 5, { secondary: ['ישבן', 'גב'], technique: 'deadlift' }),
  ex('rdl', 'דדליפט רומני', 'ירך אחורית', 'מוט', 2.5, { secondary: ['ישבן'] }),
  ex('bulgarian', 'סקוואט בולגרי', 'רגליים', 'משקולות', 2, { secondary: ['ישבן'], perHand: true }),
  ex('legpress', 'לחיצת רגליים', 'רגליים', 'מכונה', 5),
  ex('legcurl', 'כפיפת ברכיים במכונה', 'ירך אחורית', 'מכונה', 2.5),
  ex('legext', 'פשיטת ברכיים במכונה', 'רגליים', 'מכונה', 2.5),
  ex('gobletsquat', 'סקוואט גביע', 'רגליים', 'משקולת', 2),
  ex('hipthrust', 'היפ תראסט', 'ישבן', 'מוט', 5),
  ex('lunges', 'מכרעים בהליכה', 'רגליים', 'משקולות', 2, { perHand: true }),
  ex('calf', 'הרמות עקבים', 'רגליים', 'מכונה', 5),
  // chest
  ex('bench', 'לחיצת חזה במוט', 'חזה', 'מוט', 2.5, { secondary: ['יד אחורית', 'כתפיים'], technique: 'bench' }),
  ex('inclinedb', 'לחיצת חזה בשיפוע עם משקולות', 'חזה', 'משקולות', 2, { perHand: true, secondary: ['כתפיים'] }),
  ex('dbbench', 'לחיצת חזה עם משקולות', 'חזה', 'משקולות', 2, { perHand: true }),
  ex('chestpress', 'לחיצת חזה במכונה', 'חזה', 'מכונה', 5),
  ex('pushup', 'שכיבות סמיכה', 'חזה', 'משקל גוף', 0, { kind: 'bodyweight' }),
  ex('cablefly', 'פרפר בכבלים', 'חזה', 'כבל', 2.5),
  // back
  ex('cablerow', 'חתירה בכבל בישיבה', 'גב', 'כבל', 5, { secondary: ['יד קדמית'] }),
  ex('dbrow', 'חתירה ביד אחת עם משקולת', 'גב', 'משקולת', 2, { secondary: ['יד קדמית'] }),
  ex('pullup', 'מתח', 'גב', 'משקל גוף', 0, { kind: 'bodyweight', secondary: ['יד קדמית'] }),
  ex('latpull', 'פולי עליון', 'גב', 'כבל', 5, { secondary: ['יד קדמית'] }),
  ex('barbellrow', 'חתירה במוט', 'גב', 'מוט', 2.5),
  ex('facepull', 'פייס פול', 'כתפיים', 'כבל', 2.5, { secondary: ['גב'] }),
  // shoulders
  ex('ohp_db', 'לחיצת כתפיים בעמידה עם משקולות', 'כתפיים', 'משקולות', 2.5, { perHand: true, secondary: ['יד אחורית'], technique: 'ohp' }),
  ex('ohp', 'לחיצת כתפיים בעמידה במוט', 'כתפיים', 'מוט', 2.5, { secondary: ['יד אחורית'], technique: 'ohp' }),
  ex('lateral', 'הרמות לצדדים', 'כתפיים', 'משקולות', 1, { perHand: true }),
  // arms
  ex('curl', 'כפיפת מרפקים', 'יד קדמית', 'משקולות', 1, { perHand: true }),
  ex('cablecurl', 'כפיפת מרפקים בכבל', 'יד קדמית', 'כבל', 2.5),
  ex('pushdown', 'פשיטת מרפקים בכבל', 'יד אחורית', 'כבל', 2.5),
  ex('dips', 'מקבילים', 'יד אחורית', 'משקל גוף', 0, { kind: 'bodyweight', secondary: ['חזה'] }),
  // core
  ex('plank', 'פלאנק', 'בטן', 'משקל גוף', 0, { kind: 'time' }),
  ex('hangingleg', 'הרמות רגליים בתלייה', 'בטן', 'משקל גוף', 0, { kind: 'bodyweight' }),
  ex('cablecrunch', 'כפיפות בטן בכבל', 'בטן', 'כבל', 2.5),
]

const p = (
  exerciseId: string, sets: number, repsMin: number, repsMax: number, restSec: number,
  extra: Partial<PlannedExercise> = {},
): PlannedExercise => ({ exerciseId, sets, repsMin, repsMax, restSec, ...extra })

type Wk = Omit<Workout, 'updatedAt'>
export const WORKOUTS: Wk[] = [
  {
    id: 'A', name: 'אימון A', subtitle: 'דגש סקוואט ולחיצת חזה', type: 'strength', estMinutes: 70,
    items: [
      p('squat', 4, 5, 5, 150, { main: true, startWeight: 40, note: 'חימום עם מוט ריק. RPE 7–8' }),
      p('bench', 4, 6, 8, 150, { main: true, startWeight: 55 }),
      p('cablerow', 3, 10, 12, 90),
      p('rdl', 3, 8, 10, 90, { note: 'מכין לדדליפט: אגן לאחור, גב ניטרלי' }),
      p('plank', 3, 1, 1, 60, { seconds: 45 }),
    ],
  },
  {
    id: 'RE', name: 'ריצה קלה', subtitle: '20–25 דק׳ בקצב שיחה', type: 'run', runKind: 'easy', estMinutes: 30, items: [],
    description: '20–25 דקות בקצב שיחה, בערך 5:45–6:15 לק"מ. מוסיפים 5 דקות כל שבועיים עד 35–40 דקות.',
  },
  {
    id: 'B', name: 'אימון B', subtitle: 'דגש דדליפט ומשיכה', type: 'strength', estMinutes: 75,
    items: [
      p('deadlift', 3, 5, 5, 180, { main: true, startWeight: 40, note: '4 האימונים הראשונים = טכניקה. צלם סט מהצד' }),
      p('ohp_db', 4, 6, 8, 120, { main: true, startWeight: 12.5, note: 'משקל לכל יד' }),
      p('pullup', 4, 6, 10, 120, { note: 'אפשר להחליף לפולי עליון' }),
      p('bulgarian', 3, 10, 10, 90, { note: '10 לכל רגל' }),
      p('facepull', 3, 15, 15, 60, { note: 'בריאות כתפיים' }),
      p('hangingleg', 3, 12, 12, 60),
    ],
  },
  {
    id: 'RI', name: 'ריצה איכותית', subtitle: 'אינטרוולים 6 × 1 דק׳', type: 'run', runKind: 'intervals', estMinutes: 30, items: [],
    description: 'חימום 10 דק׳, 6 × 1 דק׳ בקצב כ-4:30 לק"מ עם 1.5 דק׳ הליכה/ריצה קלה, שחרור 5 דק׳. פעם בחודש: מבחן 3 ק"מ במקום.',
  },
  {
    id: 'C', name: 'אימון C', subtitle: 'נפח והיפרטרופיה', type: 'strength', estMinutes: 65,
    items: [
      p('legpress', 3, 10, 12, 120),
      p('inclinedb', 3, 8, 12, 90),
      p('dbrow', 3, 10, 12, 90),
      p('lateral', 3, 12, 15, 60),
      p('legcurl', 3, 12, 12, 60),
      p('curl', 3, 12, 12, 30, { note: 'סופרסט עם פשיטת מרפקים' }),
      p('pushdown', 3, 12, 12, 60, { note: 'סופרסט עם כפיפת מרפקים' }),
    ],
  },
]

export const ROTATION = ['A', 'B', 'C']
export const RUN_ROTATION = ['RE', 'RI']

export async function ensureSeeded() {
  try { await navigator.storage?.persist?.() } catch { /* ignore */ }
  const count = await db.exercises.count()
  if (count > 0) { await migrateTracks(); return }
  const now = Date.now()
  await db.transaction('rw', db.exercises, db.workouts, db.settings, async () => {
    await db.exercises.bulkPut(EXERCISES.map(e => ({ ...e, updatedAt: now })))
    await db.workouts.bulkPut(WORKOUTS.map(w => ({ ...w, updatedAt: now })))
    await setSetting('rotation', ROTATION)
    await setSetting('rotationIndex', 0)
    await setSetting('runRotation', RUN_ROTATION)
    await setSetting('runRotationIndex', 0)
  })
}

/** v1 had one mixed rotation; split it into a strength track and a run track. */
async function migrateTracks() {
  if (await db.settings.get('runRotation')) return
  const old = (await db.settings.get('rotation'))?.value as string[] ?? []
  const oldIdx = ((await db.settings.get('rotationIndex'))?.value as number) ?? 0
  const workouts = new Map((await db.workouts.toArray()).map(w => [w.id, w]))
  const split = (type: 'strength' | 'run') => {
    const ids = old.filter(id => workouts.get(id)?.type === type)
    let idx = 0
    for (let k = 0; k < old.length; k++) {
      const id = old[(oldIdx + k) % old.length]
      if (workouts.get(id)?.type === type) { idx = ids.indexOf(id); break }
    }
    return { ids, idx }
  }
  const st = split('strength'), run = split('run')
  await setSetting('rotation', st.ids.length ? st.ids : ROTATION)
  await setSetting('rotationIndex', st.idx)
  await setSetting('runRotation', run.ids.length ? run.ids : RUN_ROTATION)
  await setSetting('runRotationIndex', run.idx)
}
