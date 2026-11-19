import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

const DEFAULT_INPUT =
  'w-full rounded-xl px-4 py-3 text-base bg-green-900/90 text-white placeholder-green-300/60 border border-green-700/80 focus:outline-none focus:border-green-400 focus:ring-2 focus:ring-green-400/20 transition'

export default function PasswordInput({
  className = DEFAULT_INPUT,
  wrapperClassName = 'w-full',
  ...props
}) {
  const [show, setShow] = useState(false)

  return (
    <div className={`relative ${wrapperClassName}`}>
      <input
        {...props}
        type={show ? 'text' : 'password'}
        className={`${className} pr-11`}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? 'Hide password' : 'Show password'}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-green-300 hover:text-white transition cursor-pointer"
      >
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  )
}