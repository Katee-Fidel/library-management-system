import { useCallback, useState } from 'react';
import BookGrid from '../components/BookGrid.jsx';
import GenreFilter from '../components/GenreFilter.jsx';
import SearchBar from '../components/SearchBar.jsx';
import SortControl from '../components/SortControl.jsx';

export default function HomePage() {
  // Shared by the search box, the genre filter, the sort control and the grid
  const [filters, setFilters] = useState({ search: '', genreId: '', sortBy: 'title', page: 1 });

  // Stable between renders, and does nothing when the term is unchanged, so that
  // SearchBar's timer neither restarts nor sends the reader back to page 1
  const handleSearch = useCallback((search) => {
    setFilters((current) =>
      current.search === search ? current : { ...current, search, page: 1 },
    );
  }, []);

  return (
    <>
      <h1>Library catalog</h1>
      <div className="filters">
        <SearchBar onSearch={handleSearch} />
        <GenreFilter
          value={filters.genreId}
          onChange={(genreId) => setFilters((current) => ({ ...current, genreId, page: 1 }))}
        />
        <SortControl
          value={filters.sortBy}
          onChange={(sortBy) => setFilters((current) => ({ ...current, sortBy, page: 1 }))}
        />
      </div>
      <BookGrid
        search={filters.search}
        genreId={filters.genreId}
        sortBy={filters.sortBy}
        page={filters.page}
        onPageChange={(page) => setFilters((current) => ({ ...current, page }))}
      />
    </>
  );
}
