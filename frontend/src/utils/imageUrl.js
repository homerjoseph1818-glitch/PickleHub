const API_ORIGIN = (import.meta.env.VITE_API_URL || 'https://picklehub-q91s.onrender.com')
  .replace(/\/api\/?$/, '')
  .replace(/\/+$/, '')

export const getImageUrl = (path) => {
  if (!path) return ''
  const str = String(path).trim()
  if (
    str.startsWith('http://') ||
    str.startsWith('https://') ||
    str.startsWith('blob:') ||
    str.startsWith('data:')
  ) {
    return str
  }
  const cleanPath = str.replace(/^\/+/, '')
  return cleanPath.startsWith('uploads/')
    ? `${API_ORIGIN}/${cleanPath}`
    : `${API_ORIGIN}/uploads/${cleanPath}`
}