import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Lock, Mail, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import PasswordInput from '../components/PasswordInput'

const inputWithIcon =
  'w-full rounded-xl pl-11 pr-4 py-2.5 text-base bg-green-900/90 text-white placeholder-green-300/60 border border-green-700/80 focus:outline-none focus:border-green-400 focus:ring-2 focus:ring-green-400/20 transition'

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
    <div className="min-h-dvh flex items-center justify-center p-4 sm:p-6 auth-bg">
      <div className="w-full max-w-4xl bg-green-950/92 backdrop-blur-md rounded-3xl shadow-2xl border border-green-700/60 overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left Branding & Image Panel */}
        <div className="md:col-span-5 bg-green-900/70 border-b md:border-b-0 md:border-r border-green-800/80 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-2xl font-extrabold text-green-400 tracking-tight">
                PickleHub
              </span>
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-green-950 text-green-300 border border-green-700/70">
                Court &amp; Rentals
              </span>
            </div>

            <div className="relative h-36 sm:h-44 rounded-2xl overflow-hidden border border-green-700/60 shadow-inner">
              <img
                src="/bgpicklehub.jpg"
                alt="PickleHub Court"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-green-950/80 via-transparent to-transparent" />
            </div>

            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-green-300">
                Court Reservation Desk
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-white leading-snug mt-1">
                Book your court. Hit the game.
              </h2>
              <p className="text-xs sm:text-sm text-green-200/80 mt-1.5 leading-relaxed">
                Reserve indoor and outdoor pickleball courts, rent paddles, and track your schedule in seconds.
              </p>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-green-300/90 pt-3 border-t border-green-800/80">
            <CheckCircle2 size={14} className="text-green-400 shrink-0" />
            <span>Instant slot locking &amp; digital receipts</span>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="md:col-span-7 p-6 sm:p-9 flex flex-col justify-center">
          <div className="mb-5">
            <p className="text-xs font-bold uppercase tracking-widest text-green-400">
              Player &amp; Staff Access
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-0.5">
              Sign in
            </h1>
            <p className="text-green-200/80 text-sm mt-1">
              Sign in using your registered email and password.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="bg-red-500/20 text-red-200 text-sm p-3 rounded-xl border border-red-400/40">
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-green-300">
                Email Address *
              </label>
              <div className="relative">
                <Mail
                  size={17}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-green-400/80 pointer-events-none"
                />
                <input
                  name="email"
                  type="email"
                  placeholder="you@gmail.com"
                  required
                  value={form.email}
                  onChange={handleChange}
                  className={inputWithIcon}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold uppercase tracking-wider text-green-300">
                  Password *
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-green-400 hover:text-green-300 hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock
                  size={17}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-green-400/80 pointer-events-none z-10"
                />
                <PasswordInput
                  name="password"
                  placeholder="Enter your password"
                  required
                  value={form.password}
                  onChange={handleChange}
                  className={inputWithIcon}
                />
              </div>
            </div>

            <button
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 bg-green-500 hover:bg-green-400 text-green-950 font-bold text-base rounded-xl py-2.5 transition shadow-lg shadow-green-950/50 disabled:opacity-50 cursor-pointer"
            >
              {loading ? 'Signing in...' : 'Sign In'}
              {!loading && <ArrowRight size={18} />}
            </button>
          </form>

          {/* Footer Links */}
          <div className="mt-6 pt-4 border-t border-green-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-green-200">
              No account?{' '}
              <Link to="/register" className="text-green-400 font-semibold hover:underline">
                Create player account
              </Link>
            </p>

            <Link
              to="/register-admin"
              className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-green-300 hover:text-white bg-green-900/70 hover:bg-green-900 border border-green-800 rounded-full px-3.5 py-1.5 transition self-start sm:self-auto"
            >
              <ShieldCheck size={14} className="text-green-400" />
              Staff / Admin Sign Up
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}