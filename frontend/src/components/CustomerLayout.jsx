import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import {
  LayoutDashboard, CalendarDays, ClipboardList, History, Menu, X,
  PanelLeftClose, PanelLeftOpen, User, FileText,
} from 'lucide-react'
import Avatar from './Avatar'
import { useAuth } from '../context/AuthContext'
import LogoutButton from './LogoutButton'

// Dagdag ka lang ng isang line dito kapag may bagong customer page
const links = [
  { to: '/home', label: 'Home', icon: LayoutDashboard },
  { to: '/book', label: 'Court Booking', icon: CalendarDays },
  { to: '/reservations', label: 'My Reservations', icon: ClipboardList },
  { to: '/history', label: 'Booking History', icon: History },
  { to: '/profile', label: 'My Profile', icon: User },
  { to: '/terms', label: 'Terms & Conditions', icon: FileText },
]

export default function CustomerLayout() {
  const { user } = useAuth()
  const [open, setOpen] = useState(true) // laptop: malapad / manipis
  const [mobileOpen, setMobileOpen] = useState(false) // phone: lumalabas / nawawala

  const toggle = () =>
    window.innerWidth >= 1024 ? setOpen((o) => !o) : setMobileOpen(false)

  const hideWhenCollapsed = open ? '' : 'lg:hidden'

  return (
    <div className="relative min-h-dvh bg-[#B8C49A] text-green-950">
      {/* Oversized fixed background layer to prevent mobile bg-fixed jump and white overscroll */}
      <div
        aria-hidden="true"
        className="fixed -inset-10 z-0 pointer-events-none bg-cover bg-center will-change-transform"
        style={{
          backgroundImage:
            "linear-gradient(rgba(184, 196, 154, 0.90), rgba(8, 37, 3, 0.72)), url('/background.png')",
        }}
      />

      {/* dark overlay (phone/tablet) */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 bg-black/50 z-30 lg:hidden"
        />
      )}

      {/* sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-green-950 text-white border-r border-green-800
                    flex flex-col overflow-hidden whitespace-nowrap transition-all duration-300 lg:translate-x-0
                    ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}
                    ${open ? 'lg:w-64' : 'lg:w-20'}`}
      >
        <div
          className={`flex items-center justify-between px-4 py-4 ${
            open ? '' : 'lg:justify-center lg:px-0'
          }`}
        >
          <span className={`text-2xl font-bold text-green-400 ${hideWhenCollapsed}`}>
            PickleHub
          </span>
          <button
            onClick={toggle}
            aria-label="Toggle sidebar"
            className="p-2 rounded-lg text-green-200 hover:bg-green-900 transition"
          >
            <X size={20} className="lg:hidden" />
            <span className="hidden lg:block">
              {open ? <PanelLeftClose size={20} /> : <PanelLeftOpen size={20} />}
            </span>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-3 space-y-1">
          <p
            className={`px-3 pb-1 text-xs uppercase tracking-wider text-green-400/70 ${hideWhenCollapsed}`}
          >
            Menu
          </p>
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              title={label}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 transition ${
                  open ? '' : 'lg:justify-center lg:px-0'
                } ${
                  isActive
                    ? 'bg-green-500 text-green-950 font-semibold'
                    : 'text-green-100 hover:bg-green-900'
                }`
              }
            >
              <Icon size={18} className="shrink-0" />
              <span className={hideWhenCollapsed}>{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* account (nasa baba) */}
        <div
          className={`border-t border-green-800 p-3 flex items-center gap-3 ${
            open ? '' : 'lg:flex-col'
          }`}
        >
          <Avatar user={user} />
          <div className={`min-w-0 flex-1 ${hideWhenCollapsed}`}>
            <p className="text-sm font-semibold truncate">{user.full_name}</p>
            <p className="text-xs text-green-300">Customer</p>
          </div>
          <LogoutButton />
        </div>
      </aside>

      {/* content */}
      <div
        className={`relative z-10 min-w-0 transition-[margin] duration-300 ${
          open ? 'lg:ml-64' : 'lg:ml-20'
        }`}
      >
        {/* maliit na top bar (phone/tablet lang) */}
        <header className="lg:hidden sticky top-0 z-20 flex items-center gap-3 bg-green-950 text-white px-4 py-3">
          <button
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            className="p-1 rounded-lg hover:bg-green-900"
          >
            <Menu size={22} />
          </button>
          <span className="text-lg font-bold text-green-400">PickleHub</span>
        </header>

        <main className="p-4 sm:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}