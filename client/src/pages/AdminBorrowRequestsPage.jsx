import { useState } from 'react';
import { errorMessage, sendJson, useToken } from '../auth.js';
import Pagination from '../components/Pagination.jsx';
import { TableSkeleton } from '../components/Skeleton.jsx';
import { formatDateTime, formatFine } from '../format.js';
import { useFetch } from '../useFetch.js';

const STATUS_LABELS = {
  PENDING: 'Pending',
  APPROVED: 'On loan',
  REJECTED: 'Rejected',
  RETURNED: 'Returned',
};

// What a librarian can do with a request in each status. The API enforces the same moves.
const ACTIONS = {
  PENDING: [
    { status: 'APPROVED', label: 'Approve' },
    { status: 'REJECTED', label: 'Reject' },
  ],
  APPROVED: [{ status: 'RETURNED', label: 'Mark returned' }],
};

export default function AdminBorrowRequestsPage() {
  const token = useToken();
  // Starts on the queue that needs a decision
  const [filters, setFilters] = useState({ status: 'PENDING', page: 1 });
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const query = new URLSearchParams({ page: filters.page });
  if (filters.status) query.set('status', filters.status);
  const { data, error, loading, retry } = useFetch(`/borrow-requests?${query}`, { token });

  async function change(id, status) {
    setBusy(true);
    setActionError('');
    try {
      await sendJson('PATCH', `/borrow-requests/${id}`, { status }, token);
      retry();
    } catch (failure) {
      // For example 409 when no copy of the book is left to lend
      setActionError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  let content;
  if (loading) {
    content = <TableSkeleton label="Loading borrow requests…" />;
  } else if (error) {
    content = (
      <div role="alert">
        <p>
          {error.status === 403
            ? 'Only librarians can see borrow requests.'
            : 'The borrow requests could not be loaded. Check that the API is running, then try again.'}
        </p>
        <button type="button" onClick={retry}>
          Try again
        </button>
      </div>
    );
  } else {
    const { data: requests, meta } = data;
    content = (
      <>
        <p role="status">{meta.total === 1 ? '1 request' : `${meta.total} requests`}</p>
        {requests.length > 0 && (
          <div className="table-scroll">
            <table className="table">
              <caption className="visually-hidden">Borrow requests</caption>
              <thead>
                <tr>
                  <th scope="col">Book</th>
                  <th scope="col">Requested by</th>
                  <th scope="col">Status</th>
                  <th scope="col">Requested</th>
                  <th scope="col">Due</th>
                  <th scope="col">Returned</th>
                  <th scope="col">Fine</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request) => (
                  <tr key={request.id}>
                    <th scope="row">
                      {request.book.title}
                      <span className="faded"> {request.book.author}</span>
                    </th>
                    <td>{request.user.name}</td>
                    <td>{STATUS_LABELS[request.status]}</td>
                    <td>{formatDateTime(request.requestedAt)}</td>
                    <td>{formatDateTime(request.dueDate)}</td>
                    <td>{formatDateTime(request.returnedAt)}</td>
                    <td>{formatFine(request.fineAmount)}</td>
                    <td className="actions">
                      {(ACTIONS[request.status] ?? []).map(({ status, label }) => (
                        <button
                          key={status}
                          type="button"
                          disabled={busy}
                          onClick={() => change(request.id, status)}
                        >
                          {label}
                          <span className="visually-hidden">
                            : {request.book.title}, requested by {request.user.name}
                          </span>
                        </button>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          page={filters.page}
          totalPages={meta.totalPages}
          onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
        />
      </>
    );
  }

  return (
    <>
      <h1>Borrow requests</h1>
      <div className="filters">
        <label className="field">
          Status
          <select
            value={filters.status}
            onChange={(event) => setFilters({ status: event.target.value, page: 1 })}
          >
            <option value="">All</option>
            {Object.entries(STATUS_LABELS).map(([status, label]) => (
              <option key={status} value={status}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {actionError && (
        <p role="alert" className="form-error">
          {actionError}
        </p>
      )}
      {content}
    </>
  );
}
