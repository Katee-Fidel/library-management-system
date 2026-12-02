import { useProfile } from '../context/ProfileContext.jsx';
import { TableSkeleton } from './Skeleton.jsx';

// Inside ProtectedRoute, so a login is already required. Like it, this is not a security
// control: the API answers 403 to a patron whatever the page shows.
export default function LibrarianRoute({ children }) {
  const { profile, loading, error, retry } = useProfile();

  if (loading) {
    return <TableSkeleton label="Checking your account…" />;
  }

  if (error) {
    return (
      <div role="alert">
        <p>Your account could not be checked. Check that the API is running, then try again.</p>
        <button type="button" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }

  if (profile?.role !== 'LIBRARIAN') {
    return <p role="alert">This page is for librarians.</p>;
  }
  return children;
}
