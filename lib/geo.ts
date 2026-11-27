/** City-level demo coordinates used to place engineers and customers on the map. */
export const CITY_COORDS: Record<string, { latitude: number; longitude: number }> = {
  Jaipur: { latitude: 26.9124, longitude: 75.7873 },
  Jodhpur: { latitude: 26.2389, longitude: 73.0243 },
  Udaipur: { latitude: 24.5854, longitude: 73.7125 },
  Ahmedabad: { latitude: 23.0225, longitude: 72.5714 },
  Pune: { latitude: 18.5204, longitude: 73.8567 },
  Bikaner: { latitude: 28.0229, longitude: 73.3119 },
  Indore: { latitude: 22.7196, longitude: 75.8577 },
  Alwar: { latitude: 27.553, longitude: 76.6346 },
  Nagpur: { latitude: 21.1458, longitude: 79.0882 },
  Kota: { latitude: 25.1709, longitude: 75.8309 },
  Ajmer: { latitude: 26.4499, longitude: 74.6399 },
};

/** Straight-line distance in kilometres (Haversine). */
export function haversineKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const R = 6371;
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}
