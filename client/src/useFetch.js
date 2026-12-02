import { useEffect, useState } from 'react';

const API_URL = import.meta.env.VITE_API_URL;

async function getJson(path, signal, token) {
  const response = await fetch(`${API_URL}${path}`, {
    signal,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!response.ok) {
    throw Object.assign(new Error(`GET ${path} failed with ${response.status}`), {
      status: response.status,
    });
  }
  return response.json();
}

// GETs a path from the API. A change of path cancels the request in flight, so a slow
// earlier response can never replace a newer one.
//
// Pass the token from useToken for an endpoint that needs a login. A new token asks again,
// so one reader's response is never shown to the next. A path of null asks for nothing, for
// when the request depends on something that is not there yet.
export function useFetch(path, { token } = {}) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ key: null });
  const key = `${attempt} ${path} ${token ?? ''}`;

  useEffect(() => {
    if (path === null) return undefined;
    const controller = new AbortController();
    const save = (outcome) => {
      if (!controller.signal.aborted) setResult({ key, ...outcome });
    };
    getJson(path, controller.signal, token).then(
      (data) => save({ data }),
      (error) => save({ error }),
    );
    return () => controller.abort();
  }, [path, token, key]);

  // Until the saved result matches the current request, it is still loading
  const current = result.key === key;
  return {
    loading: path !== null && !current,
    data: current ? result.data : undefined,
    error: current ? result.error : undefined,
    retry: () => setAttempt((count) => count + 1),
  };
}
