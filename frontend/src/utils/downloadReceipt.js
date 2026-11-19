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

function wrapText(ctx, text, maxWidth) {
  const words = String(text || '').split(' ')
  const lines = []
  let line = ''
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line)
      line = w
    } else {
      line = test
    }
  }
  if (line) lines.push(line)
  return lines
}

export function downloadBookingReceipt(booking, venue = null) {
  const width = 760
  const rentals = booking.rentals || []
  const addressLines = venue?.address
    ? wrapText({ measureText: (t) => ({ width: t.length * 7.5 }) }, venue.address, 600)
    : []
  const height = 650 + rentals.length * 34 + (venue?.address ? 70 + addressLines.length * 20 : 0)

  const canvas = document.createElement('canvas')
  const scale = 2
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)

  // Background
  ctx.fillStyle = '#B8C49A'
  ctx.fillRect(0, 0, width, height)

  // Main Card
  const pad = 32
  const cardW = width - pad * 2
  const cardH = height - pad * 2
  ctx.fillStyle = '#14532d'
  ctx.beginPath()
  ctx.roundRect(pad, pad, cardW, cardH, 24)
  ctx.fill()

  ctx.strokeStyle = 'rgba(74, 222, 128, 0.35)'
  ctx.lineWidth = 2
  ctx.stroke()

  // Header Strip
  ctx.fillStyle = '#052e16'
  ctx.beginPath()
  ctx.roundRect(pad, pad, cardW, 86, [24, 24, 0, 0])
  ctx.fill()

  ctx.fillStyle = '#4ade80'
  ctx.font = 'bold 28px sans-serif'
  ctx.fillText('PickleHub', pad + 32, pad + 52)

  ctx.fillStyle = '#bbf7d0'
  ctx.font = 'bold 13px sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText('BOOKING E-RECEIPT', width - pad - 32, pad + 48)
  ctx.textAlign = 'left'

  let y = pad + 130

  // Reference & Status
  ctx.fillStyle = '#86efac'
  ctx.font = 'bold 12px sans-serif'
  ctx.fillText('REFERENCE NUMBER', pad + 32, y)

  y += 30
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 26px monospace'
  ctx.fillText(booking.reference_no, pad + 32, y)

  const statusText = String(booking.phase || booking.status || 'pending').toUpperCase()
  ctx.fillStyle = '#22c55e'
  ctx.font = 'bold 13px sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText(statusText, width - pad - 32, y - 4)
  ctx.textAlign = 'left'

  y += 28
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.25)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(pad + 32, y)
  ctx.lineTo(width - pad - 32, y)
  ctx.stroke()

  // Details Rows
  const drawRow = (label, value, highlight = false) => {
    y += 36
    ctx.fillStyle = '#bbf7d0'
    ctx.font = '15px sans-serif'
    ctx.fillText(label, pad + 32, y)

    ctx.fillStyle = highlight ? '#4ade80' : '#ffffff'
    ctx.font = highlight ? 'bold 20px sans-serif' : 'bold 15px sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(value, width - pad - 32, y)
    ctx.textAlign = 'left'
  }

  drawRow('Court', booking.court_name)
  drawRow('Play Date', fmtDate(booking.booking_date))
  drawRow('Time Slot', `${fmt12(booking.start_time)} – ${fmt12(booking.end_time)}`)
  drawRow(
    'Payment Method',
    `${String(booking.payment_method || '').toUpperCase()} (${booking.payment_status || 'pending'})`
  )

  if (rentals.length > 0) {
    y += 24
    ctx.fillStyle = '#86efac'
    ctx.font = 'bold 12px sans-serif'
    ctx.fillText('RENTALS', pad + 32, y)
    for (const r of rentals) {
      const name = r.item_name || r.name
      drawRow(`${name} × ${r.quantity}`, money(r.amount))
    }
  }

  if (Number(booking.discount_amount || booking.discount || 0) > 0) {
    drawRow('Promo Discount', `- ${money(booking.discount_amount || booking.discount)}`)
  }

  y += 22
  ctx.beginPath()
  ctx.moveTo(pad + 32, y)
  ctx.lineTo(width - pad - 32, y)
  ctx.stroke()

  drawRow('Total Amount', money(booking.total_amount ?? booking.total), true)

  // Venue Location Box
  if (venue?.name || venue?.address) {
    y += 32
    const boxLines = venue.address ? wrapText(ctx, venue.address, cardW - 96) : []
    const boxH = 56 + boxLines.length * 20
    ctx.fillStyle = '#052e16'
    ctx.beginPath()
    ctx.roundRect(pad + 32, y, cardW - 64, boxH, 14)
    ctx.fill()

    ctx.fillStyle = '#4ade80'
    ctx.font = 'bold 11px sans-serif'
    ctx.fillText('VENUE LOCATION', pad + 48, y + 22)

    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 14px sans-serif'
    ctx.fillText(venue.name || 'PickleHub', pad + 48, y + 42)

    ctx.fillStyle = '#dcfce7'
    ctx.font = '13px sans-serif'
    boxLines.forEach((ln, idx) => {
      ctx.fillText(ln, pad + 48, y + 62 + idx * 20)
    })
  }

  // Trigger auto-download
  const link = document.createElement('a')
  link.download = `PickleHub-${booking.reference_no}.png`
  link.href = canvas.toDataURL('image/png')
  link.click()
}