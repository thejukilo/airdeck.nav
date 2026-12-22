import type { AirspaceStatus, Awareness, AirspaceHit } from "../nav/airspace";

/**
 * Glanceable airspace awareness: what you're inside now and what's ahead on
 * track, with the vertical advice (stay below / above, or conflict) so you can
 * climb, descend or divert in time.
 */
function fmtDist(nm?: number) {
  return nm == null ? "" : `${nm.toFixed(1)} NM`;
}
function fmtEte(min?: number) {
  if (min == null) return "";
  return min < 1 ? "<1 min" : `${Math.round(min)} min`;
}
function fmtFt(n: number) {
  return `${Math.max(0, Math.round(n)).toLocaleString()} ft`;
}

type Level = "ok" | "warn" | "danger";

const isRestricted = (c: string) =>
  c === "restricted" || c === "danger" || c === "prohibited";

function aheadAdvice(h: AirspaceHit): { text: string; level: Level } {
  // You'll cross laterally but your level keeps you clear.
  if (h.vertical === "below") return { text: `Stays clear below ${h.lower}`, level: "ok" };
  if (h.vertical === "above") return { text: `Stays clear above ${h.upper}`, level: "ok" };
  // At your current altitude you'd enter it.
  if (isRestricted(h.category)) {
    return { text: "Restricted — avoid or confirm not active", level: "danger" };
  }
  return {
    text: `Controlled (Class ${h.class || "?"}) — clearance required`,
    level: "warn",
  };
}

function insideTag(h: AirspaceHit): { text: string; level: Level } {
  // Airspace below you (you're above its ceiling) — least critical.
  if (h.vertical === "above") return { text: `${fmtFt(h.altMarginFt)} above top`, level: "ok" };
  // Airspace above you (you're under its floor) — climb caution.
  if (h.vertical === "below") return { text: `${fmtFt(h.altMarginFt)} to base`, level: "warn" };
  // You're vertically inside it — a bust / clearance needed.
  return { text: isRestricted(h.category) ? "RESTRICTED" : "INSIDE", level: "danger" };
}

/** Second line under an "around you" row: the actionable vertical advice. */
function insideAdvice(h: AirspaceHit): string {
  if (h.vertical === "below") return `Base ${h.lower} — stay below`;
  if (h.vertical === "above") return `Top ${h.upper} — clear above`;
  return `${h.class ? `Class ${h.class} · ` : ""}${h.lower}–${h.upper}`;
}

const NO_DATA: Record<Exclude<AirspaceStatus, "ok">, { name: string; chip: string; sub: string; level: Level }> = {
  loading: { name: "Loading airspace", chip: "WAIT", sub: "Not checked yet.", level: "warn" },
  unavailable: {
    name: "No airspace data",
    chip: "NOT CHECKED",
    sub: "Live airspace could not be loaded. Use the chart.",
    level: "danger",
  },
  "no-position": { name: "No position", chip: "NOT CHECKED", sub: "Waiting for a GPS fix.", level: "warn" },
};

export function AwarenessPanel({
  awareness,
  status,
}: {
  awareness: Awareness | null;
  status: AirspaceStatus;
}) {
  // "Clear" is a claim. Without data covering the aircraft, say so instead.
  if (status !== "ok") {
    const n = NO_DATA[status];
    return (
      <div className="aware panel">
        <div className="aware-section">
          <div className="aware-head">Airspace</div>
          <div className="aware-row">
            <div className="aware-main">
              <span className="aware-name">{n.name}</span>
              <span className={`aware-chip ${n.level}`}>{n.chip}</span>
            </div>
            <div className="aware-sub">{n.sub}</div>
          </div>
        </div>
      </div>
    );
  }

  const inside = awareness?.inside ?? [];
  const ahead = awareness?.ahead ?? [];

  // Always show a readout — including an explicit "clear" state — so the pilot
  // always knows the airspace picture, not just when there's a conflict.
  if (!inside.length && !ahead.length) {
    return (
      <div className="aware panel">
        <div className="aware-section">
          <div className="aware-head">Airspace</div>
          <div className="aware-row">
            <div className="aware-main">
              <span className="aware-name">Clear</span>
              <span className="aware-chip ok">OK</span>
            </div>
            <div className="aware-sub">No controlled or restricted airspace at your level.</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="aware panel">
      {inside.length > 0 && (
        <div className="aware-section">
          <div className="aware-head">Around you</div>
          {inside.map((h, i) => {
            const tag = insideTag(h);
            return (
              <div className="aware-row" key={`in-${i}`}>
                <div className="aware-main">
                  <span className="aware-name">{h.name}</span>
                  <span className={`aware-chip ${tag.level}`}>{tag.text}</span>
                </div>
                <div className="aware-sub">{insideAdvice(h)}</div>
              </div>
            );
          })}
        </div>
      )}

      {ahead.length > 0 && (
        <div className="aware-section">
          <div className="aware-head">Ahead on track</div>
          {ahead.map((h, i) => {
            const adv = aheadAdvice(h);
            return (
              <div className="aware-row" key={`ah-${i}`}>
                <div className="aware-main">
                  <span className="aware-name">{h.name}</span>
                  <span className="aware-dist">
                    {fmtDist(h.distanceNm)}
                    {h.etaMin != null ? ` · ${fmtEte(h.etaMin)}` : ""}
                  </span>
                </div>
                <div className="aware-sub">
                  {h.class ? `Class ${h.class} · ` : ""}
                  {h.lower}–{h.upper}
                </div>
                <div className={`aware-advice ${adv.level}`}>{adv.text}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
