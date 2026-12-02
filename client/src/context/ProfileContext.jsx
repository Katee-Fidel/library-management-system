import { createContext, useContext } from 'react';
import { useToken } from '../auth.js';
import { useFetch } from '../useFetch.js';

const ProfileContext = createContext(null);

// Who the signed-in reader is. The token carries no role, because the API reads it from
// the database on every request, so the client asks GET /users/profile once per login.
// What this decides is only what to show: the API itself refuses a patron's admin calls.
export function ProfileProvider({ children }) {
  const token = useToken();
  const { data, loading, error, retry } = useFetch(token ? '/users/profile' : null, { token });

  return (
    <ProfileContext.Provider value={{ profile: data ?? null, loading, error, retry }}>
      {children}
    </ProfileContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useProfile() {
  const context = useContext(ProfileContext);
  if (!context) {
    throw new Error('useProfile must be used inside ProfileProvider');
  }
  return context;
}
