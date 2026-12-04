import QRCode from 'qrcode'
import pool from '../config/db.js'

const brevoApiKey = process.env.BREVO_API_KEY?.trim()
const mailFrom = (process.env.MAIL_FROM || process.env.GMAIL_USER || '').trim()

const fmt12 = (t) => {
  if (!t) return ''
  const h = Number(t.slice(0, 2)) % 24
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

const sendViaBrevo = async ({ to, subject, html, attachment = null }) => {
  if (!brevoApiKey || !mailFrom || !to) {
    return { ok: false, skipped: true }
  }

  const payload = {
    sender: { name: 'PickleHub', email: mailFrom },
    to: [{ email: to }],
    subject,
    htmlContent: html,
  }

  if (attachment) {
    payload.attachment = [attachment]
  }

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-key': brevoApiKey,
    },
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Brevo API ${res.status}: ${text}`)
  }

  return { ok: true, skipped: false }
}

export const sendBookingEmail = async ({
  to,
  customerName,
  type, // 'submitted' | 'approved' | 'rejected' | 'reschedule_approved' | 'reschedule_rejected'
  referenceNo,
  courtName,
  bookingDate,
  startTime,
  endTime,
  scheduleSummary = '',
  totalAmount = null,
  paymentMethod = '',
  adminNote = '',
}) => {
  if (!brevoApiKey || !mailFrom || !to) {
    console.warn('[Mailer] Skipped booking email: missing BREVO_API_KEY, MAIL_FROM, or recipient', {
      hasKey: !!brevoApiKey,
      hasFrom: !!mailFrom,
      to,
      type,
      referenceNo,
    })
    return false
  }

  try {
    const config = {
      submitted: {
        subject: `[PickleHub] Booking Received — Pending Approval (${referenceNo})`,
        badge: 'PENDING APPROVAL',
        badgeColor: '#facc15',
        badgeText: '#052e16',
        heading: 'We received your booking!',
        intro:
          paymentMethod === 'cash'
            ? 'Your booking is pending admin confirmation. Please prepare exact cash payment at the venue.'
            : 'Your payment screenshot is now being verified by our admin. You will receive another email once approved.',
      },
      approved: {
        subject: `[PickleHub] Booking Confirmed! (${referenceNo})`,
        badge: 'CONFIRMED',
        badgeColor: '#22c55e',
        badgeText: '#052e16',
        heading: 'Your reservation is confirmed!',
        intro: 'Present this QR pass or reference number at the front desk upon arrival.',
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
      reschedule_approved: {
        subject: `[PickleHub] Schedule Updated (${referenceNo})`,
        badge: 'SCHEDULE UPDATED',
        badgeColor: '#38bdf8',
        badgeText: '#052e16',
        heading: 'Your court schedule has been updated!',
        intro:
          'Your schedule change is now confirmed. Please present your reference number at the front desk on your updated play date.',
      },
      reschedule_rejected: {
        subject: `[PickleHub] Reschedule Request Declined (${referenceNo})`,
        badge: 'RESCHEDULE DECLINED',
        badgeColor: '#f97316',
        badgeText: '#ffffff',
        heading: 'Your reschedule request could not be approved',
        intro:
          'Your requested schedule change was declined. Your original confirmed schedule below remains active.',
      },
    }[type]

    if (!config) return false

    const needsQr = ['approved', 'reschedule_approved'].includes(type) && !!referenceNo
    const baseUrl = (
      process.env.APP_URL ||
      process.env.FRONTEND_URL ||
      'http://192.168.0.163:5173'
    ).replace(/\/+$/, '')
    const qrText = needsQr ? `${baseUrl}/pass/${encodeURIComponent(referenceNo)}` : ''

    const [venue, qrBuffer] = await Promise.all([
      getVenueLocation(),
      needsQr
        ? QRCode.toBuffer(qrText, {
            width: 240,
            margin: 2,
            errorCorrectionLevel: 'M',
            color: { dark: '#052e16', light: '#ffffff' },
          })
        : Promise.resolve(null),
    ])

    let qrBlock = ''
    let qrAttachment = null

    if (needsQr && qrBuffer) {
      qrAttachment = {
        name: `qr-${referenceNo}.png`,
        content: qrBuffer.toString('base64'),
      }

      qrBlock = `
        <div style="margin-top:14px;padding:14px;background:#052e16;border:1px solid #166534;border-radius:10px;text-align:center;">
          <p style="margin:0 0 8px;font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#86efac;font-weight:bold;">
            Booking Pass Reference Link
          </p>
          <p style="margin:0;font-size:12px;color:#bbf7d0;word-break:break-all;">
            ${qrText}
          </p>
          <p style="margin:8px 0 0;font-size:11px;color:#bbf7d0;">
            QR file attached (${`qr-${referenceNo}.png`}) and link opens your booking pass.
          </p>
        </div>`
    }

    const locationBlock =
      venue.address || venue.mapUrl
        ? `
        <div style="margin-top:14px;padding:12px 14px;background:#052e16;border:1px solid #166534;border-radius:10px;">
          <p style="margin:0 0 2px;font-size:10px;text-transform:uppercase;letter-spacing:1px;color:#86efac;font-weight:bold;">Venue</p>
          <p style="margin:0;font-size:13px;font-weight:bold;color:#ffffff;">${venue.name}</p>
          ${venue.address ? `<p style="margin:2px 0 0;font-size:12px;color:#dcfce7;">${venue.address}</p>` : ''}
          ${
            venue.mapUrl
              ? `<p style="margin:8px 0 0;"><a href="${venue.mapUrl}" style="display:inline-block;padding:6px 12px;background:#22c55e;color:#052e16;text-decoration:none;font-weight:bold;font-size:11px;border-radius:6px;">Open in Google Maps</a></p>`
              : ''
          }
        </div>`
        : ''

    const scheduleRows = scheduleSummary
      ? `
        <tr><td style="padding:3px 0;color:#86efac;vertical-align:top;">Schedule</td><td style="padding:3px 0;text-align:right;font-weight:bold;color:#ffffff;">${scheduleSummary}</td></tr>
        <tr><td style="padding:3px 0;color:#86efac;">Date</td><td style="padding:3px 0;text-align:right;font-weight:bold;color:#ffffff;">${fmtDate(bookingDate)}</td></tr>
      `
      : `
        <tr><td style="padding:3px 0;color:#86efac;">Court</td><td style="padding:3px 0;text-align:right;font-weight:bold;color:#ffffff;">${courtName}</td></tr>
        <tr><td style="padding:3px 0;color:#86efac;">Date</td><td style="padding:3px 0;text-align:right;font-weight:bold;color:#ffffff;">${fmtDate(bookingDate)}</td></tr>
        <tr><td style="padding:3px 0;color:#86efac;">Time</td><td style="padding:3px 0;text-align:right;font-weight:bold;color:#ffffff;">${fmt12(startTime)} – ${fmt12(endTime)}</td></tr>
      `

    const paymentRows =
      totalAmount !== null && totalAmount !== undefined
        ? `
          ${
            paymentMethod
              ? `<tr><td style="padding:3px 0;color:#86efac;">Payment</td><td style="padding:3px 0;text-align:right;text-transform:uppercase;color:#ffffff;">${paymentMethod}</td></tr>`
              : ''
          }
          <tr><td style="padding:7px 0 0;border-top:1px solid #166534;color:#86efac;font-weight:bold;">Total</td><td style="padding:7px 0 0;border-top:1px solid #166534;text-align:right;font-size:15px;font-weight:bold;color:#4ade80;">${money(totalAmount)}</td></tr>
        `
        : ''

    const noteBlock =
      adminNote && type !== 'rejected'
        ? `
        <div style="margin-top:12px;padding:10px 12px;background:rgba(250,204,21,0.14);border:1px solid rgba(250,204,21,0.4);border-radius:10px;font-size:12px;color:#fef08a;">
          <strong>Admin Note:</strong> ${adminNote}
        </div>`
        : ''

    const html = `
      <div style="font-family:Arial,sans-serif;background:#f4f6f0;padding:16px;">
        <div style="max-width:500px;margin:0 auto;background:#14532d;color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #166534;">
          <div style="padding:16px 20px;background:#052e16;border-bottom:1px solid #166534;">
            <span style="font-size:18px;font-weight:bold;color:#4ade80;">PickleHub</span>
            <span style="float:right;background:${config.badgeColor};color:${config.badgeText};font-size:10px;font-weight:bold;padding:4px 10px;border-radius:999px;">
              ${config.badge}
            </span>
          </div>

          <div style="padding:18px 20px;">
            <p style="margin:0 0 4px;font-size:13px;color:#bbf7d0;">Hi ${customerName},</p>
            <h2 style="margin:0 0 6px;font-size:18px;color:#ffffff;">${config.heading}</h2>
            <p style="margin:0 0 14px;font-size:13px;line-height:1.45;color:#dcfce7;">${config.intro}</p>

            <div style="background:#052e16;border:1px solid #166534;border-radius:10px;padding:12px 14px;">
              <p style="margin:0 0 8px;font-size:12px;color:#86efac;">Ref No: <strong style="font-family:monospace;font-size:14px;color:#ffffff;">${referenceNo}</strong></p>
              <table style="width:100%;border-collapse:collapse;font-size:12px;color:#dcfce7;">
                ${scheduleRows}
                ${paymentRows}
              </table>
            </div>

            ${qrBlock}
            ${noteBlock}
            ${locationBlock}
          </div>
        </div>
      </div>
    `

    await sendViaBrevo({
      to,
      subject: config.subject,
      html,
      attachment: qrAttachment,
    })

    console.log(`[Mailer] Booking email sent (${type}) to ${to} for ${referenceNo}`)
    return true
  } catch (err) {
    console.error('[Mailer] Failed to send booking email:', err.message)
    return false
  }
}

export const sendPasswordResetEmail = async ({ to, customerName, otp }) => {
  if (!brevoApiKey || !mailFrom || !to) {
    console.log(`[DEV OTP] ${to} -> ${otp}`)
    return
  }

  try {
    const html = `
      <div style="font-family:Arial,sans-serif;background:#f4f6f0;padding:20px;">
        <div style="max-width:460px;margin:0 auto;background:#14532d;color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #166534;">
          <div style="padding:16px 20px;background:#052e16;border-bottom:1px solid #166534;">
            <span style="font-size:18px;font-weight:bold;color:#4ade80;">PickleHub</span>
            <span style="float:right;background:#facc15;color:#052e16;font-size:10px;font-weight:bold;padding:4px 10px;border-radius:999px;">
              PASSWORD RESET
            </span>
          </div>
          <div style="padding:20px;">
            <p style="margin:0 0 6px;font-size:13px;color:#bbf7d0;">Hi ${customerName},</p>
            <h2 style="margin:0 0 10px;font-size:18px;color:#ffffff;">Your password reset code</h2>
            <p style="margin:0 0 16px;font-size:13px;line-height:1.45;color:#dcfce7;">
              Use the 6-digit verification code below to reset your PickleHub password. This code expires in <strong>10 minutes</strong>.
            </p>
            <div style="background:#052e16;border:1px solid #166534;border-radius:10px;padding:16px;text-align:center;">
              <span style="font-family:monospace;font-size:30px;font-weight:bold;letter-spacing:8px;color:#4ade80;">
                ${otp}
              </span>
            </div>
            <p style="margin:14px 0 0;font-size:11px;color:#86efac;">
              If you did not request a password reset, you can safely ignore this email.
            </p>
          </div>
        </div>
      </div>
    `

    await sendViaBrevo({
      to,
      subject: `[PickleHub] Password Reset Code: ${otp}`,
      html,
    })
  } catch (err) {
    console.error('[Mailer] Failed to send reset email:', err.message)
  }
}