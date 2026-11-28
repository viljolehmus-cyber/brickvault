import { useState } from 'react'
import { Shapes } from 'lucide-react'
import { cn } from '../../lib/cn'

export function PartImage({ src, alt, className }: { src?: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <div className={cn('flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white ring-1 ring-line', className)}>
      {src && !failed ? (
        <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(true)} className="h-full w-full object-contain p-1" />
      ) : (
        <Shapes className="size-5 text-line-strong" aria-hidden />
      )}
    </div>
  )
}
