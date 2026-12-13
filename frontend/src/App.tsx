import { Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { RequireAdmin, RequireAuth } from './auth/guards';
import { AppShell } from './components/AppShell';
import AdminBookingsPage from './pages/AdminBookingsPage';
import AdminPage from './pages/AdminPage';
import AuthPage from './pages/AuthPage';
import StaffLoginPage from './pages/StaffLoginPage';
import BookingsPage from './pages/BookingsPage';
import EventPage from './pages/EventPage';
import EventsPage from './pages/EventsPage';
import NotFoundPage from './pages/NotFoundPage';

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/login/staff" element={<StaffLoginPage />} />
        <Route element={<RequireAuth />}>
          <Route element={<AppShell />}>
            <Route index element={<EventsPage />} />
            <Route path="events/:id" element={<EventPage />} />
            <Route path="bookings" element={<BookingsPage />} />
            <Route element={<RequireAdmin />}>
              <Route path="admin" element={<AdminPage />} />
              <Route path="admin/bookings" element={<AdminBookingsPage />} />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AuthProvider>
  );
}
