import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import AdminLayout from './components/AdminLayout'
import CustomerLayout from './components/CustomerLayout'
import Login from './pages/Login'
import Register from './pages/Register'
import AdminDashboard from './pages/AdminDashboard'
import Courts from './pages/admin/Courts'
import Bookings from './pages/admin/Bookings'
import Schedule from './pages/admin/Schedule'
import Pricing from './pages/admin/Pricing'
import Customers from './pages/admin/Customers'
import ActivityLogs from './pages/admin/ActivityLogs'
import AdminManagement from './pages/admin/AdminManagement'
import PaymentSettings from './pages/admin/PaymentSettings'
import Home from './pages/Home'
import CourtBooking from './pages/CourtBooking'
import Booking from './pages/Booking'
import MyBookings from './pages/MyBookings'
import Profile from './pages/Profile'
import Terms from './pages/Terms'
import Reports from './pages/admin/Reports'
import VenueLocation from './pages/admin/VenueLocation'
import ForgotPassword from './pages/ForgotPassword'
import BookingPass from './pages/BookingPass'



function RootRedirect() {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  return <Navigate to={user.role === 'admin' ? '/admin' : '/home'} replace />
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/register-admin" element={<Register admin />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/pass/:referenceNo" element={<BookingPass />} />

      {/* admin */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute role="admin">
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminDashboard />} />
        <Route path="courts" element={<Courts />} />
        <Route path="bookings" element={<Bookings />} />
        <Route path="schedule" element={<Schedule />} />
        <Route path="pricing" element={<Pricing />} />
        <Route path="customers" element={<Customers />} />
        <Route path="logs" element={<ActivityLogs />} />
        <Route path="profile" element={<Profile />} />
        <Route path="reports" element={<Reports />} />
        <Route
          path="admins"
          element={
            <ProtectedRoute defaultAdminOnly>
              <AdminManagement />
            </ProtectedRoute>
          }
        />
        <Route
          path="payment"
          element={
            <ProtectedRoute defaultAdminOnly>
              <PaymentSettings />
            </ProtectedRoute>
          }
        />
        <Route
          path="location"
          element={
            <ProtectedRoute defaultAdminOnly>
              <VenueLocation />
            </ProtectedRoute>
          }
        />
      </Route>

      {/* customer (with sidebar + #B8C49A background) */}
      <Route
        element={
          <ProtectedRoute role="customer">
            <CustomerLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/home" element={<Home />} />
        <Route path="/book" element={<CourtBooking />} />
        <Route path="/book/:courtId" element={<Booking />} />
        <Route path="/reservations" element={<MyBookings key="active" mode="active" />} />
        <Route path="/history" element={<MyBookings key="history" mode="history" />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/terms" element={<Terms />} />
      </Route>
    </Routes>
  )
}

export default App