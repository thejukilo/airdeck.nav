export const config = { runtime: "edge" };

/**
 * Active SIGMETs (international) from aviationweather.gov (US NWS/AWC, public
 * domain) as GeoJSON polygons. Covers Europe. Severe-weather hazards:
 * convective, turbulence, icing, mountain wave, volcanic ash, tropical cyclone.
 *
 *   GET /api/sigmet
 */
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

interface AwcSigmet {
  hazard?: string;
  base?: number | null;
  top?: number | null;
  validTimeFrom?: string | number;
  validTimeTo?: string | number;
  firName?: string;
  firId?: string;
  rawSigmet?: string;
  coords?: { lat: number; lon: number }[];
}

export default async function handler(): Promise<Response> {
  try {
    const r = await fetch("https://aviationweather.gov/api/data/isigmet?format=json", {
      headers: { accept: "application/json" },
    });
    if (!r.ok) throw new Error(`AWC ${r.status}`);
    const data = (await r.json()) as AwcSigmet[];
    const features = (Array.isArray(data) ? data : [])
      .map((s) => {
        const coords = s.coords ?? [];
        if (coords.length < 3) return null;
        const ring = coords.map((c) => [c.lon, c.lat]);
        const [fx, fy] = ring[0];
        const [lx, ly] = ring[ring.length - 1];
        if (fx !== lx || fy !== ly) ring.push([fx, fy]); // close
        return {
          type: "Feature" as const,
          geometry: { type: "Polygon" as const, coordinates: [ring] },
          properties: {
            hazard: s.hazard ?? "SIGMET",
            base: s.base ?? null,
            top: s.top ?? null,
            validFrom: String(s.validTimeFrom ?? ""),
            validTo: String(s.validTimeTo ?? ""),
            fir: s.firName ?? s.firId ?? "",
            raw: s.rawSigmet ?? "",
          },
        };
      })
      .filter(Boolean);
    return json({ type: "FeatureCollection", features }, 300);
  } catch (err) {
    return json({ type: "FeatureCollection", features: [], error: String(err) }, 0, 502);
  }
}
