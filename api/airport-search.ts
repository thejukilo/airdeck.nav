export const config = { runtime: "edge" };

/**
 * Airport search for flight planning. Matches OurAirports (CC0) by ICAO/local
 * code prefix or name substring. Returns a small ranked list.
 *
 *   GET /api/airport-search?q=lszh
 */
const BASE = "https://davidmegginson.github.io/ourairports-data";

type Row = Record<string, string>;

function parseCsv(text: string): Row[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQ = false;
      } else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\r") { /* skip */ }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  if (!rows.length) return [];
  const header = rows[0];
  return rows.slice(1).map((r) => {
    const o: Row = {};
    header.forEach((h, i) => (o[h] = r[i] ?? ""));
    return o;
  });
}

export default async function handler(req: Request): Promise<Response> {
  const q = (new URL(req.url).searchParams.get("q") || "").trim().toLowerCase();
  if (q.length < 2) {
    return Response.json({ results: [] });
  }
  try {
    const text = await fetch(`${BASE}/airports.csv`).then((r) => r.text());
    const qUpper = q.toUpperCase();
    const scored: { row: Row; score: number }[] = [];
    for (const a of parseCsv(text)) {
      if (a.type === "closed") continue;
      const icao = (a.icao_code || a.gps_code || a.ident || "").toUpperCase();
      const local = (a.local_code || "").toUpperCase();
      const name = (a.name || "").toLowerCase();
      let score = 0;
      if (icao === qUpper || local === qUpper) score = 100;
      else if (icao.startsWith(qUpper)) score = 80;
      else if (name.startsWith(q)) score = 60;
      else if (name.includes(q)) score = 40;
      else continue;
      // Prefer real airports over heliports / small strips.
      if (a.type === "large_airport") score += 6;
      else if (a.type === "medium_airport") score += 4;
      else if (a.type === "small_airport") score += 2;
      scored.push({ row: a, score });
    }
    scored.sort((x, y) => y.score - x.score);
    const results = scored.slice(0, 12).map(({ row: a }) => ({
      icao: a.icao_code || a.gps_code || a.ident,
      name: a.name,
      lng: Number(a.longitude_deg),
      lat: Number(a.latitude_deg),
      elevFt: a.elevation_ft ? Number(a.elevation_ft) : null,
      country: a.iso_country,
      kind: a.type,
    }));
    return new Response(JSON.stringify({ results }), {
      headers: {
        "content-type": "application/json",
        "cache-control": "public, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ results: [], error: String(err) }), {
      status: 502,
      headers: { "content-type": "application/json" },
    });
  }
}
