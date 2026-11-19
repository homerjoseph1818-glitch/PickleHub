import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import {
  LayoutDashboard, LayoutGrid, Menu, X, PanelLeftClose, PanelLeftOpen,
  Users, ShieldCheck, CalendarDays, Tag, QrCode, ClipboardList, History, User, FileText, MapPin,
} from 'lucide-react'
import Avatar from './Avatar'
import { useAuth } from '../context/AuthContext'
import LogoutButton from './LogoutButton'


const links = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/courts', label: 'Courts', icon: LayoutGrid },
  { to: '/admin/bookings', label: 'Bookings', icon: ClipboardList },
  { to: '/admin/schedule', label: 'Schedule', icon: CalendarDays },
  { to: '/admin/pricing', label: 'Pricing & Promos', icon: Tag },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/reports', label: 'Reports', icon: FileText },
  { to: '/admin/logs', label: 'Activity Logs', icon: History },
  { to: '/admin/admins', label: 'Admin Management', icon: ShieldCheck, defaultAdminOnly: true },
  { to: '/admin/payment', label: 'Payment Settings', icon: QrCode, defaultAdminOnly: true },
  { to: '/admin/location', label: 'Venue Location', icon: MapPin, defaultAdminOnly: true },
  { to: '/admin/profile', label: 'My Profile', icon: User },
]

export default function AdminLayout() {
  const { user } = useAuth()
  const [open, setOpen] = useState(true)          // laptop: malapad / manipis
  const [mobileOpen, setMobileOpen] = useState(false) // phone: lumalabas / nawawala

  const toggle = () =>
    window.innerWidth >= 1024 ? setOpen((o) => !o) : setMobileOpen(false)

  // itatago ang text kapag manipis ang sidebar (laptop lang)
  const hideWhenCollapsed = open ? '' : 'lg:hidden'

  return (
    <div
      className="min-h-dvh bg-[#B8C49A] bg-cover bg-center bg-fixed text-green-950"
      style={{
        backgroundImage:
          "linear-gradient(rgba(184, 196, 154, 0.90), rgba(8, 37, 3, 0.72)), url('/background.png')",
      }}
    >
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
        {/* logo + toggle (nasa loob) */}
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
          {links
            .filter((l) => !l.defaultAdminOnly || user.is_default_admin)
            .map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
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
            <p className="text-xs text-green-300">
              {user.is_default_admin ? 'Default Admin' : 'Admin'}
            </p>
          </div>
          <LogoutButton />
        </div>
      </aside>

      {/* content */}
      <div
        className={`min-w-0 transition-[margin] duration-300 ${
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