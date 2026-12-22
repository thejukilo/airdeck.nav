import { parseBbox } from "./_region";
import { countriesFor } from "./_countries";

export const config = { runtime: "edge" };

/**
 * Airspace from openAIP's nightly per-country GeoJSON exports (CC BY-NC 4.0 —
 * may ship inside a paid app as long as the data isn't sold standalone;
 * attribution required). No API key needed. The core API is not used: its
 * Cloudflare protection answers 403 to Vercel.
 *
 *   GET /api/airspaces?bbox=minLng,minLat,maxLng,maxLat
 *
 * All or nothing: if any needed country can't be loaded this is a non-2xx
 * response, so the client says "airspace data unavailable" instead of "clear".
 */
const EXPORTS = "https://s3.openaip.net/openaip-system-exports";

// openAIP V2 numeric enums (best-effort; values render even if a code is new).
const TYPE_NAME: Record<number, string> = {
  0: "Other", 1: "Restricted", 2: "Danger", 3: "Prohibited", 4: "CTR",
  5: "TMZ", 6: "RMZ", 7: "TMA", 8: "TRA", 9: "TSA", 10: "FIR", 11: "UIR",
  12: "ADIZ", 13: "ATZ", 14: "MATZ", 21: "Gliding", 23: "TIZ", 24: "TIA",
  26: "CTA", 28: "Sporting",
};
const CLASS: Record<number, string> = {
  0: "A", 1: "B", 2: "C", 3: "D", 4: "E", 5: "F", 6: "G", 8: "UNCL",
};
const UNIT_FL = 6; // openAIP altitude unit: 6 = flight level
const UNIT_METER = 0;
const DATUM: Record<number, string> = { 0: "AGL", 1: "MSL", 2: "STD" };

type Limit = { value?: number; unit?: number | string; referenceDatum?: number | string };

const typeName = (t: unknown): string =>
  typeof t === "string" ? t : TYPE_NAME[t as number] ?? "Airspace";

/**
 * Category drives styling AND what counts as a "restriction" for the awareness
 * engine. FIR/UIR and anything unrecognised are deliberately NOT restrictions —
 * they're information regions you're always inside, not airspace to avoid.
 */
function category(t: unknown): string {
  const n = (typeof t === "string" ? t : TYPE_NAME[t as number] ?? "").toUpperCase();
  if (["RESTRICTED", "DANGER", "PROHIBITED", "TRA", "TSA"].includes(n)) return "restricted";
  if (["CTR", "ATZ", "MATZ"].includes(n)) return "ctr";
  if (["TMA", "CTA", "TIA"].includes(n)) return "tma";
  if (["RMZ", "TMZ"].includes(n)) return "rmz";
  if (["FIR", "UIR"].includes(n)) return "fir";
  return "other";
}

const icaoClass = (c: unknown): string =>
  typeof c === "string" ? c : CLASS[c as number] ?? "";

function fmtLimit(l: Limit | string | undefined): string {
  if (!l) return "";
  if (typeof l === "string") return l;
  const v = l.unit === UNIT_METER ? Math.round((l.value ?? 0) * 3.28084) : l.value ?? 0;
  const isFL =
    l.unit === UNIT_FL || (typeof l.unit === "string" && l.unit.toUpperCase() === "FL");
  const datum =
    typeof l.referenceDatum === "string"
      ? l.referenceDatum.toUpperCase()
      : DATUM[l.referenceDatum as number] ?? "MSL";
  if (isFL) return `FL${v}`;
  if (v === 0 && datum === "AGL") return "GND";
  return `${v} ${datum}`;
}

function json(body: unknown, sMaxAge = 0, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": sMaxAge
        ? `public, s-maxage=${sMaxAge}, stale-while-revalidate=${sMaxAge * 2}`
        : "no-store",
    },
  });
}

type Bbox = [number, number, number, number];
type ExportFeature = {
  geometry?: { type: string; coordinates: unknown };
  properties?: Record<string, unknown>;
};

/** Does the geometry's bounding box touch the requested one? */
function touches(coords: unknown, b: Bbox): boolean {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const walk = (c: unknown[]) => {
    if (typeof c[0] === "number") {
      const [x, y] = c as number[];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    } else for (const n of c) walk(n as unknown[]);
  };
  walk(coords as unknown[]);
  return x0 <= b[2] && x1 >= b[0] && y0 <= b[3] && y1 >= b[1];
}

async function loadCountry(cc: string, bbox: Bbox) {
  const r = await fetch(`${EXPORTS}/${cc}_asp.geojson`, {
    headers: {
      accept: "application/json",
      "user-agent": "AirdeckNav/0.1 (+https://nav.airdeck.ch)",
    },
  });
  if (!r.ok) throw new Error(`openAIP export ${cc}: ${r.status}`);
  const fc = (await r.json()) as { features?: ExportFeature[] };
  if (!Array.isArray(fc.features) || !fc.features.length)
    throw new Error(`openAIP export ${cc}: no features`);
  return fc.features
    .filter((f) => f.geometry && touches(f.geometry.coordinates, bbox))
    .map((f) => {
      const a = f.properties ?? {};
      // An unreadable type or limit would silently drop a warning.
      if (typeof a.type !== "number" || !a.lowerLimit || !a.upperLimit)
        throw new Error(`openAIP export ${cc}: unexpected format`);
      return {
        type: "Feature" as const,
        geometry: f.geometry,
        properties: {
          name: a.name,
          category: category(a.type),
          typeName: typeName(a.type),
          class: icaoClass(a.icaoClass),
          lower: fmtLimit(a.lowerLimit as Limit),
          upper: fmtLimit(a.upperLimit as Limit),
        },
      };
    });
}

export default async function handler(req: Request): Promise<Response> {
  const bbox = parseBbox(new URL(req.url));
  const countries = countriesFor(bbox);
  if (!countries) return json({ error: "Area not covered" }, 0, 422);

  try {
    // Three at a time: quick enough, without holding every file in memory.
    const features: Awaited<ReturnType<typeof loadCountry>> = [];
    for (let i = 0; i < countries.length; i += 3) {
      const part = await Promise.all(countries.slice(i, i + 3).map((c) => loadCountry(c, bbox)));
      for (const p of part) features.push(...p);
    }
    return json(
      { type: "FeatureCollection", source: "openAIP (CC BY-NC 4.0)", countries, features },
      21600,
    );
  } catch (err) {
    return json({ error: String(err) }, 0, 502);
  }
}
