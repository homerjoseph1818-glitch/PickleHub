import { useEffect, useState } from 'react'
import api from '../services/api'
import PasswordInput from '../components/PasswordInput'
import PasswordRules from '../components/PasswordRules'
import { validatePassword } from '../utils/password'
import { useAuth } from '../context/AuthContext'
import {
  User,
  Lock,
  Camera,
  Trash2,
  Mail,
  Phone,
  Calendar,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Upload,
} from 'lucide-react'
import { getImageUrl } from '../utils/imageUrl' // o '../../utils/imageUrl' depende sa folder depth

const inputClass =
  'w-full rounded-xl px-4 py-2.5 text-sm bg-green-950/75 text-white placeholder-green-400/50 border border-green-700/70 hover:border-green-500/80 focus:bg-green-950 focus:outline-none focus:ring-2 focus:ring-emerald-400/80 focus:border-transparent transition-all duration-200'

const roleLabel = (p) =>
  p.role === 'admin' ? (p.is_default_admin ? 'Default Admin' : 'Admin') : 'Customer'

export default function Profile() {
  const { updateUser } = useAuth()

  const [profile, setProfile] = useState(null)
  const [form, setForm] = useState({ full_name: '', contact_number: '' })
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [removePic, setRemovePic] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')

  const [pw, setPw] = useState({ current: '', next: '', confirm: '' })
  const [pwSaving, setPwSaving] = useState(false)
  const [pwError, setPwError] = useState('')
  const [pwMsg, setPwMsg] = useState('')

  const load = async () => {
    try {
      const { data } = await api.get('/profile')
      setProfile(data)
      setForm({ full_name: data.full_name, contact_number: data.contact_number || '' })
      updateUser({ full_name: data.full_name, profile_picture: data.profile_picture })
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load profile')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleFile = (e) => {
    const f = e.target.files[0]
    if (!f) return
    if (f.size > 2 * 1024 * 1024) {
      setError('Photo must be 2MB or less')
      return
    }
    setError('')
    setFile(f)
    setPreview(URL.createObjectURL(f))
    setRemovePic(false)
  }

  const clearPhoto = () => {
    setFile(null)
    setPreview(null)
    setRemovePic(true)
  }

  const saveProfile = async (e) => {
    e.preventDefault()
    setError('')
    setMsg('')
    setSaving(true)

    const body = new FormData()
    body.append('full_name', form.full_name)
    body.append('contact_number', form.contact_number)
    body.append('remove_picture', String(removePic))
    if (file) body.append('picture', file)

    try {
      const { data } = await api.put('/profile', body)
      updateUser(data.user)
      setMsg(data.message)
      setTimeout(() => setMsg(''), 3000)
      setFile(null)
      setPreview(null)
      setRemovePic(false)
      await load()
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save profile')
    } finally {
      setSaving(false)
    }
  }

  const savePassword = async (e) => {
    e.preventDefault()
    setPwError('')
    setPwMsg('')
    const problem = validatePassword(pw.next)
    if (problem) {
      setPwError(problem)
      return
    }
    if (pw.next !== pw.confirm) {
      setPwError('New passwords do not match')
      return
    }
    setPwSaving(true)
    try {
      const { data } = await api.put('/profile/password', {
        current_password: pw.current,
        new_password: pw.next,
      })
      setPwMsg(data.message)
      setPw({ current: '', next: '', confirm: '' })
      setTimeout(() => setPwMsg(''), 3000)
    } catch (err) {
      setPwError(err.response?.data?.message || 'Failed to change password')
    } finally {
      setPwSaving(false)
    }
  }

  const shownPhoto =
    preview || (!removePic && profile?.profile_picture ? getImageUrl(profile.profile_picture) : null)

  const hasProfileChanges =
    profile &&
    (form.full_name !== profile.full_name ||
      form.contact_number !== (profile.contact_number || '') ||
      Boolean(file) ||
      (removePic && Boolean(profile.profile_picture)))

  const hasPasswordInput = Boolean(pw.current || pw.next || pw.confirm)

  if (loading) {
    return (
      <div className="w-full min-h-screen space-y-6 pb-12 animate-pulse">
        <div className="space-y-2">
          <div className="h-6 w-32 rounded-full bg-green-900/15" />
          <div className="h-8 w-48 rounded-lg bg-green-900/20" />
          <div className="h-4 w-80 rounded-md bg-green-900/10" />
        </div>
        <div className="w-full rounded-2xl bg-green-900/95 border border-green-800 overflow-hidden shadow-lg">
          <div className="h-24 bg-green-950/70" />
          <div className="px-6 sm:px-8 pb-6 -mt-12 flex items-center gap-5">
            <div className="h-24 w-24 rounded-2xl bg-green-950 border-4 border-green-900" />
            <div className="space-y-2 pt-8">
              <div className="h-6 w-48 rounded-md bg-green-800" />
              <div className="h-4 w-64 rounded-md bg-green-800/60" />
            </div>
          </div>
        </div>
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-[420px] rounded-2xl bg-green-900/95 border border-green-800" />
          <div className="lg:col-span-5 h-[420px] rounded-2xl bg-green-900/95 border border-green-800" />
        </div>
      </div>
    )
  }

  return (
    <div className="w-full min-h-screen space-y-6 pb-12">
      {/* Page Header */}
      <div className="w-full flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-green-900 bg-green-900/10 border border-green-900/20 px-3 py-1 rounded-full mb-2">
            Account Settings
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-green-950">
            My Profile
          </h1>
          <p className="text-green-950/70 text-sm mt-0.5">
            Manage your account details, profile picture, and security settings.
          </p>
        </div>

        {hasProfileChanges && (
          <div className="inline-flex items-center gap-2 self-start sm:self-end text-xs font-semibold text-amber-950 bg-amber-100 border border-amber-300 px-3.5 py-1.5 rounded-full shadow-sm">
            <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
            Unsaved profile changes
          </div>
        )}
      </div>

      {profile && (
        <div className="w-full space-y-6">
          {/* Streamlined Profile Header Banner Card */}
          <div className="w-full bg-green-900 rounded-2xl shadow-lg border border-green-800/90 ring-1 ring-white/5 overflow-hidden text-white">
            {/* Compact Decorative Cover Strip */}
            <div className="h-24 bg-gradient-to-r from-green-950 via-green-950/95 to-emerald-950 relative overflow-hidden px-6 sm:px-8 pt-4">
              <div className="pointer-events-none absolute -top-12 right-12 h-44 w-44 rounded-full bg-emerald-400/10 blur-2xl" />
              <div
                className="pointer-events-none absolute inset-0 opacity-[0.07]"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.85) 1px, transparent 0)',
                  backgroundSize: '18px 18px',
                }}
              />

              <div className="relative flex justify-end">
                <span className="inline-flex items-center gap-2 bg-green-900/90 backdrop-blur-md px-3.5 py-1 rounded-full text-emerald-200 text-xs font-semibold border border-green-700/80 shadow-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <ShieldCheck size={14} className="text-emerald-300" />
                  {roleLabel(profile)}
                </span>
              </div>
            </div>

            {/* Profile Identity & Photo Controls Row */}
            <div className="px-6 sm:px-8 pb-6 relative flex flex-col md:flex-row md:items-end justify-between -mt-12 gap-5">
              <div className="flex flex-col sm:flex-row sm:items-end gap-5">
                {/* Avatar with Hover Trigger */}
                <label
                  htmlFor="photo-input"
                  className="relative group cursor-pointer shrink-0 w-fit"
                  title="Change profile picture"
                >
                  <div className="h-24 w-24 shrink-0 rounded-2xl overflow-hidden bg-green-950 text-green-100 text-3xl font-bold flex items-center justify-center border-4 border-green-900 shadow-xl ring-1 ring-green-700/60">
                    {shownPhoto ? (
                      <img src={shownPhoto} alt="Profile" className="h-full w-full object-cover" />
                    ) : (
                      form.full_name.charAt(0).toUpperCase() || '?'
                    )}
                  </div>
                  <div className="absolute inset-0 rounded-2xl bg-green-950/75 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col items-center justify-center text-white gap-1">
                    <Camera size={18} className="text-emerald-300" />
                    <span className="text-[11px] font-semibold">Change</span>
                  </div>
                </label>

                {/* Name & Metadata */}
                <div className="space-y-1.5 pt-1">
                  <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                    {profile.full_name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm">
                    <span className="text-green-200 flex items-center gap-1.5">
                      <Mail size={14} className="text-emerald-400" />
                      {profile.email}
                    </span>
                    <span className="hidden sm:inline text-green-700">•</span>
                    <span className="text-green-300/85 flex items-center gap-1.5">
                      <Calendar size={13} className="text-emerald-400" />
                      Joined{' '}
                      {new Date(profile.created_at).toLocaleDateString(undefined, {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                </div>
              </div>

              {/* Unified Photo Action Controls */}
              <div className="flex flex-col sm:items-end gap-1.5">
                <input
                  id="photo-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFile}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor="photo-input"
                    className="cursor-pointer inline-flex items-center gap-1.5 bg-green-950/80 hover:bg-green-800 text-green-100 border border-green-700/80 px-3.5 py-2 rounded-xl text-xs font-semibold transition shadow-sm"
                  >
                    <Upload size={13} className="text-emerald-400" />
                    Upload Photo
                  </label>
                  {shownPhoto && (
                    <button
                      type="button"
                      onClick={clearPhoto}
                      className="inline-flex items-center gap-1.5 text-xs text-red-300 hover:text-red-200 bg-red-500/10 hover:bg-red-500/20 border border-red-400/25 px-3 py-2 rounded-xl font-semibold transition"
                    >
                      <Trash2 size={13} />
                      Remove
                    </button>
                  )}
                </div>
                <span className="text-[11px] text-green-300/65">
                  JPG, PNG or WebP • Max 2MB
                </span>
              </div>
            </div>
          </div>

          {/* Grid Forms Section - Equal Height */}
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Personal Details Form Card (7 cols) */}
            <form
              onSubmit={saveProfile}
              className="lg:col-span-7 bg-green-900 text-white border border-green-800/90 ring-1 ring-white/5 rounded-2xl shadow-lg flex flex-col justify-between overflow-hidden"
            >
              <div className="p-6 sm:p-7 space-y-5 flex-1 flex flex-col">
                <div className="flex items-center gap-3.5 border-b border-green-800/80 pb-4">
                  <div className="h-10 w-10 rounded-xl bg-green-950/80 border border-green-700/70 text-emerald-400 flex items-center justify-center shrink-0">
                    <User size={18} />
                  </div>
                  <div>
                    <h3 className="font-bold text-white text-base">Personal Information</h3>
                    <p className="text-xs text-green-300/80">
                      Update your display name and contact details.
                    </p>
                  </div>
                </div>

                {error && (
                  <div className="flex items-center gap-2.5 bg-red-500/15 text-red-200 border border-red-400/35 text-sm p-3.5 rounded-xl">
                    <AlertCircle size={16} className="shrink-0 text-red-300" />
                    <span>{error}</span>
                  </div>
                )}

                {msg && (
                  <div className="flex items-center gap-2.5 bg-emerald-500/15 text-emerald-200 border border-emerald-400/35 text-sm p-3.5 rounded-xl">
                    <CheckCircle2 size={16} className="shrink-0 text-emerald-300" />
                    <span>{msg}</span>
                  </div>
                )}

                {/* Stacked 3 Fields */}
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-green-200 mb-1.5">
                      Full Name
                    </label>
                    <input
                      required
                      value={form.full_name}
                      onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                      className={inputClass}
                      placeholder="Enter your full name"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-green-200 mb-1.5">
                      Contact Number
                    </label>
                    <div className="relative">
                      <Phone
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-emerald-400/80"
                        size={15}
                      />
                      <input
                        placeholder="e.g. 09123456789"
                        value={form.contact_number}
                        onChange={(e) => setForm({ ...form, contact_number: e.target.value })}
                        className={`${inputClass} pl-10`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="flex items-center justify-between text-xs font-semibold text-green-200 mb-1.5">
                      <span>Email Address</span>
                      <span className="text-[10px] font-medium uppercase tracking-wider text-green-300/70 bg-green-950/80 px-2 py-0.5 rounded border border-green-800">
                        Read-only
                      </span>
                    </label>
                    <div className="relative">
                      <Mail
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-green-400/50"
                        size={15}
                      />
                      <input
                        disabled
                        value={profile.email}
                        className={`${inputClass} pl-10 bg-green-950/40 border-dashed border-green-700/60 text-green-200/70 cursor-not-allowed`}
                      />
                    </div>
                    <span className="block mt-1.5 text-[11px] text-green-300/70">
                      Your email is tied to your account and cannot be modified.
                    </span>
                  </div>
                </div>

                {/* Account Overview Summary */}
                <div className="mt-auto pt-2">
                  <div className="rounded-xl bg-green-950/45 border border-green-800/80 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-green-300/65 font-semibold">
                        Account Role
                      </p>
                      <p className="text-xs sm:text-sm font-bold text-white mt-0.5 flex items-center gap-1.5">
                        <ShieldCheck size={14} className="text-emerald-400 shrink-0" />
                        {roleLabel(profile)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-green-300/65 font-semibold">
                        Account Status
                      </p>
                      <p className="text-xs sm:text-sm font-bold text-emerald-300 mt-0.5 flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-emerald-400" />
                        Active
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-green-300/65 font-semibold">
                        Member Since
                      </p>
                      <p className="text-xs sm:text-sm font-bold text-white mt-0.5">
                        {new Date(profile.created_at).toLocaleDateString(undefined, {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-green-800/80 bg-green-950/60 px-6 sm:px-7 py-4">
                <span
                  className={`text-xs ${msg ? 'text-emerald-300 font-medium' : 'text-green-300/70'}`}
                >
                  {msg || 'Changes will reflect across the system.'}
                </span>
                <button
                  disabled={saving || !hasProfileChanges}
                  className="inline-flex items-center gap-2 shrink-0 rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-bold text-green-950 transition hover:bg-emerald-300 active:scale-[0.99] disabled:bg-green-800/70 disabled:text-green-300/50 disabled:cursor-not-allowed shadow-sm"
                >
                  {saving && <Loader2 size={15} className="animate-spin" />}
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>

            {/* Change Password Form Card (5 cols) */}
            <form
              onSubmit={savePassword}
              className="lg:col-span-5 bg-green-900 text-white border border-green-800/90 ring-1 ring-white/5 rounded-2xl shadow-lg flex flex-col justify-between overflow-hidden"
            >
              <div className="p-6 sm:p-7 space-y-5">
                <div className="flex items-center gap-3.5 border-b border-green-800/80 pb-4">
                  <div className="h-10 w-10 rounded-xl bg-green-950/80 border border-green-700/70 text-emerald-400 flex items-center justify-center shrink-0">
                    <Lock size={18} />
                  </div>
                  <div>
                    <h3 className="font-bold text-white text-base">Security Settings</h3>
                    <p className="text-xs text-green-300/80">Choose a strong password</p>
                  </div>
                </div>

                {pwError && (
                  <div className="flex items-center gap-2.5 bg-red-500/15 text-red-200 border border-red-400/35 text-sm p-3.5 rounded-xl">
                    <AlertCircle size={16} className="shrink-0 text-red-300" />
                    <span>{pwError}</span>
                  </div>
                )}

                {pwMsg && (
                  <div className="flex items-center gap-2.5 bg-emerald-500/15 text-emerald-200 border border-emerald-400/35 text-sm p-3.5 rounded-xl">
                    <CheckCircle2 size={16} className="shrink-0 text-emerald-300" />
                    <span>{pwMsg}</span>
                  </div>
                )}

                <div className="space-y-4">
                  {/* Current Password */}
                  <label className="block text-xs font-semibold text-green-200">
                    Current Password
                    <PasswordInput
                      required
                      autoComplete="current-password"
                      value={pw.current}
                      onChange={(e) => setPw({ ...pw, current: e.target.value })}
                      className={inputClass}
                      wrapperClassName="mt-1.5"
                      placeholder="••••••••"
                    />
                  </label>

                  {/* New Password with PasswordRules */}
                  <div>
                    <label className="block text-xs font-semibold text-green-200 mb-1.5">
                      New Password
                    </label>
                    <PasswordInput
                      required
                      autoComplete="new-password"
                      value={pw.next}
                      onChange={(e) => setPw({ ...pw, next: e.target.value })}
                      className={inputClass}
                      placeholder="••••••••"
                    />
                    <div className="mt-2.5">
                      <PasswordRules password={pw.next} />
                    </div>
                  </div>

                  {/* Confirm New Password */}
                  <label className="block text-xs font-semibold text-green-200">
                    Confirm New Password
                    <PasswordInput
                      required
                      autoComplete="new-password"
                      value={pw.confirm}
                      onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
                      className={inputClass}
                      wrapperClassName="mt-1.5"
                      placeholder="••••••••"
                    />
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-green-800/80 bg-green-950/60 px-6 sm:px-7 py-4 mt-auto">
                <span
                  className={`text-xs ${pwMsg ? 'text-emerald-300 font-medium' : 'text-green-300/70'}`}
                >
                  {pwMsg || 'You will remain logged in.'}
                </span>
                <button
                  disabled={pwSaving || !hasPasswordInput}
                  className="inline-flex items-center gap-2 shrink-0 rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-bold text-green-950 transition hover:bg-emerald-300 active:scale-[0.99] disabled:bg-green-800/70 disabled:text-green-300/50 disabled:cursor-not-allowed shadow-sm"
                >
                  {pwSaving && <Loader2 size={15} className="animate-spin" />}
                  {pwSaving ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}