import { Link } from 'react-router-dom';
import { clearToken, useToken } from '../auth.js';
import { useReadingList } from '../context/ReadingListContext.jsx';

export default function Navbar() {
  const token = useToken();
  const { books, dispatch } = useReadingList();

  return (
    <header className="navbar">
      <nav aria-label="Main">
        <Link to="/">Catalog</Link>
        <Link to="/spaces">Book a space</Link>
      </nav>

      <div className="navbar-group navbar-end">
        <span>Reading list: {books.length}</span>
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
