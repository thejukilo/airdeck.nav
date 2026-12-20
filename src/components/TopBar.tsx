import { LayersIcon } from "./icons";

interface Props {
  flightLabel: string | null;
  aheadCount: number;
  layersOpen: boolean;
  awareOpen: boolean;
  onBack: () => void;
  onToggleLayers: () => void;
  onToggleAware: () => void;
}

/** Slim map top bar — replaces the always-open panels. Tools open on demand. */
export function TopBar({
  flightLabel,
  aheadCount,
  layersOpen,
  awareOpen,
  onBack,
  onToggleLayers,
  onToggleAware,
}: Props) {
  return (
    <div className="topbar panel">
      <button className="topbar-btn" onClick={onBack} title="Flights" aria-label="Back to flights">
        ←
      </button>
      <div className="topbar-flight">
        {flightLabel ?? <span className="topbar-free">Free flight</span>}
      </div>
      <button
        className={`topbar-btn ${awareOpen ? "on" : ""}`}
        onClick={onToggleAware}
        title="Airspace"
        aria-label="Airspace awareness"
      >
        <span className="topbar-ico">A</span>
        {aheadCount > 0 && <span className="topbar-badge">{aheadCount}</span>}
      </button>
      <button
        className={`topbar-btn ${layersOpen ? "on" : ""}`}
        onClick={onToggleLayers}
        title="Layers"
        aria-label="Map layers"
      >
        <LayersIcon style={{ width: 20, height: 20 }} />
      </button>
    </div>
  );
}
