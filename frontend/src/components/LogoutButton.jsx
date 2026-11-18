import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { LogOut } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export default function LogoutButton() {
  const { logout } = useAuth()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="Logout"
        aria-label="Logout"
        className="p-2 rounded-lg text-red-300 hover:bg-red-500/20 transition"
      >
        <LogOut size={18} />
      </button>

      {open &&
        createPortal(
          <div
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-green-800 bg-green-950 p-6 text-white shadow-2xl"
            >
              <h2 className="text-lg font-bold text-green-400">Log out?</h2>
              <p className="mt-1 text-sm text-green-200">Are you sure you want to log out?</p>
              <div className="mt-5 flex gap-2">
                <button
                  onClick={() => setOpen(false)}
                  className="flex-1 rounded-lg border border-green-700 py-2.5 text-green-100 transition hover:bg-green-900"
                >
                  Cancel
                </button>
                <button
                  onClick={logout}
                  className="flex-1 rounded-lg bg-red-500 py-2.5 font-semibold text-white transition hover:bg-red-600"
                >
                  Log out
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}