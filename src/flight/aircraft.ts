/** Simple aircraft performance profile for ETE + fuel planning. */
export interface Aircraft {
  cruiseKt: number; // true/ground cruise speed, knots
  burnLph: number; // fuel burn, litres per hour
  reserveMin: number; // reserve, minutes
}

const KEY = "airdeck.aircraft.v1";
export const DEFAULT_AIRCRAFT: Aircraft = { cruiseKt: 110, burnLph: 30, reserveMin: 45 };

export function loadAircraft(): Aircraft {
  try {
    return { ...DEFAULT_AIRCRAFT, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return DEFAULT_AIRCRAFT;
  }
}

export function saveAircraft(a: Aircraft) {
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    /* ignore */
  }
}

export interface FuelEte {
  eteMin: number;
  tripL: number;
  reserveL: number;
  totalL: number;
}

export function fuelEte(distanceNm: number, a: Aircraft): FuelEte {
  const eteMin = a.cruiseKt > 0 ? (distanceNm / a.cruiseKt) * 60 : 0;
  const tripL = (eteMin / 60) * a.burnLph;
  const reserveL = (a.reserveMin / 60) * a.burnLph;
  return { eteMin, tripL, reserveL, totalL: tripL + reserveL };
}
