import { getToken } from './authApi';

const API = import.meta.env.VITE_API_URL || 'http://localhost:8000';

function authHeaders() {
  const token = getToken();
  return token
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    : { 'Content-Type': 'application/json' };
}

// ── Community Feed ────────────────────────────────────────────────

/** Fetch all community posts (newest first). Returns [] on error. */
export async function fetchPosts() {
  try {
    const res = await fetch(`${API}/community/posts`, {
      headers: { Authorization: `Bearer ${getToken() || ''}` },
    });
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}

/** Fetch recent approved runs not yet posted. Returns [] on error. */
export async function fetchUnpostedRuns() {
  try {
    const token = getToken();
    if (!token) return [];
    const res = await fetch(`${API}/community/runs/unposted`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}

/** Create a community post. */
export async function createPost({ run_session_id, title, content, map_img }) {
  const token = getToken();
  if (!token) throw new Error('401: Not authenticated');

  const res = await fetch(`${API}/community/posts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ run_session_id, title, content, map_img }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${res.status}: ${data.detail || 'Post failed'}`);
  return data;
}

/** Toggle a like on a post. */
export async function toggleLike(postId) {
  const token = getToken();
  if (!token) return;
  const res = await fetch(`${API}/community/posts/${postId}/like`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Like failed');
  return res.json();
}

/** Add a comment to a post. Returns the new comment object. */
export async function addComment(postId, text) {
  const res = await fetch(`${API}/community/posts/${postId}/comment`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ text }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Comment failed');
  return data;
}


// ── Challenges ────────────────────────────────────────────────────

/** Fetch all 20 challenges merged with user progress. */
export async function fetchChallenges() {
  try {
    const token = getToken();
    if (!token) return [];
    const res = await fetch(`${API}/challenges`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  }
}

/** Start a challenge. */
export async function startChallenge(id) {
  const res = await fetch(`${API}/challenges/${id}/start`, {
    method: 'POST',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Start failed');
  return data;
}

/** Claim a completed challenge reward. */
export async function claimChallenge(id) {
  const res = await fetch(`${API}/challenges/${id}/claim`, {
    method: 'POST',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Claim failed');
  return data; // { points_awarded }
}

/** Get current user's royalty points. */
export async function fetchRoyaltyPoints() {
  try {
    const token = getToken();
    if (!token) return 0;
    const res = await fetch(`${API}/challenges/points`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return 0;
    const data = await res.json();
    return data.royalty_points ?? 0;
  } catch {
    return 0;
  }
}
