import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App.jsx';

const dune = {
  id: 'dune',
  title: 'Dune',
  author: 'Frank Herbert',
  isbn: null,
  totalCopies: 3,
  genre: { id: 'g-fantasy', name: 'Fantasy' },
};

const spaces = [
  { id: 's-a', name: 'Study Room A' },
  { id: 's-b', name: 'Computer Lab' },
];

const json = (body, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });

let post;
let spacesResponse;
const fetchMock = vi.fn();
const posts = () =>
  fetchMock.mock.calls
    .filter(([, options]) => options?.method === 'POST')
    .map(([url, options]) => [new URL(url).pathname, JSON.parse(options.body)]);

const show = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

const fill = (label, value) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name) => fireEvent.click(screen.getByRole('button', { name }));
const heading = (name) => screen.findByRole('heading', { name });
const savedList = () => JSON.parse(localStorage.getItem('readingList'));

beforeEach(() => {
  localStorage.clear();
  post = () => json({ accessToken: 'a-token' });
  spacesResponse = () => json(spaces);
  fetchMock.mockReset().mockImplementation((url, options) => {
    if (options?.method === 'POST') return post();
    const { pathname } = new URL(url);
    if (pathname === '/spaces') return spacesResponse();
    if (pathname === '/users/profile') {
      return json({ id: 'u1', email: 'reader@example.com', name: 'Reader', role: 'PATRON' });
    }
    if (pathname === '/genres') return json([dune.genre]);
    if (pathname === '/books') {
      return json({ data: [dune], meta: { page: 1, limit: 10, total: 1, totalPages: 1 } });
    }
    return json(dune);
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('reading list', () => {
  it('adds and removes a book, keeping the navbar count and localStorage in step', async () => {
    show('/');
    expect(screen.getByText('Reading list: 0')).toBeTruthy();

    fireEvent.click(await screen.findByRole('button', { name: 'Add to reading list: Dune' }));
    expect(screen.getByText('Reading list: 1')).toBeTruthy();
    expect(savedList()).toEqual([{ id: 'dune', title: 'Dune', author: 'Frank Herbert' }]);

    press('Remove from reading list: Dune');
    expect(screen.getByText('Reading list: 0')).toBeTruthy();
    expect(savedList()).toEqual([]);
  });

  it('restores the saved list, and clears it', async () => {
    localStorage.setItem('readingList', JSON.stringify([{ id: 'dune' }, { id: 'emma' }]));
    show('/books/dune');

    expect(screen.getByText('Reading list: 2')).toBeTruthy();
    expect(
      await screen.findByRole('button', { name: 'Remove from reading list: Dune' }),
    ).toBeTruthy();

    press('Clear list');
    expect(screen.getByText('Reading list: 0')).toBeTruthy();
    expect(savedList()).toEqual([]);
  });

  it.each(['not json', '{"id":"dune"}', '[null, 3]'])('starts empty from %s', (saved) => {
    localStorage.setItem('readingList', saved);
    show('/login');

    expect(screen.getByText('Reading list: 0')).toBeTruthy();
  });
});

describe('accounts', () => {
  it('sends a reader without a token to log in, then back to the page they wanted', async () => {
    show('/spaces');
    expect(await heading('Log in')).toBeTruthy();

    fill('Email', 'reader@example.com');
    fill('Password', 'correct horse');
    press('Log in');

    expect(await heading('Book a space')).toBeTruthy();
    expect(localStorage.getItem('accessToken')).toBe('a-token');
    expect(posts()).toEqual([
      ['/auth/login', { email: 'reader@example.com', password: 'correct horse' }],
    ]);
  });

  it('registers and stores the token', async () => {
    show('/register');

    fill('Name', 'Ada');
    fill('Email', 'ada@example.com');
    fill(/Password/, 'correct horse');
    press('Create account');

    expect(await heading('Library catalog')).toBeTruthy();
    expect(localStorage.getItem('accessToken')).toBe('a-token');
    expect(posts()).toEqual([
      ['/auth/register', { name: 'Ada', email: 'ada@example.com', password: 'correct horse' }],
    ]);
  });

  it.each([
    [401, { message: 'Invalid email or password' }, 'Invalid email or password'],
    [400, { message: ['email must be an email', 'too short'] }, 'email must be an email. too short'],
    [429, { message: 'ThrottlerException' }, /Too many attempts/],
    [500, { message: 'Internal server error' }, /The request failed/],
  ])('explains a %i and stores no token', async (status, body, shown) => {
    post = () => json(body, status);
    show('/login');

    fill('Email', 'reader@example.com');
    fill('Password', 'wrong');
    press('Log in');

    expect((await screen.findByRole('alert')).textContent).toMatch(shown);
    expect(localStorage.getItem('accessToken')).toBeNull();
    expect(screen.getByRole('button', { name: 'Log in' }).disabled).toBe(false);
  });

  it('explains when the API cannot be reached', async () => {
    post = () => Promise.reject(new TypeError('Failed to fetch'));
    show('/login');

    fill('Email', 'reader@example.com');
    fill('Password', 'anything');
    press('Log in');

    expect((await screen.findByRole('alert')).textContent).toMatch(/The request failed/);
  });

  it('removes the token on logout and leaves the protected page', async () => {
    localStorage.setItem('accessToken', 'a-token');
    show('/spaces');
    expect(await heading('Book a space')).toBeTruthy();

    press('Log out');

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Log in' })).toBeTruthy());
    expect(localStorage.getItem('accessToken')).toBeNull();
  });
});

describe('token expiry', () => {
  const nowInSeconds = () => Math.floor(Date.now() / 1000);
  // Shaped like the API's tokens, which are base64url. This subject makes the payload
  // use both characters that differ from plain base64.
  const tokenExpiring = (exp) => {
    const payload = btoa(JSON.stringify({ sub: 'a>>>???', exp }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    return `header.${payload}.signature`;
  };
  const logOut = () => screen.queryByRole('button', { name: 'Log out' });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('treats an expired token as logged out', async () => {
    localStorage.setItem('accessToken', tokenExpiring(nowInSeconds() - 60));
    show('/spaces');

    expect(await heading('Log in')).toBeTruthy();
    expect(logOut()).toBeNull();
  });

  it('accepts a token that has not expired', async () => {
    localStorage.setItem('accessToken', tokenExpiring(nowInSeconds() + 3600));
    show('/spaces');

    expect(await heading('Book a space')).toBeTruthy();
    expect(logOut()).toBeTruthy();
  });

  it('notices on the next page change that the token has run out', async () => {
    localStorage.setItem('accessToken', tokenExpiring(nowInSeconds() + 3600));
    show('/');
    expect(logOut()).toBeTruthy();

    vi.setSystemTime(Date.now() + 2 * 3600 * 1000);
    fireEvent.click(screen.getByRole('link', { name: 'Book a space' }));

    expect(await heading('Log in')).toBeTruthy();
    expect(logOut()).toBeNull();
  });
});

describe('space booking', () => {
  const fillForm = async () => {
    await screen.findByRole('option', { name: 'Study Room A' });
    fill('Space', 's-a');
    fill('Date', '2099-01-15');
    fill('Start time', '10:00');
  };
  // What the reader typed is local time; the API is sent the same instant in UTC
  const instant = (time) => new Date(`2099-01-15T${time}`).toISOString();
  const bookingCall = () =>
    fetchMock.mock.calls.find(([url, options]) => {
      return options?.method === 'POST' && new URL(url).pathname === '/bookings';
    });

  beforeEach(() => {
    localStorage.setItem('accessToken', 'a-token');
  });

  it('shows a skeleton while the spaces load, then lists them', async () => {
    show('/spaces');

    expect(screen.getByText('Loading spaces…')).toBeTruthy();
    expect(document.querySelectorAll('.skeleton')).toHaveLength(1);
    expect(await screen.findByRole('option', { name: 'Computer Lab' })).toBeTruthy();
    expect(screen.queryByText('Loading spaces…')).toBeNull();
  });

  it('refuses an end time that is not after the start, sending nothing', async () => {
    show('/spaces');
    await fillForm();
    fill('End time', '10:00');
    press('Book space');

    expect(screen.getByRole('alert').textContent).toMatch(/after the start time/);
    expect(screen.queryByRole('status')).toBeNull();
    expect(bookingCall()).toBeUndefined();
  });

  it('books the space, sending the times as instants with the reader’s token', async () => {
    post = () => json({ id: 'b1', space: spaces[0] }, 201);
    show('/spaces');
    await fillForm();
    fill('End time', '11:30');
    press('Book space');

    expect((await screen.findByRole('status')).textContent).toBe(
      'Booked Study Room A on 2099-01-15, 10:00 to 11:30.',
    );
    const [, options] = bookingCall();
    expect(JSON.parse(options.body)).toEqual({
      spaceId: 's-a',
      startTime: instant('10:00'),
      endTime: instant('11:30'),
    });
    expect(options.headers.Authorization).toBe('Bearer a-token');
  });

  it('says why when the API refuses, and lets the reader try another time', async () => {
    post = () => json({ message: 'This space is already booked for part of that time' }, 409);
    show('/spaces');
    await fillForm();
    fill('End time', '11:30');
    press('Book space');

    expect((await screen.findByRole('alert')).textContent).toBe(
      'This space is already booked for part of that time',
    );
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('button', { name: 'Book space' }).disabled).toBe(false);

    fill('Start time', '12:00');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('reports spaces that cannot be loaded, and loads them again on request', async () => {
    spacesResponse = () => json({}, 500);
    show('/spaces');
    expect((await screen.findByRole('alert')).textContent).toMatch(/spaces could not be loaded/);

    spacesResponse = () => json(spaces);
    press('Try again');

    expect(await screen.findByRole('option', { name: 'Study Room A' })).toBeTruthy();
  });

  it('says so when there are no spaces to book', async () => {
    spacesResponse = () => json([]);
    show('/spaces');

    expect(await screen.findByText(/No spaces are available/)).toBeTruthy();
  });
});
