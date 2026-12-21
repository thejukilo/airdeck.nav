# VFR charts (self-hosted open flightmaps)

The moving-map "VFR chart" base is a **self-hosted open flightmaps** chart,
served as a single **PMTiles** file over HTTP range requests (no tile server).
It's a real VFR chart (terrain + airspace tints/labels + airfields + navaids +
reporting points) in the SkyDemon/ICAO-VFR style.

> **Advisory only.** open flightmaps is *not* an official chart and must not be
> used as a primary navigation source — same posture as SkyDemon / EasyVFR /
> Navigraph. The app keeps the advisory disclaimer.

## One-time setup

### 1. Download the region(s) you fly (free)
From <https://www.openflightmaps.org/> → **Downloads** → pick a region and grab
the **mbtiles** (choose the *double resolution* file for retina screens):

| Region | Code |
| --- | --- |
| Switzerland | `ls` |
| Germany | `ed` |
| Austria | `lo` |
| Belgium/Lux | `eb` |
| France | `lf` |
| Netherlands | `eh` |

### 2. Convert mbtiles → PMTiles (one command)
Install the `pmtiles` CLI (`brew install pmtiles`, or a release from
<https://github.com/protomaps/go-pmtiles/releases>), then:

```bash
pmtiles convert ofm_eur_ls_latest.mbtiles ls.pmtiles
```

(Combine several regions first with a tool like `tile-join` if you want one file.)

### 3. Host it with range requests + CORS
PMTiles needs HTTP **range requests** and **CORS**. Good options:

- **Cloudflare R2** (free tier): create a bucket, upload `ls.pmtiles`, enable
  public access, add a CORS rule allowing `GET` + `Range` from your domain.
- **Vercel Blob**: `vercel blob put ls.pmtiles` → use the returned URL.
- **Quick local test**: drop the file in `public/charts/ls.pmtiles` and set the
  URL below to `/charts/ls.pmtiles` (fine for small regions; don't commit large
  binaries to git).

### 4. Point the app at it
Set the build-time env var (Vercel → Settings → Environment Variables, then
redeploy):

```
VITE_CHART_PMTILES_URL=https://<your-host>/ls.pmtiles
```

When set, a **"VFR chart"** base appears in the layer switcher (and becomes the
default). On that base the app hides its own airspace/reporting overlay, since
the chart already draws them.

## Refreshing (AIRAC)
open flightmaps publishes on the AIRAC cycle. Re-download, re-convert, re-upload
(same filename or bump the env URL) to update.

## Roadmap: paid chart subscription
Airport charts (VAC / approach plates / airport diagrams) are the planned
**subscription** tier — gated by an entitlement and downloadable for offline.
Those are copyrighted national-AIP material and need redistribution licenses
(skyguide, DFS, Rogers Data, Jeppesen) country by country; the base map above is
free. See the conversation notes / DATA_SOURCES.md.
