import { Link, useParams } from 'react-router-dom';
import ReadingListButton from '../components/ReadingListButton.jsx';
import { BookDetailSkeleton } from '../components/Skeleton.jsx';
import { useFetch } from '../useFetch.js';

export default function BookDetail() {
  const { id } = useParams();
  const { data: book, error, loading, retry } = useFetch(`/books/${encodeURIComponent(id)}`);

  return (
    <>
      <p>
        <Link to="/">Back to catalog</Link>
      </p>

      {loading && <BookDetailSkeleton />}

      {error?.status === 404 && (
        <p role="alert">This book is not in the catalog. It may have been removed.</p>
      )}

      {error && error.status !== 404 && (
        <div role="alert">
          <p>This book could not be loaded. Check that the API is running, then try again.</p>
          <button type="button" onClick={retry}>
            Try again
          </button>
        </div>
      )}

      {book && (
        <article className="card card-large">
          <h1>{book.title}</h1>
          <p>{book.author}</p>
          <dl>
            <dt>Genre</dt>
            <dd>{book.genre.name}</dd>
            <dt>ISBN</dt>
            <dd>{book.isbn ?? 'Not recorded'}</dd>
            <dt>Copies</dt>
            <dd>{book.totalCopies}</dd>
          </dl>
          <ReadingListButton book={book} />
        </article>
      )}
    </>
  );
}
