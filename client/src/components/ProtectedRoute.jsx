import { Navigate, useLocation } from 'react-router-dom';
import { useToken } from '../auth.js';

// Not a security control: the browser cannot verify a token. The API does that.
export default function ProtectedRoute({ children }) {
  const token = useToken();
  const { pathname } = useLocation();

  if (!token) {
    // The login page sends the reader back to where they were going
    return <Navigate to="/login" replace state={{ from: pathname }} />;
  }
  return children;
}
