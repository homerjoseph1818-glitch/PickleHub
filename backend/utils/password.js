const RULES = [
  [(p) => p.length >= 8, 'at least 8 characters'],
  [(p) => /[A-Z]/.test(p), 'an uppercase letter'],
  [(p) => /[a-z]/.test(p), 'a lowercase letter'],
  [(p) => /\d/.test(p), 'a number'],
  [(p) => /[^A-Za-z0-9\s]/.test(p), 'a special character'],
]

// ibabalik ang mensahe ng error, o null kung pasado
export const validatePassword = (password) => {
  if (typeof password !== 'string' || !password) return 'Password is required'
  if (password.length > 64) return 'Password must be 64 characters or less'
  if (/\s/.test(password)) return 'Password cannot contain spaces'

  const missing = RULES.filter(([test]) => !test(password)).map(([, label]) => label)
  return missing.length ? `Password must have ${missing.join(', ')}` : null
}