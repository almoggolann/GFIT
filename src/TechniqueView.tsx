import type { TechniqueCard } from './technique'

export function TechniqueView({ card }: { card: TechniqueCard }) {
  return (
    <div className="space-y-3">
      {card.intro && <p className="text-sm text-muted">{card.intro}</p>}
      <ol className="space-y-2">
        {card.steps.map((s, i) => (
          <li key={i} className="flex gap-3 rounded-xl bg-card2 p-3">
            <span className="num font-bold text-accent">{i + 1}</span>
            <div><div className="font-bold">{s.h}</div><div className="text-sm">{s.t}</div></div>
          </li>
        ))}
      </ol>
      {card.mistakes?.length ? (
        <div className="rounded-xl bg-card2 p-3">
          <div className="mb-1 font-bold">טעויות נפוצות</div>
          <ul className="list-disc space-y-0.5 ps-5 text-sm">{card.mistakes.map(m => <li key={m}>{m}</li>)}</ul>
        </div>
      ) : null}
      {card.stop && <p className="rounded-xl border border-danger/50 p-3 text-sm">⚠️ {card.stop}</p>}
    </div>
  )
}
