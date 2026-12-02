import { Link } from 'react-router-dom';
import { clearToken, useToken } from '../auth.js';
import { useProfile } from '../context/ProfileContext.jsx';
import { useReadingList } from '../context/ReadingListContext.jsx';

export default function Navbar() {
  const token = useToken();
  const { profile } = useProfile();
  const { books, dispatch } = useReadingList();

  return (
    <header className="navbar">
      <nav aria-label="Main">
        <Link to="/">Catalog</Link>
        <Link to="/spaces">Book a space</Link>
      </nav>

      {/* Only for show: the API is what keeps patrons out of these pages' data */}
      {profile?.role === 'LIBRARIAN' && (
        <nav aria-label="Admin">
          <Link to="/admin/borrow-requests">Borrow requests</Link>
          <Link to="/admin/bookings">Bookings</Link>
        </nav>
      )}

      <div className="navbar-group navbar-end">
        <Link to="/reading-list">Reading list: {books.length}</Link>
        {books.length > 0 && (
          <button type="button" onClick={() => dispatch({ type: 'CLEAR_LIST' })}>
            Clear list
          </button>
        )}
      </div>

      <nav aria-label="Account">
        {token ? (
          <button type="button" onClick={clearToken}>
            Log out
          </button>
        ) : (
          <>
            <Link to="/login">Log in</Link>
            <Link to="/register">Register</Link>
          </>
        )}
      </nav>
    </header>
  );
}
