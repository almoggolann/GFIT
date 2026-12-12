import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSetting } from '../db'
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
