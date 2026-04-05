const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export async function login(email, password) {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || 'Login failed');
  }
  return data; // contains user_id, email, access_token
}

export async function signup(email, password, name = '') {
  const res = await fetch(`${API_URL}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, name }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || 'Signup failed');
  }
  return data;
}

export function saveToken(token) {
  localStorage.setItem('auth_token', token);
}

export function saveUser(user) {
  localStorage.setItem('auth_user', JSON.stringify(user));
}

export function getToken() {
  return localStorage.getItem('auth_token');
}

export function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem('auth_user') || 'null');
  } catch {
    return null;
  }
}

export function clearToken() {
  localStorage.removeItem('auth_token');
  localStorage.removeItem('auth_user');
}

export async function getMe() {
  const token = getToken();
  if (!token) throw new Error("No token available");

  const res = await fetch(`${API_URL}/auth/me`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    }
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || 'Fetch user failed');
  }
  return data;
}

export async function updateProfile(name, phone_number) {
  const token = getToken();
  if (!token) throw new Error("No token available");

  const res = await fetch(`${API_URL}/auth/profile`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ name, phone_number })
  });
  
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || 'Update profile failed');
  }
  
  // Also update local auth_user if it exists
  const currentUser = getCurrentUser();
  if (currentUser) {
    saveUser({ 
      ...currentUser, 
      name: data.name, 
      phone_number: data.phone_number 
    });
  }
  
  return data;
}

export async function redeemReward(rewardData) {
  const token = getToken();
  if (!token) throw new Error("No token available");

  const res = await fetch(`${API_URL}/auth/redeem`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(rewardData)
  });
  
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || 'Redemption failed');
  }
  
  // Also update local auth_user if it exists
  const currentUser = getCurrentUser();
  if (currentUser) {
    saveUser({ ...currentUser, ...data });
  }
  
  return data;
}
