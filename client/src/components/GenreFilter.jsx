import { useFetch } from '../useFetch.js';

export default function GenreFilter({ value, onChange }) {
  const { data: genres, error, retry } = useFetch('/genres');

  return (
    <div className="genre-filter">
      <label className="field">
        Genre
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">All genres</option>
          {genres?.map((genre) => (
            <option key={genre.id} value={genre.id}>
              {genre.name}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <button type="button" onClick={retry}>
          Reload genres
        </button>
      )}
    </div>
  );
}
