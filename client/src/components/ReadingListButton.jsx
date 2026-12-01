import { useReadingList } from '../context/ReadingListContext.jsx';

export default function ReadingListButton({ book }) {
  const { books, dispatch } = useReadingList();
  const listed = books.some((saved) => saved.id === book.id);

  const toggle = () =>
    dispatch(
      listed
        ? { type: 'REMOVE_BOOK', id: book.id }
        : { type: 'ADD_BOOK', book: { id: book.id, title: book.title, author: book.author } },
    );

  return (
    <button type="button" className="reading-list-button" onClick={toggle}>
      {listed ? 'Remove from reading list' : 'Add to reading list'}
      {/* Tells screen reader users which of the cards' buttons this is */}
      <span className="visually-hidden">: {book.title}</span>
    </button>
  );
}
