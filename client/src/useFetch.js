import { useEffect, useState } from 'react';

const API_URL = import.meta.env.VITE_API_URL;

async function getJson(path, signal) {
  const response = await fetch(`${API_URL}${path}`, { signal });
  if (!response.ok) {
    throw Object.assign(new Error(`GET ${path} failed with ${response.status}`), {
      status: response.status,
    });
  }
  return response.json();
}

// GETs a path from the API. A change of path cancels the request in flight, so a slow
// earlier response can never replace a newer one.
export function useFetch(path) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({ key: null });
  const key = `${attempt} ${path}`;

  useEffect(() => {
    const controller = new AbortController();
    const save = (outcome) => {
      if (!controller.signal.aborted) setResult({ key, ...outcome });
    };
    getJson(path, controller.signal).then(
      (data) => save({ data }),
      (error) => save({ error }),
    );
    return () => controller.abort();
  }, [path, key]);

  // Until the saved result matches the current request, it is still loading
  const loading = result.key !== key;
  return {
    loading,
    data: loading ? undefined : result.data,
    error: loading ? undefined : result.error,
    retry: () => setAttempt((current) => current + 1),
  };
}
