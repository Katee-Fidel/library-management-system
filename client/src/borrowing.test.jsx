import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App.jsx';

const dune = { id: 'dune', title: 'Dune', author: 'Frank Herbert' };
const emma = { id: 'emma', title: 'Emma', author: 'Jane Austen' };
const spaces = [
  { id: 's-a', name: 'Study Room A' },
  { id: 's-b', name: 'Computer Lab' },
];

const request = (overrides = {}) => ({
  id: 'r1',
  status: 'PENDING',
  userId: 'u1',
  bookId: 'dune',
  requestedAt: '2030-01-01T10:00:00.000Z',
  dueDate: null,
  returnedAt: null,
  fineAmount: null,
  book: dune,
  user: { id: 'u1', name: 'Ada', email: 'ada@example.com' },
  ...overrides,
});
const booking = (overrides = {}) => ({
  id: 'b1',
  spaceId: 's-a',
  status: 'CONFIRMED',
  startTime: '2030-01-15T10:00:00.000Z',
  endTime: '2030-01-15T11:00:00.000Z',
  space: spaces[0],
  user: { id: 'u1', name: 'Ada', email: 'ada@example.com' },
  ...overrides,
});
const page = (items, meta = {}) => ({
  data: items,
  meta: { page: 1, limit: 10, total: items.length, totalPages: 1, ...meta },
});

const json = (body, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });

// A response that stays pending until released, so a loading state can be looked at
function hold(body) {
  let release;
  const pending = new Promise((resolve) => {
    release = () => resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
  });
  return { response: () => pending, release: () => release() };
}

// What the fake API does; each test sets what it needs
let role;
let requestsResponse;
let bookingsResponse;
let createRequest;
let changeRequest;
const fetchMock = vi.fn();

const calls = (method, pathname) =>
  fetchMock.mock.calls.filter(
    ([url, options]) => (options?.method ?? 'GET') === method && new URL(url).pathname === pathname,
  );
const lastSearch = (pathname) => new URL(calls('GET', pathname).at(-1)[0]).search;
const bodies = (method, pathname) => calls(method, pathname).map(([, options]) => JSON.parse(options.body));

const show = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
const press = (name) => fireEvent.click(screen.getByRole('button', { name }));
const heading = (name) => screen.findByRole('heading', { name });
const savedList = () => JSON.parse(localStorage.getItem('readingList'));

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('accessToken', 'a-token');
  role = 'PATRON';
  requestsResponse = () => json(page([request()]));
  bookingsResponse = () => json(page([booking()]));
  createRequest = () => json(request(), 201);
  changeRequest = () => json(request({ status: 'APPROVED' }));
  fetchMock.mockReset().mockImplementation((url, options = {}) => {
    const { pathname } = new URL(url);
    const method = options.method ?? 'GET';
    if (method === 'POST' && pathname === '/borrow-requests') {
      return createRequest(JSON.parse(options.body));
    }
    if (method === 'PATCH') return changeRequest(pathname, JSON.parse(options.body));
    if (pathname === '/users/profile') {
      return json({ id: 'u1', email: 'ada@example.com', name: 'Ada', role });
    }
    if (pathname === '/borrow-requests') return requestsResponse();
    if (pathname === '/bookings') return bookingsResponse();
    if (pathname === '/spaces') return json(spaces);
    return json({ message: 'Not found' }, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('requesting the reading list', () => {
  beforeEach(() => {
    localStorage.setItem('readingList', JSON.stringify([dune, emma]));
  });

  it('asks for every book with the reader’s token, then empties the list', async () => {
    show('/reading-list');
    press('Request to borrow these books');

    expect((await screen.findByRole('status')).textContent).toBe(
      '2 books requested. A librarian will review them.',
    );
    expect(bodies('POST', '/borrow-requests')).toEqual([{ bookId: 'dune' }, { bookId: 'emma' }]);
    expect(calls('POST', '/borrow-requests')[0][1].headers.Authorization).toBe('Bearer a-token');
    expect(screen.getByText(/reading list is empty/)).toBeTruthy();
    expect(screen.getByText('Reading list: 0')).toBeTruthy();
    expect(savedList()).toEqual([]);
  });

  it('keeps a book whose request failed, and says why', async () => {
    createRequest = ({ bookId }) =>
      bookId === 'emma'
        ? json({ message: 'You already have an open request for this book' }, 409)
        : json(request(), 201);
    show('/reading-list');
    press('Request to borrow these books');

    expect(await screen.findByText('1 book requested. A librarian will review it.')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe(
      'You already have an open request for this book',
    );
    expect(screen.getByRole('link', { name: 'Emma' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Dune' })).toBeNull();
    expect(savedList()).toEqual([emma]);
    // Free to try again
    expect(screen.getByRole('button', { name: 'Request to borrow these books' }).disabled).toBe(
      false,
    );
  });

  it('explains when the API cannot be reached, keeping the whole list', async () => {
    createRequest = () => Promise.reject(new TypeError('Failed to fetch'));
    show('/reading-list');
    press('Request to borrow these books');

    expect((await screen.findAllByRole('alert'))[0].textContent).toMatch(/The request failed/);
    expect(savedList()).toEqual([dune, emma]);
  });

  it('says so when the list is empty', () => {
    localStorage.setItem('readingList', '[]');
    show('/reading-list');

    expect(screen.getByText(/reading list is empty/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Request to borrow/ })).toBeNull();
  });

  it('sends a reader without a token to log in', async () => {
    localStorage.removeItem('accessToken');
    show('/reading-list');

    expect(await heading('Log in')).toBeTruthy();
  });

  it('is reached from the navigation bar', async () => {
    show('/login');

    fireEvent.click(screen.getByRole('link', { name: 'Reading list: 2' }));

    expect(await heading('Reading list')).toBeTruthy();
  });
});

describe('admin pages', () => {
  describe('for a patron', () => {
    it.each(['/admin/borrow-requests', '/admin/bookings'])(
      'turn %s away without asking the API for its data',
      async (path) => {
        show(path);

        expect((await screen.findByRole('alert')).textContent).toBe('This page is for librarians.');
        expect(calls('GET', '/borrow-requests')).toHaveLength(0);
        expect(calls('GET', '/bookings')).toHaveLength(0);
        expect(screen.queryByRole('navigation', { name: 'Admin' })).toBeNull();
      },
    );
  });

  it('send a reader without a token to log in', async () => {
    localStorage.removeItem('accessToken');
    show('/admin/bookings');

    expect(await heading('Log in')).toBeTruthy();
  });

  describe('for a librarian', () => {
    beforeEach(() => {
      role = 'LIBRARIAN';
    });

    it('link to both pages from the navigation bar', async () => {
      show('/');

      const admin = await screen.findByRole('navigation', { name: 'Admin' });
      expect(within(admin).getByRole('link', { name: 'Borrow requests' })).toBeTruthy();
      expect(within(admin).getByRole('link', { name: 'Bookings' })).toBeTruthy();
    });

    describe('borrow requests', () => {
      it('shows a skeleton, then the requests waiting for a decision', async () => {
        const held = hold(page([request()]));
        requestsResponse = held.response;
        show('/admin/borrow-requests');

        expect(await screen.findByText('Loading borrow requests…')).toBeTruthy();
        expect(document.querySelectorAll('.skeleton')).toHaveLength(1);
        held.release();

        const row = (await screen.findByRole('row', { name: /Dune/ })).textContent;
        expect(row).toContain('Ada');
        expect(row).toContain('Pending');
        expect(document.querySelectorAll('.skeleton')).toHaveLength(0);
        expect(screen.getByRole('status').textContent).toBe('1 request');
        expect(lastSearch('/borrow-requests')).toBe('?page=1&status=PENDING');
        expect(calls('GET', '/borrow-requests')[0][1].headers.Authorization).toBe('Bearer a-token');
      });

      it('approves a request and loads the queue again', async () => {
        show('/admin/borrow-requests');
        fireEvent.click(await screen.findByRole('button', { name: /Approve/ }));
        // The queue is shorter once the request is approved
        requestsResponse = () => json(page([]));

        expect(await screen.findByText('0 requests')).toBeTruthy();
        expect(bodies('PATCH', '/borrow-requests/r1')).toEqual([{ status: 'APPROVED' }]);
        expect(calls('PATCH', '/borrow-requests/r1')[0][1].headers.Authorization).toBe(
          'Bearer a-token',
        );
        expect(calls('GET', '/borrow-requests')).toHaveLength(2);
        expect(screen.queryByRole('row', { name: /Dune/ })).toBeNull();
      });

      it.each([
        ['PENDING', ['Approve', 'Reject']],
        ['APPROVED', ['Mark returned']],
        ['REJECTED', []],
        ['RETURNED', []],
      ])('offers a %s request %j', async (status, labels) => {
        requestsResponse = () => json(page([request({ status })]));
        show('/admin/borrow-requests');

        const row = await screen.findByRole('row', { name: /Dune/ });
        const offered = within(row)
          .queryAllByRole('button')
          .map((button) => button.textContent.split(':')[0]);
        expect(offered).toEqual(labels);
      });

      it('sends the move for the button pressed', async () => {
        requestsResponse = () => json(page([request({ status: 'APPROVED' })]));
        show('/admin/borrow-requests');
        fireEvent.click(await screen.findByRole('button', { name: /Mark returned/ }));

        await waitFor(() => expect(bodies('PATCH', '/borrow-requests/r1')).toHaveLength(1));
        expect(bodies('PATCH', '/borrow-requests/r1')).toEqual([{ status: 'RETURNED' }]);
      });

      it('says why when the API refuses, keeping the request on screen', async () => {
        changeRequest = () => json({ message: 'No copies of this book are available' }, 409);
        show('/admin/borrow-requests');
        fireEvent.click(await screen.findByRole('button', { name: /Approve/ }));

        expect((await screen.findByRole('alert')).textContent).toBe(
          'No copies of this book are available',
        );
        expect(screen.getByRole('row', { name: /Dune/ })).toBeTruthy();
        expect(screen.getByRole('button', { name: /Approve/ }).disabled).toBe(false);
      });

      it('shows the fine of a returned book to two places, and a dash where there is none', async () => {
        requestsResponse = () =>
          json(
            page([
              request({
                id: 'r1',
                status: 'RETURNED',
                dueDate: '2030-01-10T10:00:00.000Z',
                returnedAt: '2030-01-15T09:00:00.000Z',
                fineAmount: 2.5,
              }),
              request({ id: 'r2', book: emma, status: 'PENDING' }),
            ]),
          );
        show('/admin/borrow-requests');

        expect((await screen.findByRole('row', { name: /Dune/ })).textContent).toContain('2.50');
        expect(screen.getByRole('row', { name: /Emma/ }).textContent).not.toMatch(/\d\.\d\d/);
      });

      it('filters by status, starting again from page 1', async () => {
        requestsResponse = () => json(page([request()], { total: 12, totalPages: 2 }));
        show('/admin/borrow-requests');
        fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
        await screen.findByText('Page 2 of 2');
        expect(lastSearch('/borrow-requests')).toBe('?page=2&status=PENDING');

        fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), {
          target: { value: 'RETURNED' },
        });
        await waitFor(() => expect(lastSearch('/borrow-requests')).toBe('?page=1&status=RETURNED'));

        fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), {
          target: { value: '' },
        });
        await waitFor(() => expect(lastSearch('/borrow-requests')).toBe('?page=1'));
      });

      it('reports a failure and loads again on request', async () => {
        requestsResponse = () => json({}, 500);
        show('/admin/borrow-requests');
        expect((await screen.findByRole('alert')).textContent).toMatch(/could not be loaded/);

        requestsResponse = () => json(page([request()]));
        press('Try again');

        expect(await screen.findByRole('row', { name: /Dune/ })).toBeTruthy();
      });

      it('says so when the API turns the reader away', async () => {
        requestsResponse = () => json({ message: 'Forbidden resource' }, 403);
        show('/admin/borrow-requests');

        expect((await screen.findByRole('alert')).textContent).toMatch(/Only librarians/);
      });
    });

    describe('bookings', () => {
      it('shows a skeleton, then the bookings with the space and who made them', async () => {
        const held = hold(page([booking()]));
        bookingsResponse = held.response;
        show('/admin/bookings');

        expect(await screen.findByText('Loading bookings…')).toBeTruthy();
        expect(document.querySelectorAll('.skeleton')).toHaveLength(1);
        held.release();

        const row = (await screen.findByRole('row', { name: /Study Room A/ })).textContent;
        expect(row).toContain('Ada');
        expect(row).toContain('Confirmed');
        expect(screen.getByRole('status').textContent).toBe('1 booking');
        expect(lastSearch('/bookings')).toBe('?page=1');
        expect(calls('GET', '/bookings')[0][1].headers.Authorization).toBe('Bearer a-token');
      });

      it('filters by space, starting again from page 1', async () => {
        bookingsResponse = () => json(page([booking()], { total: 12, totalPages: 2 }));
        show('/admin/bookings');
        fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
        await screen.findByText('Page 2 of 2');
        expect(lastSearch('/bookings')).toBe('?page=2');
        await screen.findByRole('option', { name: 'Computer Lab' });

        fireEvent.change(screen.getByRole('combobox', { name: 'Space' }), {
          target: { value: 's-b' },
        });

        await waitFor(() => expect(lastSearch('/bookings')).toBe('?page=1&spaceId=s-b'));
      });

      it('says so when there are none', async () => {
        bookingsResponse = () => json(page([]));
        show('/admin/bookings');

        expect(await screen.findByText('0 bookings')).toBeTruthy();
        expect(screen.queryByRole('table')).toBeNull();
      });

      it('reports a failure and loads again on request', async () => {
        bookingsResponse = () => json({}, 500);
        show('/admin/bookings');
        expect((await screen.findByRole('alert')).textContent).toMatch(/could not be loaded/);

        bookingsResponse = () => json(page([booking()]));
        press('Try again');

        expect(await screen.findByRole('row', { name: /Study Room A/ })).toBeTruthy();
      });
    });
  });
});
