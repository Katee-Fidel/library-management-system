import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App.jsx';

const genres = [
  { id: 'g-fantasy', name: 'Fantasy' },
  { id: 'g-mystery', name: 'Mystery' },
];
const dune = {
  id: 'dune',
  title: 'Dune',
  author: 'Frank Herbert',
  isbn: null,
  totalCopies: 3,
  genre: genres[0],
};
const bookPage = (books, meta = {}) => ({
  data: books,
  meta: { page: 1, limit: 10, total: books.length, totalPages: 1, ...meta },
});

const json = (body, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });

let books;
const fetchMock = vi.fn();
const requested = () => fetchMock.mock.calls.map(([url]) => new URL(url));
const lastBooksQuery = () =>
  requested()
    .filter((url) => url.pathname === '/books')
    .at(-1).search;

const dropdown = (name) => screen.getByRole('combobox', { name });
const skeletons = () => document.querySelectorAll('.skeleton').length;

const show = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

beforeEach(() => {
  books = () => json(bookPage([dune]));
  fetchMock.mockReset().mockImplementation((url) => {
    const { pathname } = new URL(url);
    if (pathname === '/genres') return json(genres);
    if (pathname === '/books') return books();
    if (pathname === '/books/dune') return json(dune);
    return json({ message: 'Book not found' }, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('home page', () => {
  it('shows skeleton cards, then the books, with search, genre and sort controls', async () => {
    show('/');

    expect(screen.getByText('Loading books…')).toBeTruthy();
    expect(skeletons()).toBeGreaterThan(0);
    expect(await screen.findByRole('link', { name: 'Dune' })).toBeTruthy();
    expect(skeletons()).toBe(0);
    expect(screen.getByRole('searchbox', { name: 'Search' })).toBeTruthy();
    expect(dropdown(/Sort by/).value).toBe('title');
    expect(await screen.findByRole('option', { name: 'Mystery' })).toBeTruthy();
    expect(lastBooksQuery()).toBe('?page=1&sortBy=title');
  });

  it('sends the chosen genre and the typed search to GET /books', async () => {
    show('/');
    await screen.findByRole('option', { name: 'Mystery' });

    fireEvent.change(dropdown(/Genre/), { target: { value: 'g-mystery' } });
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'dune' } });

    await waitFor(() => expect(lastBooksQuery()).toBe('?page=1&sortBy=title&genreId=g-mystery&search=dune'));
  });

  it('stays on the chosen page, and returns to page 1 when a filter changes', async () => {
    books = () => json(bookPage([dune], { total: 16, totalPages: 2 }));
    show('/');

    fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 2 of 2')).toBeTruthy();
    // Longer than the search delay: the search box must not reset the page by itself
    await new Promise((done) => setTimeout(done, 450));
    expect(lastBooksQuery()).toBe('?page=2&sortBy=title');

    fireEvent.change(dropdown(/Genre/), { target: { value: 'g-fantasy' } });
    await waitFor(() => expect(lastBooksQuery()).toBe('?page=1&sortBy=title&genreId=g-fantasy'));
  });

  it('asks the API to sort by author, starting again from page 1', async () => {
    books = () => json(bookPage([dune], { total: 16, totalPages: 2 }));
    show('/');
    fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 2 of 2')).toBeTruthy();

    fireEvent.change(dropdown(/Sort by/), { target: { value: 'author' } });

    await waitFor(() => expect(lastBooksQuery()).toBe('?page=1&sortBy=author'));
  });

  it('says so when nothing matches', async () => {
    books = () => json(bookPage([], { totalPages: 0 }));
    show('/');

    expect(await screen.findByText(/No books match/)).toBeTruthy();
  });

  it('reports a failure and loads again on request', async () => {
    books = () => json({}, 500);
    show('/');
    expect(await screen.findByRole('alert')).toBeTruthy();

    books = () => json(bookPage([dune]));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('link', { name: 'Dune' })).toBeTruthy();
  });
});

describe('book page', () => {
  it('fetches the book named in the address', async () => {
    show('/books/dune');
    expect(screen.getByText('Loading book…')).toBeTruthy();
    expect(skeletons()).toBe(1);

    expect(await screen.findByRole('heading', { name: 'Dune' })).toBeTruthy();
    expect(screen.getByText('Not recorded')).toBeTruthy();
    expect(requested().map((url) => url.pathname)).toContain('/books/dune');
  });

  it('is reached from a card', async () => {
    show('/');

    fireEvent.click(await screen.findByRole('link', { name: 'Dune' }));

    expect(await screen.findByRole('heading', { name: 'Dune' })).toBeTruthy();
  });

  it('explains when the book does not exist', async () => {
    show('/books/missing');

    expect(await screen.findByText(/not in the catalog/)).toBeTruthy();
  });
});
