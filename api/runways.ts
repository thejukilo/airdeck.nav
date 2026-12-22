export const config = { runtime: "edge" };

/**
 * Runway geometry for one airport from OurAirports (CC0): exact threshold
 * coordinates + true headings + elevation, used to synthesise a VFR traffic
 * circuit for the destination. No chart image or licence involved.
 *
 *   GET /api/runways?icao=LSZN
 */
const SRC = "https://davidmegginson.github.io/ourairports-data/runways.csv";

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

const num = (s: string): number | null => {
  const v = parseFloat(s);
  return Number.isFinite(v) ? v : null;
};

export default async function handler(req: Request): Promise<Response> {
  const icao = (new URL(req.url).searchParams.get("icao") || "").trim().toUpperCase();
  if (!icao) return Response.json({ icao: "", runways: [] });
  try {
    const r = await fetch(SRC, { headers: { accept: "text/csv" } });
    if (!r.ok) throw new Error(`OurAirports ${r.status}`);
    const text = await r.text();
    const lines = text.split("\n");
    const header = parseCsvLine(lines[0]);
    const col = (n: string) => header.indexOf(n);
    const ci = {
      ident: col("airport_ident"),
      len: col("length_ft"),
      wid: col("width_ft"),
      surf: col("surface"),
      lit: col("lighted"),
      closed: col("closed"),
      leI: col("le_ident"), leLat: col("le_latitude_deg"), leLon: col("le_longitude_deg"),
      leElev: col("le_elevation_ft"), leHdg: col("le_heading_degT"),
      heI: col("he_ident"), heLat: col("he_latitude_deg"), heLon: col("he_longitude_deg"),
      heElev: col("he_elevation_ft"), heHdg: col("he_heading_degT"),
    };
    const runways = [];
    for (let i = 1; i < lines.length; i++) {
      if (!lines[i]) continue;
      // cheap prefilter before the full parse
      if (!lines[i].includes(icao)) continue;
      const f = parseCsvLine(lines[i]);
      if ((f[ci.ident] || "").toUpperCase() !== icao) continue;
      const le = { ident: f[ci.leI], lat: num(f[ci.leLat]), lon: num(f[ci.leLon]), elevFt: num(f[ci.leElev]), headingT: num(f[ci.leHdg]) };
      const he = { ident: f[ci.heI], lat: num(f[ci.heLat]), lon: num(f[ci.heLon]), elevFt: num(f[ci.heElev]), headingT: num(f[ci.heHdg]) };
      if (le.lat == null || le.lon == null || he.lat == null || he.lon == null) continue;
      runways.push({
        lengthFt: num(f[ci.len]),
        widthFt: num(f[ci.wid]),
        surface: f[ci.surf] || "",
        lighted: f[ci.lit] === "1",
        closed: f[ci.closed] === "1",
        le,
        he,
      });
    }
    return new Response(JSON.stringify({ icao, runways }), {
      headers: {
        "content-type": "application/json",
        // runway geometry changes very rarely — cache hard.
        "cache-control": "public, s-maxage=604800, stale-while-revalidate=86400",
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ icao, runways: [], error: String(err) }), {
      status: 502,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  }
}
