
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export async function getNotifications() {
  const token = localStorage.getItem('auth_token');
  const res = await fetch(`${API_URL}/notifications/`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return res.json();
}

export async function getUnreadCount() {
  const token = localStorage.getItem('auth_token');
  const res = await fetch(`${API_URL}/notifications/unread-count`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return res.json();
}

export async function markAsRead(id) {
  const token = localStorage.getItem('auth_token');
  await fetch(`${API_URL}/notifications/${id}/read`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` }
  });
}

export async function markAllAsRead() {
  const token = localStorage.getItem('auth_token');
  await fetch(`${API_URL}/notifications/mark-all-read`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }
  });
}

/**
 * WebSocket helper for real-time notifications.
 * Returns a handle with a .close() method safe to call at any readyState,
 * including before the connection is fully established (StrictMode safe).
 */
export function connectNotifications(onMessage) {
  const token = localStorage.getItem('auth_token');
  if (!token) return null;

  let wsUrl;
  if (API_URL.startsWith('https://')) {
    wsUrl = API_URL.replace('https://', 'wss://');
  } else {
    wsUrl = API_URL.replace('http://', 'ws://');
  }
  let destroyed = false;
  const socket = new WebSocket(`${wsUrl}/ws/notifications?token=${token}`);

  socket.onopen = () => {
    // If React StrictMode unmounted us before we even opened, close immediately
    if (destroyed) { socket.close(); }
  };

  socket.onmessage = (event) => {
    if (destroyed) return;
    try {
      const data = JSON.parse(event.data);
      onMessage(data);
    } catch { /* ignore malformed frames */ }
  };

  // Suppress noise — backend WS may simply not be running
  socket.onerror = () => {};

  return {
    close: () => {
      destroyed = true;
      // 0 = CONNECTING, 1 = OPEN — safe to close both
      if (socket.readyState <= 1) socket.close();
    },
  };
}
