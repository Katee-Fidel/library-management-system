import { createContext, useContext, useEffect, useReducer } from 'react';

const STORAGE_KEY = 'readingList';

const ReadingListContext = createContext(null);

function readingListReducer(books, action) {
  switch (action.type) {
    case 'ADD_BOOK':
      return books.some((book) => book.id === action.book.id) ? books : [...books, action.book];
    case 'REMOVE_BOOK':
      return books.filter((book) => book.id !== action.id);
    case 'CLEAR_LIST':
      return [];
    default:
      throw new Error(`Unknown reading list action: ${action.type}`);
  }
}

// A missing, unreadable or hand-edited value starts an empty list rather than breaking the page
function restoreBooks() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved.filter((book) => typeof book?.id === 'string') : [];
  } catch {
    return [];
  }
}

export function ReadingListProvider({ children }) {
  const [books, dispatch] = useReducer(readingListReducer, undefined, restoreBooks);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(books));
  }, [books]);

  return (
    <ReadingListContext.Provider value={{ books, dispatch }}>
      {children}
    </ReadingListContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useReadingList() {
  const context = useContext(ReadingListContext);
  if (!context) {
    throw new Error('useReadingList must be used inside ReadingListProvider');
  }
  return context;
}
