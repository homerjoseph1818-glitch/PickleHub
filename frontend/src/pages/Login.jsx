import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleChange = (e) =>
    setForm({ ...form, [e.target.name]: e.target.value })

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const user = await login(form.email, form.password)
      navigate(user.role === 'admin' ? '/admin' : '/home')
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot connect to server')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-dvh flex items-center justify-center p-4 auth-bg">
      <form
        onSubmit={handleSubmit}
        className="bg-green-950/90 backdrop-blur p-6 sm:p-8 rounded-xl shadow-2xl w-full max-w-sm space-y-4 border border-green-800"
      >
        <h1 className="text-3xl font-bold text-green-400 text-center">PickleHub</h1>
        <p className="text-center text-green-200 text-sm">Sign in to your account</p>

        {error && (
          <p className="bg-red-500/20 text-red-200 text-sm p-2 rounded border border-red-400/40">
            {error}
          </p>
        )}

        <input name="email" type="email" placeholder="Email" required
          value={form.email} onChange={handleChange}
          className="w-full rounded p-2.5 text-base bg-green-900 text-white placeholder-green-300 border border-green-700 focus:outline-none focus:border-green-400" />
        <input name="password" type="password" placeholder="Password" required
          value={form.password} onChange={handleChange}
          className="w-full rounded p-2.5 text-base bg-green-900 text-white placeholder-green-300 border border-green-700 focus:outline-none focus:border-green-400" />

        <button disabled={loading}
          className="w-full bg-green-500 text-green-950 font-semibold rounded p-2 hover:bg-green-400 disabled:opacity-50">
          {loading ? 'Signing in...' : 'Sign In'}
        </button>

        <p className="text-sm text-center text-green-200">
          No account? <Link to="/register" className="text-green-400 hover:underline">Sign up</Link>
        </p>
        <p className="text-sm text-center">
          <Link to="/register-admin" className="text-green-300 hover:underline">Request admin access</Link>
        </p>
      </form>
    </div>
  )
}