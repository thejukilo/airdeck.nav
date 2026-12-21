import { useState } from "react";
import { AirportSearch } from "./AirportSearch";
import { Account } from "./Account";
import { prepareFlight, type PrepProgress } from "../flight/prepare";
import type { RoutePlan, Waypoint } from "../nav/route";
import type { BaseMap } from "../map/style";

export interface RecentFlight {
  from: Waypoint;
  to: Waypoint;
}

interface Props {
  from: Waypoint | null;
  to: Waypoint | null;
  plan: RoutePlan | null;
  minAltFt: number;
  basemap: BaseMap;
  recents: RecentFlight[];
  onFrom: (wp: Waypoint | null) => void;
  onTo: (wp: Waypoint | null) => void;
  onMinAlt: (delta: number) => void;
  onSwap: () => void;
  onStart: () => void;
  onOpenMap: () => void;
}

export function Dashboard({
  from,
  to,
  plan,
  minAltFt,
  basemap,
  recents,
  onFrom,
  onTo,
  onMinAlt,
  onSwap,
  onStart,
  onOpenMap,
}: Props) {
  const [prep, setPrep] = useState<PrepProgress | null>(null);
  const ready = Boolean(from && to);

  const start = async (download: boolean) => {
    if (download && from && to) {
      try {
        await prepareFlight(from, to, basemap, setPrep);
      } catch {
        /* best effort */
      }
      setPrep(null);
    }
    onStart();
  };

  const pct = prep && prep.total ? Math.round((prep.done / prep.total) * 100) : 0;

  return (
    <div className="dash">
      <div className="dash-inner">
        <header className="dash-head">
          <img src="/airdeck-a-black.svg" alt="" className="dash-mark" />
          <div>
            <h1 className="dash-title">Airdeck Nav</h1>
            <p className="dash-sub">VFR flight planning &amp; moving map</p>
          </div>
        </header>

        <section className="dash-card panel">
          <h2 className="dash-card-title">New flight</h2>

          <div className="dash-route">
            <AirportSearch label="From" value={from} onChange={onFrom} />
            <button className="dash-swap" onClick={onSwap} title="Swap" aria-label="Swap from/to">
              ⇄
            </button>
            <AirportSearch label="To" value={to} onChange={onTo} />
          </div>

          <div className="dash-minalt">
            <span className="dash-minalt-label">Minimum cruise altitude</span>
            <button className="route-step" onClick={() => onMinAlt(-500)} aria-label="Lower">−</button>
            <span className="dash-minalt-val">{minAltFt.toLocaleString()} ft</span>
            <button className="route-step" onClick={() => onMinAlt(500)} aria-label="Raise">+</button>
          </div>

          {plan && (
            <div className="dash-summary">
              <div className="dash-stat">
                <span className="v">{plan.distanceNm.toFixed(0)}</span>
                <span className="k">NM</span>
              </div>
              <div className="dash-stat">
                <span className="v">{plan.recommendedAltFt.toLocaleString()}</span>
                <span className="k">ft cruise</span>
              </div>
              <div className="dash-stat">
                <span className="v">{plan.crossings.length}</span>
                <span className="k">airspace crossed</span>
              </div>
            </div>
          )}

          {prep ? (
            <div className="dash-prep">
              <div className="dash-prep-label">
                Downloading {prep.phase.toLowerCase()}… {pct}%
              </div>
              <div className="dash-prep-bar">
                <span style={{ width: `${pct}%` }} />
              </div>
            </div>
          ) : (
            <div className="dash-actions">
              <button
                className="dash-primary"
                disabled={!ready}
                onClick={() => start(true)}
              >
                Download charts &amp; start flight
              </button>
              <button className="dash-secondary" disabled={!ready} onClick={() => start(false)}>
                Start without download
              </button>
            </div>
          )}
        </section>

        <Account />

        {recents.length > 0 && (
          <section className="dash-recents">
            <h3 className="dash-recents-title">Recent</h3>
            {recents.map((r, i) => (
              <button
                key={i}
                className="dash-recent"
                onClick={() => {
                  onFrom(r.from);
                  onTo(r.to);
                }}
              >
                <span className="dash-recent-route">
                  {r.from.icao} <span className="dash-recent-arrow">→</span> {r.to.icao}
                </span>
                <span className="dash-recent-names">
                  {r.from.name} – {r.to.name}
                </span>
              </button>
            ))}
          </section>
        )}

        <button className="dash-openmap" onClick={onOpenMap}>
          Open the map without a plan →
        </button>

        <p className="dash-foot">
          Advisory aid, not certified for navigation. Data: openAIP · OurAirports ·
          NWS/AWC · Open-Meteo.
        </p>
      </div>
    </div>
  );
}
