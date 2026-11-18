import pool from '../config/db.js'
import { HttpError } from '../utils/httpError.js'
import { logActivity, diff } from '../utils/activityLog.js'

// nakatago sa `settings` table (key/value), kaya walang bagong table na kailangan
const KEYS = ['venue_name', 'venue_address', 'venue_note', 'venue_lat', 'venue_lng']

const toNum = (v) => (v === '' || v == null ? null : Number(v))

const read = async () => {
  const [rows] = await pool.query(
    'SELECT setting_key, setting_value FROM settings WHERE setting_key IN (?)',
    [KEYS]
  )
  const m = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value || '']))
  return {
    name: m.venue_name || '',
    address: m.venue_address || '',
    note: m.venue_note || '',
    lat: toNum(m.venue_lat),
    lng: toNum(m.venue_lng),
  }
}

const text = (v, max, label) => {
  const s = String(v ?? '').trim()
  if (s.length > max) throw new HttpError(400, `${label} must be ${max} characters or less`)
  return s
}

const coord = (v, min, max, label) => {
  if (v === '' || v == null) return null
  const n = Number(v)
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new HttpError(400, `${label} must be a number from ${min} to ${max}`)
  }
  return Math.round(n * 1e6) / 1e6
}

// lahat ng naka-login ang pwedeng makabasa
export const getLocation = async (req, res) => {
  res.json(await read())
}

// default admin lang (nasa route)
export const saveLocation = async (req, res) => {
  const name = text(req.body.name, 100, 'Venue name')
  const address = text(req.body.address, 255, 'Address')
  const note = text(req.body.note, 255, 'Directions note')
  const lat = coord(req.body.lat, -90, 90, 'Latitude')
  const lng = coord(req.body.lng, -180, 180, 'Longitude')

  if ((lat === null) !== (lng === null)) {
    throw new HttpError(400, 'Enter both latitude and longitude, or leave both empty')
  }

  const before = await read()

  await pool.query(
    `INSERT INTO settings (setting_key, setting_value) VALUES ?
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
    [
      [
        ['venue_name', name],
        ['venue_address', address],
        ['venue_note', note],
        ['venue_lat', lat === null ? '' : String(lat)],
        ['venue_lng', lng === null ? '' : String(lng)],
      ],
    ]
  )

  const { previous, next, changed } = diff(
    before,
    { name, address, note, lat, lng },
    ['name', 'address', 'note', 'lat', 'lng']
  )
  if (changed) {
    await logActivity({
      userId: req.user.id,
      action: 'Location settings updated',
      description: 'Updated venue location',
      previous,
      next,
    })
  }

  res.json({ message: 'Location saved' })
}