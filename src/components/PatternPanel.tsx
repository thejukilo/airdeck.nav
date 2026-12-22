import type { PatternInfo, Hand } from "../flight/pattern";
import { useDraggable } from "../hooks/useDraggable";

/**
 * Compact control for the synthetic destination traffic circuit: pick which
 * runway end to land on, left- or right-hand, and read the pattern altitude.
 */
export function PatternPanel({
  destIcao,
  info,
  optionCount,
  onCycle,
  onHand,
}: {
  destIcao: string;
  info: PatternInfo | null;
  optionCount: number;
  onCycle: (dir: number) => void;
  onHand: (h: Hand) => void;
}) {
  const { ref, style, handleProps } = useDraggable();
  if (!info) return null;
  return (
    <div className="pattern-panel panel" ref={ref} style={style}>
      <div className="pattern-grip" {...handleProps}>
        <span className="pattern-title">Circuit · {destIcao}</span>
      </div>
      <div className="pattern-rwy">
        {optionCount > 1 && (
          <button className="pattern-arrow" onClick={() => onCycle(-1)} aria-label="Previous runway">‹</button>
        )}
        <span className="pattern-rwy-id">RWY {info.landIdent}</span>
        {optionCount > 1 && (
          <button className="pattern-arrow" onClick={() => onCycle(1)} aria-label="Next runway">›</button>
        )}
      </div>
      <div className="pattern-hand">
        <button
          className={`pattern-hand-btn ${info.hand === "L" ? "on" : ""}`}
          onClick={() => onHand("L")}
        >
          Left
        </button>
        <button
          className={`pattern-hand-btn ${info.hand === "R" ? "on" : ""}`}
          onClick={() => onHand("R")}
        >
          Right
        </button>
      </div>
      <div className="pattern-tpa">
        {info.tpaMslFt != null ? (
          <>
            <span className="pattern-tpa-val">{info.tpaMslFt.toLocaleString()} ft</span>
            <span className="pattern-tpa-sub">pattern alt ({info.tpaAglFt} ft AGL)</span>
          </>
        ) : (
          <span className="pattern-tpa-sub">{info.tpaAglFt} ft AGL</span>
        )}
      </div>
      <div className="pattern-note">Standard circuit — check the VAC for the published pattern.</div>
    </div>
  );
}
