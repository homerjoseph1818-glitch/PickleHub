import { MapPin, Navigation, ExternalLink, Compass, Info } from 'lucide-react'

const target = ({ lat, lng, address }) =>
  lat != null && lng != null ? `${lat},${lng}` : address || ''

export default function LocationMap({ location, mapClass = 'h-72 lg:h-full min-h-[300px]' }) {
  const q = location ? target(location) : ''
  if (!q) return null

  const enc = encodeURIComponent(q)
  const embed = `https://www.google.com/maps?q=${enc}&z=17&output=embed`
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${enc}`
  const open = `https://www.google.com/maps/search/?api=1&query=${enc}`

  return (
    <section className="bg-green-900 text-white border border-green-500/30 rounded-2xl overflow-hidden shadow-xl">
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left Column: Venue Details & Actions */}
        <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-6 border-b lg:border-b-0 lg:border-r border-green-500/20">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-green-950 border border-green-500/30 text-green-300 text-xs font-bold uppercase tracking-widest">
              <MapPin size={13} className="text-green-400" />
              Club Location
            </div>

            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                {location.name || 'Find Our Courts'}
              </h2>
              {location.address && (
                <p className="text-green-100/90 text-sm sm:text-base mt-2 leading-relaxed">
                  {location.address}
                </p>
              )}
            </div>

            {location.note && (
              <div className="flex items-start gap-2.5 bg-green-950/80 border border-green-500/25 rounded-xl p-3.5 text-sm text-green-100">
                <Info size={16} className="text-green-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">{location.note}</p>
              </div>
            )}

            {location.lat != null && location.lng != null && (
              <div className="inline-flex items-center gap-1.5 text-xs font-mono text-green-300/80 bg-green-950/60 border border-green-500/20 px-3 py-1.5 rounded-lg">
                <Compass size={13} className="text-green-400" />
                {location.lat}, {location.lng}
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 pt-2">
            <a
              href={directions}
              target="_blank"
              rel="noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-green-500 hover:bg-green-400 text-green-950 font-bold text-sm sm:text-base py-3 px-5 transition shadow-sm"
            >
              <Navigation size={17} />
              Get Directions
            </a>
            <a
              href={open}
              target="_blank"
              rel="noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-green-500/40 text-green-50 hover:bg-green-800 font-semibold text-sm sm:text-base py-3 px-5 transition"
            >
              <ExternalLink size={16} />
              Open in Google Maps
            </a>
          </div>
        </div>

        {/* Right Column: Interactive Google Map */}
        <div className="lg:col-span-7 relative bg-green-950">
          <iframe
            title="Venue location map"
            src={embed}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
            className={`w-full border-0 block ${mapClass}`}
          />
        </div>
      </div>
    </section>
  )
}