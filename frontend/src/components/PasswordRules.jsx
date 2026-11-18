import { Check, Circle } from 'lucide-react'
import { PASSWORD_RULES } from '../utils/password'

const LABELS = ['Weak', 'Fair', 'Good', 'Strong']
const COLORS = ['bg-red-500', 'bg-yellow-400', 'bg-green-400', 'bg-green-500']

export default function PasswordRules({ password }) {
  const passed = PASSWORD_RULES.filter((r) => r.test(password)).length
  // 0-2 = Weak, 3 = Fair, 4 = Good, 5 = Strong
  const level = !password ? -1 : passed <= 2 ? 0 : passed - 2

  return (
    <div className="mt-2">
      <div className="flex items-center gap-2">
        <div className="flex flex-1 gap-1">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`h-1.5 flex-1 rounded-full ${level >= i ? COLORS[level] : 'bg-green-950'}`}
            />
          ))}
        </div>
        <span className="w-12 text-right text-xs text-green-200">
          {level >= 0 ? LABELS[level] : ''}
        </span>
      </div>

      <ul className="mt-2 space-y-1">
        {PASSWORD_RULES.map((r) => {
          const ok = r.test(password)
          return (
            <li
              key={r.label}
              className={`flex items-center gap-2 text-xs ${ok ? 'text-green-300' : 'text-green-200/70'}`}
            >
              {ok ? <Check size={14} /> : <Circle size={14} />}
              {r.label}
            </li>
          )
        })}
      </ul>
    </div>
  )
}