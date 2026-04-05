/**
 * Groups API service — wraps all /groups backend endpoints.
 * Reads the Bearer token from localStorage (same pattern as authApi.js).
 */

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

function getToken() {
  return localStorage.getItem('auth_token');
}

function authHeaders() {
  const token = getToken();
  if (!token) throw new Error('Not authenticated. Please log in.');
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
  };
}

/**
 * Create a new squad.
 * @param {string} name - Squad name
 * @returns {Promise<GroupOut>}
 */
export async function createGroup(name) {
  const res = await fetch(`${API_URL}/groups`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ name }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'Failed to create group.');
  return data;
}

/**
 * Join a group by invite code.
 *
 * Error handling:
 *   - 404: code not found
 *   - 409 "ALREADY_IN_A_GROUP": user is in a *different* group → caller should show leave-and-join dialog
 *   - 409 "ALREADY_IN_THIS_GROUP": user is already a member of this group
 *
 * @param {string} code - e.g. "TEAM-X9KA"
 * @returns {Promise<GroupOut>}
 */
export async function joinGroup(code) {
  const res = await fetch(`${API_URL}/groups/join`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ code }),
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.detail || 'Failed to join group.');
    err.status = res.status;
    err.code = data.detail; // "ALREADY_IN_A_GROUP" | "ALREADY_IN_THIS_GROUP" | other message
    throw err;
  }
  return data;
}

/**
 * Leave the current group.
 * @returns {Promise<void>}
 */
export async function leaveGroup() {
  const res = await fetch(`${API_URL}/groups/leave`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || 'Failed to leave group.');
  }
}

/**
 * Get the current user's group (null if not in any group).
 * @returns {Promise<GroupOut|null>}
 */
export async function getMyGroup() {
  const res = await fetch(`${API_URL}/groups/me`, {
    method: 'GET',
    headers: authHeaders(),
  });
  if (!res.ok) {
    if (res.status === 401) throw new Error('Not authenticated.');
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || 'Failed to fetch group.');
  }
  const data = await res.json();
  return data; // null if not in any group, GroupOut otherwise
}

/**
 * Search for a user by username — useful for invite validation in the UI.
 * @param {string} username
 * @returns {Promise<{user_id: string, username: string}>}
 */
export async function searchUser(username) {
  const res = await fetch(`${API_URL}/groups/search-user?username=${encodeURIComponent(username)}`, {
    method: 'GET',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || `User '${username}' not found.`);
  return data;
}
