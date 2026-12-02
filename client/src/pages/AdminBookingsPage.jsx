import { useState } from 'react';
import { useToken } from '../auth.js';
import Pagination from '../components/Pagination.jsx';
import { TableSkeleton } from '../components/Skeleton.jsx';
import { formatDateTime } from '../format.js';
import { useFetch } from '../useFetch.js';

const STATUS_LABELS = { CONFIRMED: 'Confirmed', CANCELLED: 'Cancelled' };

export default function AdminBookingsPage() {
  const token = useToken();
  const [filters, setFilters] = useState({ spaceId: '', page: 1 });
  // Only fills the filter. If it fails, the filter keeps its All option and the table
  // below reports whatever is wrong.
  const { data: spaces } = useFetch('/spaces');

  const query = new URLSearchParams({ page: filters.page });
  if (filters.spaceId) query.set('spaceId', filters.spaceId);
  const { data, error, loading, retry } = useFetch(`/bookings?${query}`, { token });

  let content;
  if (loading) {
    content = <TableSkeleton label="Loading bookings…" />;
  } else if (error) {
    content = (
      <div role="alert">
        <p>
          {error.status === 403
            ? 'Only librarians can see bookings.'
            : 'The bookings could not be loaded. Check that the API is running, then try again.'}
        </p>
        <button type="button" onClick={retry}>
          Try again
        </button>
      </div>
    );
  } else {
    const { data: bookings, meta } = data;
    content = (
      <>
        <p role="status">{meta.total === 1 ? '1 booking' : `${meta.total} bookings`}</p>
        {bookings.length > 0 && (
          <div className="table-scroll">
            <table className="table">
              <caption className="visually-hidden">Bookings</caption>
              <thead>
                <tr>
                  <th scope="col">Space</th>
                  <th scope="col">Booked by</th>
                  <th scope="col">Starts</th>
                  <th scope="col">Ends</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((booking) => (
                  <tr key={booking.id}>
                    <th scope="row">{booking.space.name}</th>
                    <td>{booking.user.name}</td>
                    <td>{formatDateTime(booking.startTime)}</td>
                    <td>{formatDateTime(booking.endTime)}</td>
                    <td>{STATUS_LABELS[booking.status]}</td>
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
      <h1>Bookings</h1>
      <div className="filters">
        <label className="field">
          Space
          <select
            value={filters.spaceId}
            onChange={(event) => setFilters({ spaceId: event.target.value, page: 1 })}
          >
            <option value="">All spaces</option>
            {(spaces ?? []).map((space) => (
              <option key={space.id} value={space.id}>
                {space.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {content}
    </>
  );
}
