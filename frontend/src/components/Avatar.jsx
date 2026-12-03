import { getImageUrl } from '../utils/imageUrl' // o '../../utils/imageUrl' depende sa folder depth

export default function Avatar({ user, size = 'h-10 w-10' }) {
  if (user.profile_picture) {
    return (
      <img
        src={getImageUrl(user.profile_picture)}
        alt={user.full_name}
        title={user.full_name}
        className={`${size} shrink-0 rounded-full object-cover`}
      />
    )
  }
  return (
    <div
      title={user.full_name}
      className={`${size} shrink-0 rounded-full bg-green-500 text-green-950 font-bold flex items-center justify-center`}
    >
      {user.full_name.charAt(0).toUpperCase()}
    </div>
  )
}