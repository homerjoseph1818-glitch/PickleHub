import nodemailer from 'nodemailer'
import pool from '../config/db.js'

const transporter =
  process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD
    ? nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: process.env.GMAIL_USER,
          pass: process.env.GMAIL_APP_PASSWORD.replace(/\s+/g, ''),
        },
      })
    : null

const fmt12 = (t) => {
  const h = Number(t.slice(0, 2))
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h >= 12 ? 'PM' : 'AM'}`
}

const fmtDate = (s) =>
  new Date(`${s}T00:00:00`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

const money = (n) => `₱${Number(n).toFixed(2)}`

const getVenueLocation = async () => {
  const [rows] = await pool.query(
    `SELECT setting_key, setting_value FROM settings
     WHERE setting_key IN ('venue_name', 'venue_address', 'venue_note', 'venue_lat', 'venue_lng')`
  )
  const m = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value || '']))
  const q =
    m.venue_lat && m.venue_lng ? `${m.venue_lat},${m.venue_lng}` : m.venue_address || ''
  return {
    name: m.venue_name || 'PickleHub',
    address: m.venue_address || '',
    note: m.venue_note || '',
    mapUrl: q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : '',
  }
}

export const sendBookingEmail = async ({
  to,
  customerName,
  type, // 'submitted' | 'approved' | 'rejected'
  referenceNo,
  courtName,
  bookingDate,
  startTime,
  endTime,
  totalAmount,
  paymentMethod,
  adminNote = '',
}) => {
  if (!transporter || !to) return

  try {
    const venue = await getVenueLocation()

    const config = {
      submitted: {
        subject: `[PickleHub] Booking Received (${referenceNo})`,
        badge: 'PENDING APPROVAL',
        badgeColor: '#facc15',
        badgeText: '#052e16',
        heading: 'We received your booking!',
        intro:
          paymentMethod === 'gcash'
            ? 'Your GCash payment screenshot is now being verified by our admin. You will receive another email once approved.'
            : 'Your booking is pending admin confirmation. Please prepare exact cash payment at the venue.',
      },
      approved: {
        subject: `[PickleHub] Booking Confirmed! (${referenceNo})`,
        badge: 'CONFIRMED / APPROVED',
        badgeColor: '#22c55e',
        badgeText: '#052e16',
        heading: 'Your court reservation is confirmed!',
        intro: 'Show your reference number at the front desk when you arrive. See you on the court!',
      },
      rejected: {
        subject: `[PickleHub] Booking Update (${referenceNo})`,
        badge: 'NOT APPROVED',
        badgeColor: '#ef4444',
        badgeText: '#ffffff',
        heading: 'Your booking could not be approved',
        intro: adminNote
          ? `Reason: ${adminNote}`
          : 'Please check your booking details or contact the club for assistance.',
      },
    }[type]

    const locationBlock =
      venue.address || venue.mapUrl
        ? `
        <div style="margin-top:16px;padding:14px;background:#052e16;border:1px solid #166534;border-radius:10px;">
          <p style="margin:0 0 4px;font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#86efac;font-weight:bold;">Venue Location</p>
          <p style="margin:0;font-size:14px;font-weight:bold;color:#ffffff;">${venue.name}</p>
          ${venue.address ? `<p style="margin:4px 0 0;font-size:13px;color:#dcfce7;">${venue.address}</p>` : ''}
          ${venue.note ? `<p style="margin:4px 0 0;font-size:12px;color:#bbf7d0;">Note: ${venue.note}</p>` : ''}
          ${
            venue.mapUrl
              ? `<p style="margin:10px 0 0;"><a href="${venue.mapUrl}" style="display:inline-block;padding:8px 14px;background:#22c55e;color:#052e16;text-decoration:none;font-weight:bold;font-size:12px;border-radius:6px;">Open in Google Maps</a></p>`
              : ''
          }
        </div>`
        : ''

    const html = `
      <div style="font-family:Arial,sans-serif;background:#f4f6f0;padding:24px;">
        <div style="max-width:540px;margin:0 auto;background:#14532d;color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #166534;">
          <div style="padding:22px 24px;background:#052e16;border-bottom:1px solid #166534;">
            <span style="font-size:20px;font-weight:bold;color:#4ade80;">PickleHub</span>
            <span style="float:right;background:${config.badgeColor};color:${config.badgeText};font-size:11px;font-weight:bold;padding:4px 10px;border-radius:999px;">
              ${config.badge}
            </span>
          </div>

          <div style="padding:24px;">
            <p style="margin:0 0 6px;font-size:14px;color:#bbf7d0;">Hi ${customerName},</p>
            <h2 style="margin:0 0 10px;font-size:20px;color:#ffffff;">${config.heading}</h2>
            <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#dcfce7;">${config.intro}</p>

            <div style="background:#052e16;border:1px solid #166534;border-radius:10px;padding:16px;">
              <p style="margin:0 0 10px;font-size:12px;color:#86efac;">Reference No: <strong style="font-family:monospace;font-size:15px;color:#ffffff;">${referenceNo}</strong></p>
              <table style="width:100%;border-collapse:collapse;font-size:13px;color:#dcfce7;">
                <tr><td style="padding:4px 0;color:#86efac;">Court</td><td style="padding:4px 0;text-align:right;font-weight:bold;color:#ffffff;">${courtName}</td></tr>
                <tr><td style="padding:4px 0;color:#86efac;">Date</td><td style="padding:4px 0;text-align:right;font-weight:bold;color:#ffffff;">${fmtDate(bookingDate)}</td></tr>
                <tr><td style="padding:4px 0;color:#86efac;">Time</td><td style="padding:4px 0;text-align:right;font-weight:bold;color:#ffffff;">${fmt12(startTime)} – ${fmt12(endTime)}</td></tr>
                <tr><td style="padding:4px 0;color:#86efac;">Payment</td><td style="padding:4px 0;text-align:right;text-transform:uppercase;color:#ffffff;">${paymentMethod}</td></tr>
                <tr><td style="padding:8px 0 0;border-top:1px solid #166534;color:#86efac;font-weight:bold;">Total Amount</td><td style="padding:8px 0 0;border-top:1px solid #166534;text-align:right;font-size:16px;font-weight:bold;color:#4ade80;">${money(totalAmount)}</td></tr>
              </table>
            </div>

            ${locationBlock}
          </div>
        </div>
      </div>
    `

    await transporter.sendMail({
      from: `"PickleHub" <${process.env.GMAIL_USER}>`,
      to,
      subject: config.subject,
      html,
    })
  } catch (err) {
    console.error('Failed to send booking email:', err.message)
  }
}

export const sendPasswordResetEmail = async ({ to, customerName, otp }) => {
  if (!transporter || !to) {
    console.log(`[DEV OTP] ${to} -> ${otp}`)
    return
  }

  try {
    const html = `
      <div style="font-family:Arial,sans-serif;background:#f4f6f0;padding:24px;">
        <div style="max-width:480px;margin:0 auto;background:#14532d;color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #166534;">
          <div style="padding:20px 24px;background:#052e16;border-bottom:1px solid #166534;">
            <span style="font-size:20px;font-weight:bold;color:#4ade80;">PickleHub</span>
            <span style="float:right;background:#facc15;color:#052e16;font-size:11px;font-weight:bold;padding:4px 10px;border-radius:999px;">
              PASSWORD RESET
            </span>
          </div>
          <div style="padding:24px;">
            <p style="margin:0 0 8px;font-size:14px;color:#bbf7d0;">Hi ${customerName},</p>
            <h2 style="margin:0 0 12px;font-size:19px;color:#ffffff;">Your password reset code</h2>
            <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#dcfce7;">
              Use the 6-digit verification code below to reset your PickleHub password. This code expires in <strong>10 minutes</strong>.
            </p>
            <div style="background:#052e16;border:1px solid #166534;border-radius:12px;padding:18px;text-align:center;">
              <span style="font-family:monospace;font-size:32px;font-weight:bold;letter-spacing:8px;color:#4ade80;">
                ${otp}
              </span>
            </div>
            <p style="margin:18px 0 0;font-size:12px;color:#86efac;">
              If you did not request a password reset, you can safely ignore this email.
            </p>
          </div>
        </div>
      </div>
    `

    await transporter.sendMail({
      from: `"PickleHub" <${process.env.GMAIL_USER}>`,
      to,
      subject: `[PickleHub] Password Reset Code: ${otp}`,
      html,
    })
  } catch (err) {
    console.error('Failed to send reset email:', err.message)
  }
}