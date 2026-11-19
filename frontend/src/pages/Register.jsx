import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Lock, Mail, Phone, ShieldCheck, User } from 'lucide-react'
import api from '../services/api'
import PasswordInput from '../components/PasswordInput'
import PasswordRules from '../components/PasswordRules'
import { validatePassword } from '../utils/password'

const inputWithIcon =
  'w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm sm:text-base bg-green-900/90 text-white placeholder-green-300/60 border border-green-700/80 focus:outline-none focus:border-green-400 focus:ring-2 focus:ring-green-400/20 transition'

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
        admin ? '/auth/register-admin' : '/auth/register',
        form
      )
      setSuccess(data.message)
      setTimeout(() => navigate('/login'), 2200)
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
        <div className="md:col-span-5 bg-green-900/70 border-b md:border-b-0 md:border-r border-green-800/80 p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-2xl font-extrabold text-green-400 tracking-tight">
                PickleHub
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-green-950 text-green-300 border border-green-700/70">
                {admin ? (
                  <>
                    <ShieldCheck size={12} className="text-green-400" />
                    Staff Portal
                  </>
                ) : (
                  'Player Portal'
                )}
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
                {admin ? 'Club Management Access' : 'Join the Club'}
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-white leading-snug mt-1">
                {admin
                  ? 'Manage courts, schedules, and bookings.'
                  : 'Create your account and reserve anytime.'}
              </h2>
              <p className="text-xs sm:text-sm text-green-200/80 mt-1.5 leading-relaxed">
                {admin
                  ? 'Staff and admin registrations are reviewed by the Head Admin before activation.'
                  : 'Use a valid Gmail address so you can receive booking confirmations and password recovery codes.'}
              </p>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-green-300/90 pt-3 border-t border-green-800/80">
            <CheckCircle2 size={14} className="text-green-400 shrink-0" />
            <span>
              {admin ? 'Protected role-based admin dashboard' : 'Fast booking with GCash or Cash'}
            </span>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
          <div className="mb-4">
            <p className="text-xs font-bold uppercase tracking-widest text-green-400">
              {admin ? 'Staff / Admin Registration' : 'Player Registration'}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-0.5">
              {admin ? 'Create admin account' : 'Create account'}
            </h1>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {error && (
              <div className="bg-red-500/20 text-red-200 text-sm p-2.5 rounded-xl border border-red-400/40">
                {error}
              </div>
            )}
            {success && (
              <div className="bg-green-500/20 text-green-200 text-sm p-2.5 rounded-xl border border-green-400/40">
                {success}
              </div>
            )}

            {/* 2-Column Row for Name & Contact */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-green-300">
                  Full Name *
                </label>
                <div className="relative">
                  <User
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-green-400/80 pointer-events-none"
                  />
                  <input
                    name="full_name"
                    placeholder="Juan Dela Cruz"
                    required
                    value={form.full_name}
                    onChange={handleChange}
                    className={inputWithIcon}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-green-300">
                  Contact Number
                </label>
                <div className="relative">
                  <Phone
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-green-400/80 pointer-events-none"
                  />
                  <input
                    name="contact_number"
                    placeholder="09XX XXX XXXX"
                    value={form.contact_number}
                    onChange={handleChange}
                    className={inputWithIcon}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-green-300">
                Email Address *
              </label>
              <div className="relative">
                <Mail
                  size={16}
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

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-green-300">
                Password *
              </label>
              <div className="relative">
                <Lock
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-green-400/80 pointer-events-none z-10"
                />
                <PasswordInput
                  name="password"
                  placeholder="Create a strong password"
                  required
                  autoComplete="new-password"
                  value={form.password}
                  onChange={handleChange}
                  className={inputWithIcon}
                />
              </div>
              <PasswordRules password={form.password} />
            </div>

            <button
              disabled={loading || weak}
              className="w-full inline-flex items-center justify-center gap-2 bg-green-500 hover:bg-green-400 text-green-950 font-bold text-base rounded-xl py-2.5 transition shadow-lg shadow-green-950/50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {loading
                ? 'Submitting...'
                : admin
                ? 'Submit Admin Registration'
                : 'Create Account'}
              {!loading && <ArrowRight size={18} />}
            </button>
          </form>

          {/* Footer Links */}
          <div className="mt-5 pt-3.5 border-t border-green-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
            <p className="text-green-200">
              Already have an account?{' '}
              <Link to="/login" className="text-green-400 font-semibold hover:underline">
                Sign in
              </Link>
            </p>
            {admin ? (
              <Link to="/register" className="text-green-300 hover:text-white hover:underline">
                Switch to Player Sign Up →
              </Link>
            ) : (
              <Link to="/register-admin" className="text-green-300 hover:text-white hover:underline">
                Staff / Admin Sign Up →
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}