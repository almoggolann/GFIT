import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSetting, setSetting } from '../db'
import { BRIDGE_SCRIPT, getCal, syncCalendar, validBridgeUrl } from '../calendar'
import { exportData, fmtDate, importData } from '../lib'
import { Btn, Card } from '../ui'

export default function Settings() {
  const info = useLiveQuery(async () => ({
    lastBackupAt: await getSetting<number>('lastBackupAt', 0),
    sessions: await db.sessions.where('status').equals('done').count(),
  }), [])
  const persisted = useLiveQuery(async () => (await navigator.storage?.persisted?.()) ?? false, [])
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [pending, setPending] = useState<File | null>(null)
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">הגדרות</h1>

      {!standalone && (
        <Card className="space-y-2 border border-accent/40">
          <div className="font-bold">התקנה למסך הבית (חובה באייפון)</div>
          <ol className="list-decimal space-y-1 pe-1 ps-5 text-sm">
            <li>פתח את הכתובת הזו ב-Safari.</li>
            <li>לחץ על כפתור השיתוף (ריבוע עם חץ למעלה).</li>
            <li>בחר "הוספה למסך הבית" ואשר.</li>
            <li>מעכשיו פתח את GFIT רק מהאייקון במסך הבית.</li>
          </ol>
          <p className="text-xs text-muted">ב-Safari רגיל, אייפון עלול למחוק נתונים של אתר שלא נפתח כמה ימים. אפליקציה מותקנת מוגנת מזה.</p>
        </Card>
      )}

      <CalendarCard />

      <Card className="space-y-3">
        <div className="font-bold">גיבוי הנתונים</div>
        <p className="text-sm text-muted">
          הכל נשמר רק בטלפון ({info?.sessions ?? 0} אימונים). גיבוי אחרון: {info?.lastBackupAt ? fmtDate(info.lastBackupAt) : 'עוד לא'}.
          {persisted ? ' אחסון קבוע: פעיל.' : ''}
        </p>
        <Btn className="w-full" onClick={async () => { if (await exportData()) setMsg('הגיבוי נוצר. שמור אותו בקבצים או בדרייב.') }}>גבה עכשיו (קובץ)</Btn>
        <Btn kind="soft" className="w-full" onClick={() => fileRef.current?.click()}>שחזר מקובץ גיבוי</Btn>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) setPending(f); e.target.value = '' }} />
        {pending && (
          <div className="space-y-2 rounded-xl border border-danger/50 p-3">
            <p className="text-sm">השחזור יחליף את כל הנתונים שבטלפון בתוכן של {pending.name}.</p>
            <div className="flex gap-2">
              <Btn kind="danger" className="flex-1" onClick={async () => {
                try { await importData(pending); setMsg('השחזור הושלם.') } catch (err) { setMsg((err as Error).message) }
                setPending(null)
              }}>שחזר</Btn>
              <Btn kind="soft" className="flex-1" onClick={() => setPending(null)}>ביטול</Btn>
            </div>
          </div>
        )}
        {msg && <p className="text-sm text-accent">{msg}</p>}
      </Card>

      <Card className="space-y-1 text-sm text-muted">
        <div className="font-bold text-white">אודות</div>
        <p>GFIT · שלב 1 (רישום אימונים). יחידות: ק"ג, ק"מ.</p>
        <p>בקרוב: גרפים והתקדמות, יעדים, סנכרון ליומן גוגל, מאמן חכם.</p>
      </Card>
    </div>
  )
}

function CalendarCard() {
  const cal = useLiveQuery(() => getCal(), [])
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [showHow, setShowHow] = useState(false)
  if (!cal) return null

  const connect = async () => {
    const u = url.trim()
    if (!validBridgeUrl(u)) { setMsg('הכתובת צריכה להיראות כך: https://script.google.com/macros/s/.../exec'); return }
    setBusy(true)
    await setSetting('calendarUrl', u)
    const st = await syncCalendar(true)
    setBusy(false)
    setMsg(st.error ? st.error : `מחובר! נמצאו ${st.events.length} אירועים רלוונטיים.`)
    if (st.error) await setSetting('calendarUrl', '')
  }

  return (
    <Card className="space-y-3">
      <div className="font-bold">יומן גוגל</div>
      {cal.url ? (
        <>
          <p className="text-sm text-muted">מחובר. {cal.events.length} אירועים · סנכרון אחרון {cal.syncedAt ? fmtDate(cal.syncedAt) + ' ' + new Date(cal.syncedAt).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }) : '—'}</p>
          {cal.error && <p className="text-sm text-danger">{cal.error}</p>}
          <div className="flex gap-2">
            <Btn kind="soft" className="flex-1" onClick={async () => { setBusy(true); await syncCalendar(true); setBusy(false) }} disabled={busy}>סנכרן עכשיו</Btn>
            <Btn kind="ghost" className="flex-1" onClick={async () => { await setSetting('calendarUrl', ''); await setSetting('calendarEvents', []) }}>נתק</Btn>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">כל אירוע שתוסיף ביומן עם המילה "אימון" או "ריצה" בכותרת (למשל "אימון B" או "ריצה קלה") יופיע באפליקציה, והמשמרות ("משמרת") יסומנו אוטומטית בבדיקת המוכנות. ההתראה עצמה מגיעה מיומן גוגל.</p>
          <button className="text-sm text-accent" onClick={() => setShowHow(s => !s)}>{showHow ? 'הסתר הוראות' : 'איך מחברים? (הגדרה חד-פעמית, עדיף מהמחשב)'}</button>
          {showHow && (
            <ol className="list-decimal space-y-2 ps-5 text-sm">
              <li>היכנס ל-<a className="text-accent underline" href="https://script.google.com/home/projects/create" target="_blank" rel="noreferrer">script.google.com</a> עם חשבון הגוגל של היומן. ייפתח פרויקט חדש.</li>
              <li>מחק את מה שכתוב שם, והדבק את הקוד (כפתור "העתק קוד" למטה). שמור עם Ctrl+S.</li>
              <li>לחץ Deploy ← New deployment. ליד Select type לחץ על גלגל השיניים ← Web app.</li>
              <li>Execute as: <b>Me</b>. Who has access: <b>Anyone</b>. לחץ Deploy.</li>
              <li>לחץ Authorize access ובחר את החשבון. אם מופיע "Google hasn't verified this app": Advanced ← Go to ... (unsafe) ← Allow. זה הסקריפט שלך, בחשבון שלך.</li>
              <li>העתק את ה-Web app URL והדבק אותו כאן.</li>
            </ol>
          )}
          {showHow && <Btn kind="soft" className="w-full" onClick={async () => { await navigator.clipboard.writeText(BRIDGE_SCRIPT); setMsg('הקוד הועתק.') }}>העתק קוד</Btn>}
          <input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://script.google.com/macros/s/.../exec" dir="ltr"
            className="w-full rounded-xl bg-card2 p-3 text-sm" />
          <Btn className="w-full" disabled={!url || busy} onClick={connect}>{busy ? 'מתחבר...' : 'חבר'}</Btn>
          <p className="text-xs text-muted">הגשר מחזיר לאפליקציה רק כותרת ושעה של אירועי אימון, ריצה ומשמרת. הכתובת סודית: אל תשתף אותה.</p>
        </>
      )}
      {msg && <p className="text-sm text-accent">{msg}</p>}
    </Card>
  )
}
