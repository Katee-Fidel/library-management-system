import { useState } from 'react';

// The API has no spaces or bookings yet, so the list lives here and nothing is sent
const SPACES = ['Study Room A', 'Study Room B', 'Group Discussion Room', 'Computer Lab'];

// Today as YYYY-MM-DD in the reader's time zone, the form a date input uses
function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export default function SpaceBookingPage() {
  const [form, setForm] = useState({ space: '', date: '', startTime: '', endTime: '' });
  const [error, setError] = useState('');
  const [booking, setBooking] = useState(null);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    // Whatever was shown no longer matches the form
    setError('');
    setBooking(null);
  }

  function handleSubmit(event) {
    event.preventDefault();
    // Both are HH:MM, so comparing the strings compares the times
    if (form.endTime <= form.startTime) {
      setError('The end time must be after the start time.');
      return;
    }
    setBooking(form);
  }

  return (
    <>
      <h1>Book a space</h1>
      <form className="form" onSubmit={handleSubmit}>
        <label className="field">
          Space
          <select name="space" required value={form.space} onChange={handleChange}>
            <option value="">Choose a space</option>
            {SPACES.map((space) => (
              <option key={space} value={space}>
                {space}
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
        <button type="submit">Review booking</button>
      </form>
      {booking && (
        <p role="status">
          {booking.space} on {booking.date}, {booking.startTime} to {booking.endTime}. Online booking
          is not available yet, so nothing has been reserved.
        </p>
      )}
    </>
  );
}
