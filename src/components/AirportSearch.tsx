import { useEffect, useRef, useState } from "react";
import { searchAirports, type AirportResult } from "../data/aero";
import type { Waypoint } from "../nav/route";

interface Props {
  label: string;
  value: Waypoint | null;
  onChange: (wp: Waypoint | null) => void;
}

export function AirportSearch({ label, value, onChange }: Props) {
  const [q, setQ] = useState(value ? `${value.icao} — ${value.name}` : "");
  const [results, setResults] = useState<AirportResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Reflect an externally-set value (e.g. picked from the map or a recent).
  useEffect(() => {
    if (value) setQ(`${value.icao} — ${value.name}`);
  }, [value]);

  const onInput = (v: string) => {
    setQ(v);
    onChange(null);
    setOpen(true);
    clearTimeout(timer.current);
    if (v.trim().length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    timer.current = setTimeout(async () => {
      const r = await searchAirports(v);
      setResults(r);
      setLoading(false);
    }, 250);
  };

  const pick = (r: AirportResult) => {
    onChange({ icao: r.icao, name: r.name, lng: r.lng, lat: r.lat, elevFt: r.elevFt });
    setQ(`${r.icao} — ${r.name}`);
    setResults([]);
    setOpen(false);
  };

  return (
    <div className="aps">
      <label className="aps-label">{label}</label>
      <input
        className="aps-input"
        value={q}
        onChange={(e) => onInput(e.target.value)}
        onFocus={() => q.trim().length >= 2 && results.length > 0 && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="ICAO or name"
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
      />
      {open && (loading || results.length > 0) && (
        <div className="aps-menu panel">
          {loading && !results.length && <div className="aps-empty">Searching…</div>}
          {results.map((r) => (
            <button key={`${r.icao}-${r.lat}`} className="aps-item" onMouseDown={() => pick(r)}>
              <span className="aps-icao">{r.icao}</span>
              <span className="aps-name">{r.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
