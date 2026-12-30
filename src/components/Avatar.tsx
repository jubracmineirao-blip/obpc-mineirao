import { UserRound } from 'lucide-react'

export function AnonymousAvatar({ className = 'avatar' }: { className?: string }) {
  return <span className={className} aria-hidden="true"><UserRound className="avatar-person-icon" size="62%" strokeWidth={2.2} /></span>
}

export function Avatar() {
  return <AnonymousAvatar />
}
