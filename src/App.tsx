import { useEffect, useMemo, useRef, useState } from "react";
import type { Feature, FeatureCollection, LineString, Polygon, MultiPolygon } from "geojson";
import { MapView, type MapHandle, type SelectedFeature } from "./map/MapView";
import { Hud } from "./components/Hud";
import { Toolbar } from "./components/Toolbar";
import { LayerControl } from "./components/LayerControl";
import { InfoPanel } from "./components/InfoPanel";
import { Advisory } from "./components/Advisory";
import { AwarenessPanel } from "./components/AwarenessPanel";
import { SimControl } from "./components/SimControl";
import { TopBar } from "./components/TopBar";
import { Dashboard, type RecentFlight } from "./components/Dashboard";
import { useOwnship, type PositionMode } from "./nav/useOwnship";
import { computeAwareness, type AirspaceStatus, type Awareness } from "./nav/airspace";
import { planRoute, type RoutePlan, type Waypoint } from "./nav/route";
import { loadAircraft, saveAircraft, type Aircraft } from "./flight/aircraft";
import {
  fetchRunways,
  landingOptions,
  buildPattern,
  type Runway,
  type Hand,
} from "./flight/pattern";
import { PatternPanel } from "./components/PatternPanel";
import {
  fetchMetars,
  fetchWindField,
  fetchSigmets,
  type Metar,
  type WindPoint,
  type Sigmets,
} from "./data/weather";
import { fetchAirspaces, fetchReportingPoints } from "./data/aero";
import { DEFAULT_BBOX } from "./data/region";
import { CHART_AVAILABLE, type BaseMap } from "./map/style";
import type { AeroData, AirspaceProps, LayerId, ReportingPoints } from "./data/aero";

const METAR_REFRESH_MS = 5 * 60 * 1000;
const AWARENESS_MS = 1000;
const AIRSPACE_PAD_DEG = 1.5;
// Loaded data must reach this far beyond the aircraft (covers the 25 NM look-ahead).
const AIRSPACE_MARGIN_DEG = 0.7;
const AIRSPACE_RETRY_MS = 15000;
const AIRSPACE_MOVE_DEG = 0.5;
const AIRSPACE_CHECK_MS = 3000;
const RECENTS_KEY = "airdeck.recents.v1";

const EMPTY_AIRSPACES: AeroData["airspaces"] = { type: "FeatureCollection", features: [] };
const EMPTY_LINE: FeatureCollection<LineString> = { type: "FeatureCollection", features: [] };

type AirspaceFeature = Feature<Polygon | MultiPolygon, AirspaceProps>;
type Screen = "dashboard" | "map";

function loadRecents(): RecentFlight[] {
  try {
    return JSON.parse(localStorage.getItem(RECENTS_KEY) || "[]");
  } catch {
    return [];
  }
}

export default function App() {
  const [screen, setScreen] = useState<Screen>("dashboard");
  const [basemap, setBasemap] = useState<BaseMap>(CHART_AVAILABLE ? "vfr" : "topo");
  const [follow, setFollow] = useState(true);
  const [posMode, setPosMode] = useState<PositionMode>("sim");
  const [selected, setSelected] = useState<SelectedFeature | null>(null);
  const [metars, setMetars] = useState<Metar[]>([]);
  const [windField, setWindField] = useState<WindPoint[]>([]);
  const [sigmets, setSigmets] = useState<Sigmets>({ type: "FeatureCollection", features: [] });
  const [runways, setRunways] = useState<Runway[]>([]);
  const [patternIdx, setPatternIdx] = useState(0);
  const [patternHand, setPatternHand] = useState<Hand>("L");
  const [awareness, setAwareness] = useState<Awareness | null>(null);
  const [airspaceStatus, setAirspaceStatus] = useState<AirspaceStatus>("loading");
  const [airspaces, setAirspaces] = useState<AeroData["airspaces"]>(EMPTY_AIRSPACES);
  const [reportingPoints, setReportingPoints] = useState<ReportingPoints>({
    type: "FeatureCollection",
    features: [],
  });
  const [routeFrom, setRouteFrom] = useState<Waypoint | null>(null);
  const [routeTo, setRouteTo] = useState<Waypoint | null>(null);
  const [routePlan, setRoutePlan] = useState<RoutePlan | null>(null);
  const [routeUnchecked, setRouteUnchecked] = useState(false);
  const [routeLine, setRouteLine] = useState<FeatureCollection<LineString>>(EMPTY_LINE);
  const [routeMinAlt, setRouteMinAlt] = useState(2500);
  const [routeMaxAlt, setRouteMaxAlt] = useState(9500);
  const [aircraft, setAircraft] = useState<Aircraft>(loadAircraft);
  const [recents, setRecents] = useState<RecentFlight[]>(loadRecents);

  // Map tools open on demand (keeps the map uncluttered by default).
  const [layersOpen, setLayersOpen] = useState(false);
  // Awareness is shown by default — the panel self-hides when nothing is nearby,
  // so it only appears when there's airspace to warn about.
  const [awareOpen, setAwareOpen] = useState(true);

  const [layersVisible, setLayersVisible] = useState<Record<LayerId, boolean>>({
    chart: true,
    hazard: true,
    restrictions: true,
    reporting: true,
    wind: true,
    weather: true,
    airports: true,
  });

  // Controllable simulator state.
  const [simHeading, setSimHeading] = useState(90);
  const [simAlt, setSimAlt] = useState(2000);
  const [simGs, setSimGs] = useState(110);
  const [simRunning, setSimRunning] = useState(true);
  const [simStart, setSimStart] = useState({ lng: 8.54, lat: 47.37 });

  const mapRef = useRef<MapHandle>(null);
  const ship = useOwnship(
    posMode,
    { headingDeg: simHeading, altFt: simAlt, gsKt: simGs, running: simRunning },
    simStart,
  );
  const wrapHeading = (d: number) => setSimHeading((h) => (((h + d) % 360) + 360) % 360);

  const shipRef = useRef(ship);
  shipRef.current = ship;
  const airspacesRef = useRef<AirspaceFeature[]>([]);
  const fetchCenterRef = useRef<{ lng: number; lat: number } | null>(null);
  const loadedCenterRef = useRef<{ lng: number; lat: number } | null>(null);
  const airspaceFailedRef = useRef(false);
  const simStartRef = useRef(simStart);
  simStartRef.current = simStart;

  // Keep airspace + reporting points loaded in a window around the aircraft.
  useEffect(() => {
    let active = true;
    let busy = false;
    let retryAt = 0;
    const maybeFetch = () => {
      if (busy || Date.now() < retryAt) return;
      const s = shipRef.current;
      const c = s ? s.pos : simStartRef.current;
      const last = fetchCenterRef.current;
      const moved =
        !last ||
        Math.abs(c.lng - last.lng) > AIRSPACE_MOVE_DEG ||
        Math.abs(c.lat - last.lat) > AIRSPACE_MOVE_DEG;
      if (!moved) return;
      const center = { lng: c.lng, lat: c.lat };
      busy = true;
      const bbox: [number, number, number, number] = [
        c.lng - AIRSPACE_PAD_DEG,
        c.lat - AIRSPACE_PAD_DEG,
        c.lng + AIRSPACE_PAD_DEG,
        c.lat + AIRSPACE_PAD_DEG,
      ];
      fetchAirspaces(bbox).then((fc) => {
        if (!active) return;
        busy = false;
        airspaceFailedRef.current = !fc;
        if (!fc) {
          retryAt = Date.now() + AIRSPACE_RETRY_MS;
          return;
        }
        fetchCenterRef.current = center;
        loadedCenterRef.current = center;
        setAirspaces(fc);
        airspacesRef.current = fc.features as AirspaceFeature[];
      });
      fetchReportingPoints(bbox).then((fc) => active && setReportingPoints(fc));
    };
    maybeFetch();
    const id = setInterval(maybeFetch, AIRSPACE_CHECK_MS);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = basemap === "night" ? "night" : "day";
  }, [basemap]);

  useEffect(() => {
    let active = true;
    const tick = () => {
      fetchMetars(DEFAULT_BBOX).then((m) => active && setMetars(m));
      fetchWindField(DEFAULT_BBOX).then((w) => active && setWindField(w));
      fetchSigmets().then((s) => active && setSigmets(s));
    };
    tick();
    const id = setInterval(tick, METAR_REFRESH_MS);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    const compute = () => {
      const s = shipRef.current;
      const c = loadedCenterRef.current;
      const reach = AIRSPACE_PAD_DEG - AIRSPACE_MARGIN_DEG;
      const covered =
        s && c && Math.abs(s.pos.lng - c.lng) <= reach && Math.abs(s.pos.lat - c.lat) <= reach;
      if (s && covered) {
        setAwareness(computeAwareness(s, airspacesRef.current));
        setAirspaceStatus("ok");
      } else {
        setAwareness(null);
        setAirspaceStatus(
          !s ? "no-position" : airspaceFailedRef.current ? "unavailable" : "loading",
        );
      }
    };
    const id = setInterval(compute, AWARENESS_MS);
    return () => clearInterval(id);
  }, []);

  // Plan the route whenever both endpoints (or min alt) change.
  useEffect(() => {
    if (!routeFrom || !routeTo) {
      setRoutePlan(null);
      setRouteLine(EMPTY_LINE);
      return;
    }
    let active = true;
    const pad = 0.5;
    const bbox: [number, number, number, number] = [
      Math.min(routeFrom.lng, routeTo.lng) - pad,
      Math.min(routeFrom.lat, routeTo.lat) - pad,
      Math.max(routeFrom.lng, routeTo.lng) + pad,
      Math.max(routeFrom.lat, routeTo.lat) + pad,
    ];
    fetchAirspaces(bbox).then((fc) => {
      if (!active) return;
      const plan = planRoute(
        routeFrom,
        routeTo,
        (fc?.features ?? []) as AirspaceFeature[],
        routeMinAlt,
        routeMaxAlt,
        sigmets.features,
      );
      setRoutePlan(plan);
      setRouteUnchecked(!fc);
      setRouteLine(plan.line);
    });
    return () => {
      active = false;
    };
  }, [routeFrom, routeTo, routeMinAlt, routeMaxAlt, sigmets]);

  // Destination traffic circuit: fetch runway geometry when the arrival changes.
  useEffect(() => {
    const icao = routeTo?.icao;
    if (!icao) {
      setRunways([]);
      return;
    }
    let active = true;
    fetchRunways(icao).then((rw) => {
      if (!active) return;
      setRunways(rw);
      setPatternIdx(0);
      setPatternHand("L");
    });
    return () => {
      active = false;
    };
  }, [routeTo]);

  const patternOptions = useMemo(() => landingOptions(runways), [runways]);
  const pattern = useMemo(
    () => buildPattern(patternOptions[patternIdx] ?? null, patternHand),
    [patternOptions, patternIdx, patternHand],
  );

  const updateAircraft = (patch: Partial<Aircraft>) =>
    setAircraft((a) => {
      const next = { ...a, ...patch };
      saveAircraft(next);
      return next;
    });

  const toggleLayer = (id: LayerId) => setLayersVisible((v) => ({ ...v, [id]: !v[id] }));

  const setRouteEnd = (role: "from" | "to", wp: Waypoint) => {
    if (role === "from") setRouteFrom(wp);
    else setRouteTo(wp);
    setSelected(null);
  };

  const rememberFlight = (from: Waypoint, to: Waypoint) => {
    setRecents((prev) => {
      const next = [
        { from, to },
        ...prev.filter((r) => !(r.from.icao === from.icao && r.to.icao === to.icao)),
      ].slice(0, 5);
      try {
        localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  // Start a planned flight: seed the ownship at the departure, show the route.
  const startFlight = () => {
    if (routeFrom && routeTo) {
      rememberFlight(routeFrom, routeTo);
      setSimStart({ lng: routeFrom.lng, lat: routeFrom.lat });
      if (routePlan) {
        setSimHeading(Math.round(routePlan.bearingDeg));
        setSimAlt(routePlan.recommendedAltFt);
      }
      setSimRunning(false); // paused at departure for review
      setFollow(false);
    }
    setScreen("map");
    if (routeFrom && routeTo) {
      requestAnimationFrame(() => mapRef.current?.fitRoute(routeFrom, routeTo));
    }
  };

  const openFreeFlight = () => {
    setFollow(true);
    setSimRunning(true);
    setScreen("map");
  };

  const flightLabel = routeFrom && routeTo ? `${routeFrom.icao} → ${routeTo.icao}` : null;
  // Strong "you're inside" highlight only for actual busts (vertically inside),
  // not every TMA footprint you're flying under.
  const activeAirspaces =
    awareness?.inside.filter((h) => h.vertical === "inside").map((h) => h.name) ?? [];

  return (
    <div className="app">
      <MapView
        ref={mapRef}
        basemap={basemap}
        ownship={ship}
        metars={metars}
        windField={windField}
        airspaces={airspaces}
        reportingPoints={reportingPoints}
        sigmets={sigmets}
        pattern={pattern.fc}
        route={routeLine}
        layersVisible={layersVisible}
        follow={follow}
        activeAirspaces={activeAirspaces}
        onSelect={setSelected}
      />

      {screen === "map" && (
        <>
          <TopBar
            flightLabel={flightLabel}
            aheadCount={awareness?.ahead.length ?? 0}
            layersOpen={layersOpen}
            awareOpen={awareOpen}
            onBack={() => setScreen("dashboard")}
            onToggleLayers={() => {
              setLayersOpen((o) => !o);
              setAwareOpen(false);
            }}
            onToggleAware={() => {
              setAwareOpen((o) => !o);
              setLayersOpen(false);
            }}
          />

          {(layersOpen || awareOpen) && (
            <div className="map-panel-tl">
              {layersOpen && (
                <LayerControl
                  visible={layersVisible}
                  onToggle={toggleLayer}
                  base={basemap}
                  onBase={setBasemap}
                />
              )}
              {awareOpen && <AwarenessPanel awareness={awareness} status={airspaceStatus} />}
            </div>
          )}

          <Hud ship={ship} />

          <Toolbar
            follow={follow}
            posMode={posMode}
            onToggleFollow={() => {
              const next = !follow;
              setFollow(next);
              if (next) mapRef.current?.recenter(ship);
            }}
            onResetNorth={() => mapRef.current?.resetNorth()}
            onTogglePosMode={() => setPosMode((m) => (m === "sim" ? "gps" : "sim"))}
          />

          {posMode === "sim" && (
            <SimControl
              headingDeg={simHeading}
              altFt={simAlt}
              gsKt={simGs}
              running={simRunning}
              onHeading={wrapHeading}
              onAlt={(d) => setSimAlt((a) => Math.max(0, a + d))}
              onSpeed={(d) => setSimGs((g) => Math.max(0, g + d))}
              onToggleRun={() => setSimRunning((r) => !r)}
              onStartHere={() => {
                const c = mapRef.current?.getCenter();
                if (c) setSimStart(c);
                setSimRunning(true);
              }}
            />
          )}

          {routeTo && pattern.info && (
            <PatternPanel
              destIcao={routeTo.icao}
              info={pattern.info}
              optionCount={patternOptions.length}
              onCycle={(dir) =>
                setPatternIdx(
                  (i) => (i + dir + patternOptions.length) % patternOptions.length,
                )
              }
              onHand={setPatternHand}
            />
          )}

          <div className="mode-pill panel">
            <span className={`dot ${ship?.source === "gps" ? "live" : ""}`} />
            {ship
              ? ship.source === "gps"
                ? "GPS fix"
                : simRunning
                  ? "Simulated flight"
                  : "Paused"
              : "Starting…"}
          </div>

          {selected && (
            <InfoPanel
              feature={selected}
              onClose={() => setSelected(null)}
              onSetRoute={setRouteEnd}
            />
          )}

          <div className="attrib">openAIP · OurAirports · NWS/AWC · Open-Meteo — advisory only</div>
        </>
      )}

      {screen === "dashboard" && (
        <Dashboard
          from={routeFrom}
          to={routeTo}
          plan={routePlan}
          airspaceUnchecked={routeUnchecked}
          minAltFt={routeMinAlt}
          maxAltFt={routeMaxAlt}
          aircraft={aircraft}
          basemap={basemap}
          recents={recents}
          onFrom={setRouteFrom}
          onTo={setRouteTo}
          onMinAlt={(d) => setRouteMinAlt((a) => Math.max(0, Math.min(routeMaxAlt, a + d)))}
          onMaxAlt={(d) => setRouteMaxAlt((a) => Math.max(routeMinAlt, Math.min(12500, a + d)))}
          onAircraft={updateAircraft}
          onSwap={() => {
            setRouteFrom(routeTo);
            setRouteTo(routeFrom);
          }}
          onStart={startFlight}
          onOpenMap={openFreeFlight}
        />
      )}

      <Advisory />
    </div>
  );
}
