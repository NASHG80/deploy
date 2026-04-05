import { getToken } from './authApi';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

// ── Submit a completed GPS run for anti-cheat + grid processing ─
export async function submitRun(activityType, points) {
  const token = getToken();
  if (!token) throw new Error('Not authenticated');

  const res = await fetch(`${API_URL}/grids/run`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ activity_type: activityType, points }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Run submission failed');
  return data; // RunResultOut { status, reason, grids_claimed, grids_contested, flags }
}

// ── GET all owned grids (global map view) ────────────────────────
export async function getAllGrids() {
  const res = await fetch(`${API_URL}/grids`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Failed to fetch grids');
  return data;
}

// ── GET only the current user's owned grids ──────────────────────
export async function getMyGrids() {
  const token = getToken();
  // No token = not logged in; return empty so MapScreen shows empty personal view
  if (!token) return [];

  const res = await fetch(`${API_URL}/grids/mine`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Failed to fetch your grids');
  return data;
}


// ── DEV: Seed grids for the logged-in user ────────────────────────
export async function seedMyGrids(lat, lng, count = 3, activityType = 'run') {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}/grids/seed`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ lat, lng, count, activity_type: activityType }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Grid seed failed');
  return data;
}

// ── DEV: Seed grids for 2 demo competitor users ──────────────────
export async function seedOtherGrids(lat, lng, count = 2) {
  const res = await fetch(`${API_URL}/grids/seed-other`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lat, lng, count, activity_type: 'jog' }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Grid seed-other failed');
  return data;
}

// ── Convert grid cell records to Mapbox GeoJSON ──────────────────
// Each grid_cell has a `bounds` field: [sw_lng, sw_lat, ne_lng, ne_lat]
export function gridsToGeoJSON(cells) {
  return {
    type: 'FeatureCollection',
    features: cells.map((cell) => {
      const [sw_lng, sw_lat, ne_lng, ne_lat] = cell.bounds;
      // Build the 500m square polygon ring
      const ring = [
        [sw_lng, sw_lat],
        [ne_lng, sw_lat],
        [ne_lng, ne_lat],
        [sw_lng, ne_lat],
        [sw_lng, sw_lat], // close ring
      ];
      return {
        type: 'Feature',
        properties: {
          grid_id:      cell.grid_id,
          owner_id:     cell.owner_id,
          color:        cell.owner_color,
          top_score:    cell.top_score,
          activity_type: cell.activity_type,
        },
        geometry: {
          type: 'Polygon',
          coordinates: [ring],
        },
      };
    }),
  };
}
