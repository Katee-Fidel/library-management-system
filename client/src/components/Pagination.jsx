// Previous and next for a paged list. Shows nothing when everything fits on page 1.
export default function Pagination({ page, totalPages, onPageChange }) {
  if (totalPages <= 1 && page <= 1) {
    return null;
  }

  return (
    <nav className="pages" aria-label="Pages">
      <button type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        Previous
      </button>
      <span>
        Page {page} of {totalPages}
      </span>
      <button type="button" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
        Next
      </button>
    </nav>
  );
}
