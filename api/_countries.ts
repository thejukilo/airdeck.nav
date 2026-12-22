/**
 * Which openAIP country export files are needed for a bbox. Boxes are
 * deliberately generous: an extra file costs a little time, a missing one would
 * hide airspace.
 */
type Box = [number, number, number, number]; // minLng, minLat, maxLng, maxLat

/** Area in which every country is listed below. Outside it: "not covered". */
const SUPPORTED: Box = [-25, 34, 32, 72];

const COUNTRIES: Record<string, Box[]> = {
  // Andorra: openAIP publishes no airspace file, so nothing to load.
  al: [[18.7, 39.5, 21.2, 42.8]],
  at: [[9.4, 46.2, 17.3, 49.2]],
  ba: [[15.6, 42.4, 19.8, 45.4]],
  be: [[2.0, 49.3, 6.6, 51.9]],
  bg: [[22.2, 41.1, 31.0, 44.4]],
  by: [[23.0, 51.1, 32.9, 56.3]],
  ch: [[5.8, 45.7, 10.7, 47.95]],
  cy: [[30.0, 33.0, 35.0, 36.2]],
  cz: [[11.9, 48.4, 19.0, 51.2]],
  de: [[3.3, 47.1, 15.2, 55.9]],
  dk: [[3.2, 54.3, 15.7, 58.3]],
  dz: [[-8.8, 18.9, 12.1, 39.0]],
  ee: [[20.5, 57.3, 28.4, 60.2]],
  es: [[-14.0, 34.9, 5.0, 45.0], [-19.0, 27.0, -13.0, 30.0]],
  fi: [[19.0, 58.8, 31.7, 70.2]],
  fr: [[-8.0, 41.0, 10.3, 51.6]],
  gb: [[-15.0, 48.8, 4.0, 63.0]],
  gr: [[18.9, 34.0, 30.0, 41.9]],
  hr: [[13.0, 42.0, 19.6, 46.7]],
  hu: [[16.0, 45.6, 23.0, 48.7]],
  ie: [[-15.0, 51.0, -5.3, 55.6]],
  is: [[-28.0, 61.0, -10.0, 69.0]],
  it: [[6.5, 35.0, 19.1, 47.2]],
  // Liechtenstein has no export of its own: its airspace is in the Swiss file.
  lt: [[19.0, 53.8, 27.0, 56.6]],
  lu: [[5.6, 49.4, 6.6, 50.3]],
  lv: [[19.0, 55.6, 28.4, 58.2]],
  ma: [[-14.0, 27.5, -0.9, 36.2]],
  md: [[26.5, 45.4, 30.3, 48.6]],
  // No export yet (404), so this area reports "not checked" on purpose.
  me: [[17.8, 41.5, 20.5, 43.6]],
  mk: [[20.4, 40.8, 23.1, 42.5]],
  mt: [[11.0, 34.0, 19.0, 36.8]],
  nl: [[2.0, 50.6, 7.4, 55.9]],
  no: [[-1.0, 56.5, 31.6, 74.0]],
  pl: [[13.9, 48.9, 24.3, 55.9]],
  pt: [[-14.0, 34.9, -6.0, 42.3], [-32.0, 32.0, -16.0, 40.5]],
  ro: [[20.1, 43.5, 31.0, 48.4]],
  rs: [[18.7, 41.8, 23.1, 46.3]],
  ru: [[19.2, 54.2, 23.0, 55.4], [27.2, 52.0, 180, 82]],
  se: [[10.4, 54.9, 24.3, 69.2]],
  si: [[13.2, 45.3, 16.7, 47.0]],
  sk: [[16.7, 47.6, 22.7, 49.7]],
  tn: [[7.4, 30.2, 13.5, 38.5]],
  tr: [[25.4, 35.7, 45.0, 43.5]],
  // No export yet (404), so this area reports "not checked" on purpose.
  ua: [[22.0, 43.0, 40.3, 52.5]],
};

const overlaps = (a: Box, b: Box) =>
  a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

/** Country codes for a bbox, or null when it reaches outside the covered area. */
export function countriesFor(b: Box): string[] | null {
  if (b[0] < SUPPORTED[0] || b[1] < SUPPORTED[1] || b[2] > SUPPORTED[2] || b[3] > SUPPORTED[3])
    return null;
  return Object.keys(COUNTRIES).filter((c) => COUNTRIES[c].some((box) => overlaps(b, box)));
}
