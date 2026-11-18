export const PASSWORD_RULES = [
  { label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { label: 'One uppercase letter (A-Z)', test: (p) => /[A-Z]/.test(p) },
  { label: 'One lowercase letter (a-z)', test: (p) => /[a-z]/.test(p) },
  { label: 'One number (0-9)', test: (p) => /\d/.test(p) },
  { label: 'One special character (!@#$%...)', test: (p) => /[^A-Za-z0-9\s]/.test(p) },
]

// ibabalik ang mensahe ng error, o null kung pasado
export const validatePassword = (p) => {
  if (!p) return 'Password is required'
  if (p.length > 64) return 'Password must be 64 characters or less'
  if (/\s/.test(p)) return 'Password cannot contain spaces'
  const failed = PASSWORD_RULES.find((r) => !r.test(p))
  return failed ? `Password requirement not met: ${failed.label}` : null
}