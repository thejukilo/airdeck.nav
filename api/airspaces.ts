import { parseBbox } from "./_region";

export const config = { runtime: "edge" };

/**
 * Live airspace from openAIP (CC BY-NC 4.0 — may ship inside a paid app as
 * long as the data isn't sold standalone; attribution required).
 *
 *   GET /api/airspaces?bbox=minLng,minLat,maxLng,maxLat
 *
 * Requires OPENAIP_API_KEY in the environment (free key from openaip.net).
 * Any failure (no key, upstream error, truncated result) is a non-2xx response,
 * so the client can say "airspace data unavailable" instead of "clear".
 */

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
const MAX_PAGES = 5;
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

export default async function handler(req: Request): Promise<Response> {
  const key = (globalThis as { process?: { env?: Record<string, string> } }).process
    ?.env?.OPENAIP_API_KEY;
  const [minLng, minLat, maxLng, maxLat] = parseBbox(new URL(req.url));

  if (!key) {
    return json({ error: "OPENAIP_API_KEY is not set" }, 0, 503);
  }

  const api =
    `https://api.core.openaip.net/api/airspaces` +
    `?bbox=${minLng},${minLat},${maxLng},${maxLat}&limit=1000`;
  try {
    const items: Record<string, unknown>[] = [];
    let totalPages = 1;
    for (let page = 1; page <= totalPages; page++) {
      if (page > MAX_PAGES) throw new Error("openAIP result too large, narrow the bbox");
      const r = await fetch(`${api}&page=${page}`, {
        headers: {
          "x-openaip-api-key": key,
          accept: "application/json",
          "user-agent": "AirdeckNav/0.1 (+https://nav.airdeck.ch)",
        },
      });
      if (!r.ok) {
        // Pass on openAIP's reason (never the key) so a bad key is diagnosable.
        const reason = (await r.text()).split(key).join("***").slice(0, 300);
        throw new Error(`openAIP ${r.status}: ${reason}`);
      }
      const data = await r.json();
      if (!Array.isArray(data.items)) throw new Error("openAIP: unexpected response");
      items.push(...data.items);
      totalPages = data.totalPages ?? 1;
    }
    const features = items
      .filter((a) => a.geometry)
      .map((a) => ({
        type: "Feature" as const,
        geometry: a.geometry,
        properties: {
          name: a.name,
          category: category(a.type),
          typeName: typeName(a.type),
          class: icaoClass(a.icaoClass),
          lower: fmtLimit(a.lowerLimit as Limit),
          upper: fmtLimit(a.upperLimit as Limit),
        },
      }));
    return json(
      { type: "FeatureCollection", source: "openAIP (CC BY-NC 4.0)", features },
      86400,
    );
  } catch (err) {
    return json({ error: String(err) }, 0, 502);
  }
}
