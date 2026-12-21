import { LAYER_DEFS, type LayerId } from "../data/aero";
import { CHART_AVAILABLE, type BaseMap } from "../map/style";

interface Props {
  visible: Record<LayerId, boolean>;
  onToggle: (id: LayerId) => void;
  base: BaseMap;
  onBase: (b: BaseMap) => void;
}

const BASES: { id: BaseMap; label: string }[] = [
  ...(CHART_AVAILABLE ? [{ id: "vfr" as const, label: "VFR chart" }] : []),
  { id: "plain", label: "Simple" },
  { id: "topo", label: "Topo" },
  { id: "night", label: "Night" },
];

export function LayerControl({ visible, onToggle, base, onBase }: Props) {
  // On the VFR chart base, airspace/reporting are baked into the chart.
  const suppressed = base === "vfr" ? new Set(["chart", "restrictions", "reporting"]) : new Set();
  return (
    <div className="layers panel">
      <div className="layers-head">Map layers</div>
      <div className="layers-body">
        <div className="seg">
          {BASES.map((b) => (
            <button
              key={b.id}
              className={`seg-btn ${base === b.id ? "on" : ""}`}
              onClick={() => onBase(b.id)}
            >
              {b.label}
            </button>
          ))}
        </div>
        {LAYER_DEFS.map((l) => {
          const off = suppressed.has(l.id);
          return (
            <button
              key={l.id}
              className="layer-row"
              onClick={() => !off && onToggle(l.id)}
              disabled={off}
              style={off ? { opacity: 0.45 } : undefined}
              title={off ? "Shown by the VFR chart" : undefined}
            >
              <span className="layer-swatch" style={{ background: l.color }} />
              <span className="layer-name">
                {l.label}
                {off && <span className="layer-note"> · on chart</span>}
              </span>
              <span className={`layer-toggle ${visible[l.id] && !off ? "on" : ""}`} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
