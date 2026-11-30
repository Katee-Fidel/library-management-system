import { Link } from 'react-router-dom';

export default function BookCard({ book }) {
  return (
    <li className="card">
      {/* The link is stretched over the whole card in index.css */}
      <Link className="card-title" to={`/books/${encodeURIComponent(book.id)}`}>
        {book.title}
      </Link>
      <p>{book.author}</p>
      <p className="card-genre">{book.genre.name}</p>
    </li>
  );
}
