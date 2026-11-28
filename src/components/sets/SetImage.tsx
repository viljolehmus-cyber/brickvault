import { useState } from 'react'
import { useImageUrl } from '../../hooks/useImageUrl'
import { cn } from '../../lib/cn'
import type { LegoSet } from '../../types'

function Placeholder({ className }: { className?: string }) {
  return (
    <div className={cn('flex h-full w-full items-center justify-center bg-sunken', className)}>
      <svg viewBox="0 0 64 40" className="w-1/3 max-w-20 text-line-strong" aria-hidden>
        <rect x="2" y="12" width="60" height="26" rx="3" fill="currentColor" />
        {[8, 22, 36, 50].map((x) => (
          <rect key={x} x={x} y="4" width="8" height="10" rx="2" fill="currentColor" />
        ))}
      </svg>
    </div>
  )
}

/** Set image with graceful fallback: own photo → Rebrickable image → booklet photo → placeholder. */
export function SetImage({
  set,
  className,
  imgClassName,
  preferBooklet = false,
}: {
  set: Pick<LegoSet, 'imageId' | 'imageUrl' | 'bookletImageId' | 'name'>
  className?: string
  imgClassName?: string
  preferBooklet?: boolean
}) {
  const own = useImageUrl(set.imageId)
  const booklet = useImageUrl(set.bookletImageId)
  const [remoteFailed, setRemoteFailed] = useState(false)
  const remote = !remoteFailed ? set.imageUrl : undefined
  const src = preferBooklet ? (booklet ?? own ?? remote) : (own ?? remote ?? booklet)

  return (
    <div className={cn('relative overflow-hidden bg-white', className)}>
      {src ? (
        <img
          src={src}
          alt={set.name}
          loading="lazy"
          decoding="async"
          onError={() => src === set.imageUrl && setRemoteFailed(true)}
          className={cn('h-full w-full object-contain', imgClassName)}
        />
      ) : (
        <Placeholder />
      )}
    </div>
  )
}
