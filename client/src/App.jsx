import { Route, Routes } from 'react-router-dom';
import LibrarianRoute from './components/LibrarianRoute.jsx';
import Navbar from './components/Navbar.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { ProfileProvider } from './context/ProfileContext.jsx';
import { ReadingListProvider } from './context/ReadingListContext.jsx';
import AdminBookingsPage from './pages/AdminBookingsPage.jsx';
import AdminBorrowRequestsPage from './pages/AdminBorrowRequestsPage.jsx';
import BookDetail from './pages/BookDetail.jsx';
import HomePage from './pages/HomePage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import ReadingListPage from './pages/ReadingListPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import SpaceBookingPage from './pages/SpaceBookingPage.jsx';

const signedIn = (page) => <ProtectedRoute>{page}</ProtectedRoute>;
const librariansOnly = (page) => signedIn(<LibrarianRoute>{page}</LibrarianRoute>);

export default function App() {
  return (
    <ReadingListProvider>
      <ProfileProvider>
        <Navbar />
        <main className="page">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/books/:id" element={<BookDetail />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/reading-list" element={signedIn(<ReadingListPage />)} />
            <Route path="/spaces" element={signedIn(<SpaceBookingPage />)} />
            <Route
              path="/admin/borrow-requests"
              element={librariansOnly(<AdminBorrowRequestsPage />)}
            />
            <Route path="/admin/bookings" element={librariansOnly(<AdminBookingsPage />)} />
          </Routes>
        </main>
      </ProfileProvider>
    </ReadingListProvider>
  );
}
