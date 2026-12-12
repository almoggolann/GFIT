import { getSetting, setSetting, type Workout } from './db'

/** The Apps Script the user pastes into script.google.com (runs under their own Google account). */
export const BRIDGE_SCRIPT = `// GFIT - גשר ליומן גוגל. רץ בחשבון שלך בלבד.
// מחזיר רק אירועים שבכותרת שלהם יש: אימון / ריצה / GFIT / משמרת
const DAYS_BACK = 2;
const DAYS_AHEAD = 21;
const MATCH = /אימון|ריצה|GFIT|משמרת/i;

function doGet() {
  const now = Date.now();
  const from = new Date(now - DAYS_BACK * 864e5);
  const to = new Date(now + DAYS_AHEAD * 864e5);
  const events = CalendarApp.getDefaultCalendar().getEvents(from, to)
    .filter(function (ev) { return MATCH.test(ev.getTitle()); })
    .map(function (ev) {
      return {
        id: ev.getId() + '@' + ev.getStartTime().getTime(),
        title: ev.getTitle(),
        start: ev.getStartTime().getTime(),
        end: ev.getEndTime().getTime(),
        allDay: ev.isAllDayEvent(),
      };
    });
  return ContentService.createTextOutput(JSON.stringify({ app: 'GFIT', ok: true, events: events }))
    .setMimeType(ContentService.MimeType.JSON);
}
`

export interface CalEvent { id: string; title: string; start: number; end: number; allDay: boolean }
export interface CalState { url: string; events: CalEvent[]; syncedAt: number; error?: string }

export async function getCal(): Promise<CalState> {
  return {
    url: await getSetting<string>('calendarUrl', ''),
    events: await getSetting<CalEvent[]>('calendarEvents', []),
    syncedAt: await getSetting<number>('calendarSyncedAt', 0),
    error: await getSetting<string | undefined>('calendarError', undefined),
  }
}

export function validBridgeUrl(url: string) {
  return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url.trim())
}

export async function syncCalendar(force = false): Promise<CalState> {
  const st = await getCal()
  if (!st.url) return st
  if (!force && Date.now() - st.syncedAt < 5 * 60000) return st
  try {
    const res = await fetch(st.url, { redirect: 'follow' })
    const data = await res.json()
    if (data?.app !== 'GFIT' || !Array.isArray(data.events)) throw new Error('תשובה לא צפויה מהגשר')
    await setSetting('calendarEvents', data.events)
    await setSetting('calendarSyncedAt', Date.now())
    await setSetting('calendarError', undefined)
  } catch (e) {
    await setSetting('calendarError', navigator.onLine ? `הסנכרון נכשל: ${(e as Error).message}` : 'אין חיבור לאינטרנט')
  }
  return getCal()
}

export const isShift = (e: CalEvent) => e.title.includes('משמרת')

/** Match a calendar event to a workout template. */
export function matchWorkout(e: CalEvent, workouts: Workout[], nextOfType: (t: Workout['type']) => Workout | undefined): Workout | undefined {
  if (isShift(e)) return undefined
  const t = e.title
  // longest name first so "ריצה איכותית" wins over "ריצה"
  const byName = [...workouts].sort((a, b) => b.name.length - a.name.length).find(w => t.includes(w.name))
  if (byName) return byName
  const letter = t.match(/(?:^|[\s·:-])([A-Ca-c])(?:$|[\s·:-])/)
  if (letter) { const w = workouts.find(x => x.id === letter[1].toUpperCase()); if (w) return w }
  if (/אינטרוול|איכות/.test(t)) return workouts.find(w => w.runKind === 'intervals')
  if (/ריצה/.test(t)) return nextOfType('run')
  if (/אימון|GFIT/i.test(t)) return nextOfType('strength')
  return undefined
}

/** A shift that ended in the last 12 hours, or is happening now. */
export function recentShift(events: CalEvent[], now = Date.now()) {
  return events.find(e => isShift(e) && e.start <= now && now - e.end < 12 * 3600000)
}
