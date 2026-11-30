// The API does the sorting, so the order holds across pages
export default function SortControl({ value, onChange }) {
  return (
    <label className="field">
      Sort by
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="title">Title</option>
        <option value="author">Author</option>
      </select>
    </label>
  );
}
