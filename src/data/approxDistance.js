/**
 * Local equirectangular distance in km, for viewer-proximity gates. Takes the
 * short way round, so points either side of 180° stay close.
 * @param {number} lat1
 * @param {number} lon1
 * @param {number} lat2
 * @param {number} lon2
 * @returns {number}
 * @requires -90 <= lat1 && lat1 <= 90 && -90 <= lat2 && lat2 <= 90 && Math.abs(lon1) <= 720 && Math.abs(lon2) <= 720
 * @ensures result >= 0
 */
export function approxDistanceKm(lat1, lon1, lat2, lon2) {
  const dLat = (lat2 - lat1) * 111.32;
  let dLonDeg = lon2 - lon1;
  dLonDeg -= 360 * Math.round(dLonDeg / 360);
  /** @assert Math.abs(dLonDeg) <= 3000 */
  const dLon =
    dLonDeg * 111.32 * Math.cos((((lat1 + lat2) / 2) * Math.PI) / 180);
  /** @assert Math.abs(dLat) <= 100000 && Math.abs(dLon) <= 1000000 */
  return Math.hypot(dLat, dLon);
}

/** {@link approxDistanceKm} in metres between `{lon, lat}` points. */
export function approxDistanceM(a, b) {
  return 1000 * approxDistanceKm(a.lat, a.lon, b.lat, b.lon);
}
