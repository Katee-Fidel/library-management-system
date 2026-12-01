import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { errorMessage, postJson, saveToken } from '../auth.js';

export default function RegisterPage() {
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { state } = useLocation();
  const navigate = useNavigate();

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { accessToken } = await postJson('/auth/register', form);
      saveToken(accessToken);
      navigate(state?.from ?? '/', { replace: true });
    } catch (failure) {
      setError(errorMessage(failure));
      setSubmitting(false);
    }
  }

  return (
    <>
      <h1>Register</h1>
      <form className="form" onSubmit={handleSubmit}>
        <label className="field">
          Name
          <input
            type="text"
            name="name"
            autoComplete="name"
            required
            maxLength={100}
            value={form.name}
            onChange={handleChange}
          />
        </label>
        <label className="field">
          Email
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            value={form.email}
            onChange={handleChange}
          />
        </label>
        <label className="field">
          Password (at least 8 characters)
          <input
            type="password"
            name="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={form.password}
            onChange={handleChange}
          />
        </label>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <button type="submit" disabled={submitting}>
          {submitting ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <p>
        Already registered?{' '}
        <Link to="/login" state={state}>
          Log in
        </Link>
      </p>
    </>
  );
}
