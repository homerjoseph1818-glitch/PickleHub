import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute({ role, defaultAdminOnly, children }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (role && user.role !== role) return <Navigate to="/" replace />
  if (defaultAdminOnly && !user.is_default_admin) return <Navigate to="/admin" replace />
  return children
}