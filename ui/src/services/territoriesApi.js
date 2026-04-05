import { getToken } from './authApi';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

/**
 * POST /territories — save a completed captured territory
 */
export async function captureTerritory(activityType, polygon) {
  const token = getToken();
  if (!token) throw new Error('Not authenticated');

  const res = await fetch(`${API_URL}/territories`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ activity_type: activityType, polygon }),
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Failed to save territory');
  return data;
}

/**
 * DEV: POST /territories/seed — insert fake territories for the logged-in user near lat/lng
 */
export async function seedMyTerritories(lat, lng, count = 3, activityType = 'run') {
  const token = getToken(); // may be null — backend handles it gracefully

  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}/territories/seed`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ lat, lng, count, activity_type: activityType }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Seed failed');
  return data;
}

/**
 * DEV: POST /territories/seed-other — insert fake territories for 2 demo users near lat/lng
 */
export async function seedOtherUsers(lat, lng, count = 2) {
  const res = await fetch(`${API_URL}/territories/seed-other`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lat, lng, count, activity_type: 'jog' }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Seed-other failed');
  return data;
}

/**
 * GET /territories — all users' territories (for global /map view)
 */
export async function getAllTerritories() {
  const res = await fetch(`${API_URL}/territories`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Failed to fetch territories');
  return data;
}

/**
 * GET /territories/mine — current user's own territories
 */
export async function getMyTerritories() {
  const token = getToken();
  if (!token) throw new Error('Not authenticated');

  const res = await fetch(`${API_URL}/territories/mine`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Failed to fetch territories');
  return data;
}

/**
 * Convert an array of territory records to a Mapbox GeoJSON FeatureCollection.
 * Each feature carries `color` and `user_id` as properties.
 */
export function territoriesToGeoJSON(territories) {
  return {
    type: 'FeatureCollection',
    features: territories.map((t) => ({
      type: 'Feature',
      properties: {
        id: t.id,
        user_id: t.user_id,
        color: t.color,
        area_km2: t.area_km2,
        activity_type: t.activity_type,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [t.polygon],
      },
    })),
  };
}
