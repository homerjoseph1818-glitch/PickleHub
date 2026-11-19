import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react'
import api from '../services/api'
import PasswordInput from '../components/PasswordInput'
import PasswordRules from '../components/PasswordRules'
import { validatePassword } from '../utils/password'

const inputWithIcon =
  'w-full rounded-xl pl-10 pr-3.5 py-2.5 text-sm sm:text-base bg-green-900/90 text-white placeholder-green-300/60 border border-green-700/80 focus:outline-none focus:border-green-400 focus:ring-2 focus:ring-green-400/20 transition'
const primaryBtn =
  'w-full inline-flex items-center justify-center gap-2 bg-green-500 hover:bg-green-400 text-green-950 font-bold text-base rounded-xl py-2.5 transition shadow-lg shadow-green-950/50 disabled:opacity-50 cursor-pointer'

export default function ForgotPassword() {
  const navigate = useNavigate()
  const [step, setStep] = useState(1)
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [info, setInfo] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const sendOtp = async (e) => {
    e.preventDefault()
    setError('')
    setInfo('')
    setLoading(true)
    try {
      const { data } = await api.post('/auth/forgot-password', { email })
      setInfo(data.message)
      setStep(2)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send verification code')
    } finally {
      setLoading(false)
    }
  }

  const handleReset = async (e) => {
    e.preventDefault()
    setError('')
    const pwError = validatePassword(password)
    if (pwError) {
      setError(pwError)
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setLoading(true)
    try {
      const { data } = await api.post('/auth/reset-password', { email, otp, password })
      alert(data.message)
      navigate('/login')
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reset password')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-dvh flex items-center justify-center p-4 sm:p-6 auth-bg">
      <div className="w-full max-w-4xl bg-green-950/92 backdrop-blur-md rounded-3xl shadow-2xl border border-green-700/60 overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left Panel */}
        <div className="md:col-span-5 bg-green-900/70 border-b md:border-b-0 md:border-r border-green-800/80 p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-2xl font-extrabold text-green-400 tracking-tight">
                PickleHub
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-green-950 text-green-300 border border-green-700/70">
                <KeyRound size={12} className="text-green-400" />
                Recovery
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
                Account Security
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-white leading-snug mt-1">
                Recover access in two quick steps.
              </h2>
              <p className="text-xs sm:text-sm text-green-200/80 mt-1.5 leading-relaxed">
                We’ll send a 6-digit one-time verification code to your registered Gmail inbox, valid for 10 minutes.
              </p>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-green-300/90 pt-3 border-t border-green-800/80">
            <ShieldCheck size={14} className="text-green-400 shrink-0" />
            <span>Encrypted password reset via Gmail OTP</span>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
          <div className="mb-4">
            <p className="text-xs font-bold uppercase tracking-widest text-green-400">
              {step === 1 ? 'Step 1 of 2 · Verify Email' : 'Step 2 of 2 · New Password'}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-0.5">
              {step === 1 ? 'Forgot password' : 'Reset password'}
            </h1>
            <p className="text-green-200/80 text-sm mt-1">
              {step === 1
                ? 'Enter your registered Gmail address below.'
                : `Enter the 6-digit code sent to ${email}`}
            </p>
          </div>

          {step === 1 ? (
            <form onSubmit={sendOtp} className="space-y-4">
              {error && (
                <div className="bg-red-500/20 text-red-200 text-sm p-2.5 rounded-xl border border-red-400/40">
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-green-300">
                  Registered Email *
                </label>
                <div className="relative">
                  <Mail
                    size={17}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-green-400/80 pointer-events-none"
                  />
                  <input
                    type="email"
                    placeholder="you@gmail.com"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputWithIcon}
                  />
                </div>
              </div>

              <button disabled={loading} className={primaryBtn}>
                {loading ? 'Sending code...' : 'Send Verification Code'}
                {!loading && <ArrowRight size={18} />}
              </button>

              <div className="pt-4 border-t border-green-800/70">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 text-sm text-green-300 hover:text-white transition"
                >
                  <ArrowLeft size={15} />
                  Back to Sign In
                </Link>
              </div>
            </form>
          ) : (
            <form onSubmit={handleReset} className="space-y-3.5">
              {info && (
                <div className="bg-green-500/20 text-green-200 text-xs p-2.5 rounded-xl border border-green-400/40">
                  {info}
                </div>
              )}
              {error && (
                <div className="bg-red-500/20 text-red-200 text-sm p-2.5 rounded-xl border border-red-400/40">
                  {error}
                </div>
              )}

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-green-300">
                  6-Digit Verification Code *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  className="w-full rounded-xl px-4 py-2 bg-green-900/90 text-white placeholder-green-300/40 border border-green-700/80 focus:outline-none focus:border-green-400 font-mono text-center text-xl font-bold tracking-[0.5em]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-green-300">
                    New Password *
                  </label>
                  <div className="relative">
                    <Lock
                      size={16}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-green-400/80 pointer-events-none z-10"
                    />
                    <PasswordInput
                      placeholder="New password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={inputWithIcon}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-green-300">
                    Confirm Password *
                  </label>
                  <div className="relative">
                    <Lock
                      size={16}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-green-400/80 pointer-events-none z-10"
                    />
                    <PasswordInput
                      placeholder="Re-enter password"
                      required
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      className={inputWithIcon}
                    />
                  </div>
                </div>
              </div>

              <PasswordRules password={password} />

              <button disabled={loading} className={primaryBtn}>
                {loading ? 'Updating password...' : 'Reset Password'}
                {!loading && <ArrowRight size={18} />}
              </button>

              <div className="pt-3 border-t border-green-800/70 flex items-center justify-between text-xs text-green-300">
                <button
                  type="button"
                  onClick={() => {
                    setStep(1)
                    setError('')
                  }}
                  className="hover:text-white hover:underline cursor-pointer"
                >
                  ← Change email
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={sendOtp}
                  className="text-green-400 font-semibold hover:underline disabled:opacity-50 cursor-pointer"
                >
                  Resend code
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}