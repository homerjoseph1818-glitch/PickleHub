import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api from '../services/api'
import PasswordInput from '../components/PasswordInput'
import PasswordRules from '../components/PasswordRules'
import { validatePassword } from '../utils/password'

export default function Register({ admin = false }) {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    full_name: '', email: '', contact_number: '', password: '',
  })
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

  const handleChange = (e) =>
    setForm({ ...form, [e.target.name]: e.target.value })

  const weak = !!validatePassword(form.password)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    const problem = validatePassword(form.password)
    if (problem) {
      setError(problem)
      return
    }

    setLoading(true)
    try {
      const { data } = await api.post(
        admin ? '/auth/register-admin' : '/auth/register', form
      )
      setSuccess(data.message)
      setTimeout(() => navigate('/login'), 2000)
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot connect to server')
    } finally {
      setLoading(false)
    }
  }

  const inputClass =
    'w-full rounded p-2.5 text-base bg-green-900 text-white placeholder-green-300 border border-green-700 focus:outline-none focus:border-green-400'

  return (
    <div className="min-h-dvh flex items-center justify-center p-4 auth-bg">
      <form
        onSubmit={handleSubmit}
        className="bg-green-950/90 backdrop-blur p-6 sm:p-8 rounded-xl shadow-2xl w-full max-w-sm space-y-4 border border-green-800"
      >
        <h1 className="text-3xl font-bold text-green-400 text-center">PickleHub</h1>
        <p className="text-center text-green-200 text-sm">
          {admin ? 'Request admin access' : 'Create your account'}
        </p>

        {error && (
          <p className="bg-red-500/20 text-red-200 text-sm p-2 rounded border border-red-400/40">
            {error}
          </p>
        )}
        {success && (
          <p className="bg-green-500/20 text-green-200 text-sm p-2 rounded border border-green-400/40">
            {success}
          </p>
        )}

        <input name="full_name" placeholder="Full name" required
          value={form.full_name} onChange={handleChange} className={inputClass} />
        <input name="email" type="email" placeholder="Email" required
          value={form.email} onChange={handleChange} className={inputClass} />
        <input name="contact_number" placeholder="Contact number"
          value={form.contact_number} onChange={handleChange} className={inputClass} />

        <div>
          <PasswordInput
            name="password"
            placeholder="Password"
            required
            autoComplete="new-password"
            value={form.password}
            onChange={handleChange}
            className={inputClass}
          />
          <PasswordRules password={form.password} />
        </div>

        <button disabled={loading || weak}
          className="w-full bg-green-500 text-green-950 font-semibold rounded p-2 hover:bg-green-400 disabled:opacity-50 disabled:cursor-not-allowed">
          {loading ? 'Submitting...' : 'Sign Up'}
        </button>

        <p className="text-sm text-center text-green-200">
          Already have an account? <Link to="/login" className="text-green-400 hover:underline">Sign in</Link>
        </p>
      </form>
    </div>
  )
}