import { parseBbox } from "./_region";
import { countriesFor } from "./_countries";

export const config = { runtime: "edge" };

/**
 * VFR reporting points from openAIP's nightly per-country GeoJSON exports
 * (keyless; the core API answers 403 to Vercel). Returns GeoJSON points with
 * name and whether the point is compulsory.
 *
 *   GET /api/reporting-points?bbox=minLng,minLat,maxLng,maxLat
 *
 * A country without an export (404) has no published points and is listed in
 * `missing`. Any other failure is a non-2xx response, so it's never cached.
 */
const EXPORTS = "https://s3.openaip.net/openaip-system-exports";

type PointFeature = {
  geometry?: { type: string; coordinates: number[] };
  properties?: Record<string, unknown>;
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control":
        status === 200 ? "public, s-maxage=21600, stale-while-revalidate=43200" : "no-store",
    },
  });
}

/** All points of a country, or null when openAIP has no file for it. */
async function loadCountry(cc: string): Promise<PointFeature[] | null> {
  const r = await fetch(`${EXPORTS}/${cc}_rpp.geojson`, {
    headers: {
      accept: "application/json",
      "user-agent": "AirdeckNav/0.1 (+https://nav.airdeck.ch)",
    },
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`openAIP export ${cc}: ${r.status}`);
  const fc = (await r.json()) as { features?: PointFeature[] };
  if (!Array.isArray(fc.features)) throw new Error(`openAIP export ${cc}: unexpected format`);
  return fc.features;
}

export default async function handler(req: Request): Promise<Response> {
  const [minLng, minLat, maxLng, maxLat] = parseBbox(new URL(req.url));
  const countries = countriesFor([minLng, minLat, maxLng, maxLat]);
  if (!countries) return json({ error: "Area not covered" }, 422);

  try {
    const files = await Promise.all(countries.map(loadCountry));
    const features = files
      .flatMap((f) => f ?? [])
      .filter((f) => {
        if (f.geometry?.type !== "Point") return false;
        const [lng, lat] = f.geometry.coordinates;
        return lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat;
      })
      .map((f) => ({
        type: "Feature" as const,
        geometry: f.geometry,
        properties: {
          name: f.properties?.name ?? "",
          compulsory: Boolean(f.properties?.compulsory),
        },
      }));
    return json({
      type: "FeatureCollection",
      source: "openAIP (CC BY-NC 4.0)",
      countries,
      missing: countries.filter((_, i) => files[i] === null),
      features,
    });
  } catch (err) {
    return json({ error: String(err) }, 502);
  }
}
