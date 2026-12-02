import { useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';

const API_URL = import.meta.env.VITE_API_URL;
const TOKEN_KEY = 'accessToken';
const listeners = new Set();

// Reads the expiry a JWT carries. This does not verify the token, which only the API can,
// so a token without a readable expiry is left for the API to judge.
function isExpired(token) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { exp } = JSON.parse(atob(payload));
    // exp is in seconds
    return typeof exp === 'number' && exp * 1000 <= Date.now();
  } catch {
    return false;
  }
}

function getToken() {
  const token = localStorage.getItem(TOKEN_KEY);
  return token && !isExpired(token) ? token : null;
}

const notify = () => listeners.forEach((listener) => listener());

export function saveToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
  notify();
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
  notify();
}

// 'storage' fires for changes made in other tabs; notify() covers this one
function subscribe(listener) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

// The stored token, or null if there is none or it has expired. Components using it
// re-render on login, logout and each page change.
export function useToken() {
  // Nothing announces that time has passed, so a page change is when expiry is noticed
  useLocation();
  return useSyncExternalStore(subscribe, getToken);
}

// Sends a JSON body. Pass the token from useToken for an endpoint that needs a login.
export async function sendJson(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(`${method} ${path} failed with ${response.status}`), {
      status: response.status,
      data,
    });
  }
  return data;
}

export const postJson = (path, body) => sendJson('POST', path, body);

// What to tell the reader when postJson fails
export function errorMessage({ status, data }) {
  if (status === 429) {
    return 'Too many attempts. Wait a minute, then try again.';
  }
  // For a rejected request the API says why: one string, or a list from validation
  if (status < 500 && data.message) {
    return [data.message].flat().join('. ');
  }
  return 'The request failed. Check that the API is running, then try again.';
}
