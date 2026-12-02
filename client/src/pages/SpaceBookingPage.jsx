import { useState } from 'react';
import { errorMessage, sendJson, useToken } from '../auth.js';
import { FormSkeleton } from '../components/Skeleton.jsx';
import { useFetch } from '../useFetch.js';

// Today as YYYY-MM-DD in the reader's time zone, the form a date input uses
function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export default function SpaceBookingPage() {
  const token = useToken();
  const { data: spaces, error: spacesError, loading, retry } = useFetch('/spaces');
  const [form, setForm] = useState({ spaceId: '', date: '', startTime: '', endTime: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState('');

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    // Whatever was shown no longer matches the form
    setError('');
    setConfirmation('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    // Both are HH:MM, so comparing the strings compares the times
    if (form.endTime <= form.startTime) {
      setError('The end time must be after the start time.');
      return;
    }

    // The inputs hold the reader's own date and times. Turning them into instants here
    // sends the API an unambiguous UTC time, whatever zone the server runs in.
    const startTime = new Date(`${form.date}T${form.startTime}`).toISOString();
    const endTime = new Date(`${form.date}T${form.endTime}`).toISOString();

    setSubmitting(true);
    setError('');
    setConfirmation('');
    try {
      const booking = await sendJson(
        'POST',
        '/bookings',
        { spaceId: form.spaceId, startTime, endTime },
        token,
      );
      setConfirmation(
        `Booked ${booking.space.name} on ${form.date}, ${form.startTime} to ${form.endTime}.`,
      );
    } catch (failure) {
      // A 409 says the space is taken for part of that time
      setError(errorMessage(failure));
    } finally {
      setSubmitting(false);
    }
  }

  let content;
  if (loading) {
    content = <FormSkeleton label="Loading spaces…" />;
  } else if (spacesError) {
    content = (
      <div role="alert">
        <p>The spaces could not be loaded. Check that the API is running, then try again.</p>
        <button type="button" onClick={retry}>
          Try again
        </button>
      </div>
    );
  } else if (spaces.length === 0) {
    content = <p role="status">No spaces are available to book yet.</p>;
  } else {
    content = (
      <form className="form" onSubmit={handleSubmit}>
        <label className="field">
          Space
          <select name="spaceId" required value={form.spaceId} onChange={handleChange}>
            <option value="">Choose a space</option>
            {spaces.map((space) => (
              <option key={space.id} value={space.id}>
                {space.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Date
          <input
            type="date"
            name="date"
            required
            min={today()}
            value={form.date}
            onChange={handleChange}
          />
        </label>
        <label className="field">
          Start time
          <input
            type="time"
            name="startTime"
            required
            value={form.startTime}
            onChange={handleChange}
          />
        </label>
        <label className="field">
          End time
          <input
            type="time"
            name="endTime"
            required
            value={form.endTime}
            onChange={handleChange}
          />
        </label>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <button type="submit" disabled={submitting}>
          {submitting ? 'Booking…' : 'Book space'}
        </button>
      </form>
    );
  }

  return (
    <>
      <h1>Book a space</h1>
      {content}
      {confirmation && <p role="status">{confirmation}</p>}
    </>
  );
}
