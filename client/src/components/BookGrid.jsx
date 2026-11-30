import { useFetch } from '../useFetch.js';
import BookCard from './BookCard.jsx';
import { BookGridSkeleton } from './Skeleton.jsx';

export default function BookGrid({ search, genreId, sortBy, page, onPageChange }) {
  const query = new URLSearchParams({ page, sortBy });
  if (genreId) query.set('genreId', genreId);
  if (search) query.set('search', search);

  const { data, error, loading, retry } = useFetch(`/books?${query}`);

  if (loading) {
    return <BookGridSkeleton />;
  }

  if (error) {
    return (
      <div role="alert">
        <p>The catalog could not be loaded. Check that the API is running, then try again.</p>
        <button type="button" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }

  const { data: books, meta } = data;
  if (meta.total === 0) {
    return <p role="status">No books match. Try a different search or choose All genres.</p>;
  }

  return (
    <>
      <p role="status">{meta.total === 1 ? '1 book' : `${meta.total} books`}</p>
      <ul className="grid">
        {books.map((book) => (
          <BookCard key={book.id} book={book} />
        ))}
      </ul>
      {/* The API returns 10 books at a time */}
      {(meta.totalPages > 1 || page > 1) && (
        <nav className="pages" aria-label="Pages">
          <button type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
            Previous
          </button>
          <span>
            Page {page} of {meta.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= meta.totalPages}
            onClick={() => onPageChange(page + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </>
  );
}
