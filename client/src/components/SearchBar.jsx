import { useEffect, useState } from 'react';

export default function SearchBar({ onSearch, delay = 300 }) {
  const [value, setValue] = useState('');

  // Wait for a pause in typing. Each keystroke runs the cleanup, which cancels the
  // previous timer, so only the last value is sent.
  useEffect(() => {
    const timer = setTimeout(() => onSearch(value.trim()), delay);
    return () => clearTimeout(timer);
  }, [value, delay, onSearch]);

  return (
    <label className="field field-search">
      Search
      <input
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Title or author"
      />
    </label>
  );
}
