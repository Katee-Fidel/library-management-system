import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage, sendJson, useToken } from '../auth.js';
import { useReadingList } from '../context/ReadingListContext.jsx';

export default function ReadingListPage() {
  const token = useToken();
  const { books, dispatch } = useReadingList();
  const [submitting, setSubmitting] = useState(false);
  const [requestedCount, setRequestedCount] = useState(0);
  // Why a book's request failed, by book id
  const [failures, setFailures] = useState({});

  async function requestAll() {
    setSubmitting(true);
    setFailures({});
    setRequestedCount(0);

    // One request per book: a borrow request is for a single book
    const results = await Promise.allSettled(
      books.map((book) => sendJson('POST', '/borrow-requests', { bookId: book.id }, token)),
    );

    const failed = {};
    let requested = 0;
    results.forEach((result, index) => {
      const { id } = books[index];
      if (result.status === 'fulfilled') {
        requested += 1;
        // Asked for, so it leaves the list
        dispatch({ type: 'REMOVE_BOOK', id });
      } else {
        failed[id] = errorMessage(result.reason);
      }
    });
    setFailures(failed);
    setRequestedCount(requested);
    setSubmitting(false);
  }

  return (
    <>
      <h1>Reading list</h1>

      {requestedCount > 0 && (
        <p role="status">
          {requestedCount === 1 ? '1 book' : `${requestedCount} books`} requested. A librarian will
          review {requestedCount === 1 ? 'it' : 'them'}.
        </p>
      )}

      {books.length === 0 ? (
        <p>
          Your reading list is empty. <Link to="/">Browse the catalog</Link> to add books.
        </p>
      ) : (
        <>
          <ul className="request-list">
            {books.map((book) => (
              <li key={book.id}>
                <Link to={`/books/${encodeURIComponent(book.id)}`}>{book.title}</Link>
                {book.author && <span className="faded"> by {book.author}</span>}
                {failures[book.id] && (
                  <p role="alert" className="form-error">
                    {failures[book.id]}
                  </p>
                )}
              </li>
            ))}
          </ul>
          <button type="button" disabled={submitting} onClick={requestAll}>
            {submitting ? 'Requesting…' : 'Request to borrow these books'}
          </button>
        </>
      )}
    </>
  );
}
