import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import SearchBar from './SearchBar.jsx';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const type = (value) => fireEvent.change(screen.getByRole('searchbox'), { target: { value } });
const wait = (ms) => act(() => vi.advanceTimersByTime(ms));

it('calls onSearch only after typing pauses, with the last value, trimmed', () => {
  const onSearch = vi.fn();
  render(<SearchBar onSearch={onSearch} />);

  type('du');
  wait(200);
  type(' dune ');
  wait(299);
  expect(onSearch).not.toHaveBeenCalled();

  wait(1);
  expect(onSearch.mock.calls).toEqual([['dune']]);
});

it('cancels the pending call when removed', () => {
  const onSearch = vi.fn();
  const { unmount } = render(<SearchBar onSearch={onSearch} />);

  type('dune');
  unmount();
  wait(1000);

  expect(onSearch).not.toHaveBeenCalled();
});
