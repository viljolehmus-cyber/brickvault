import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn'

const control =
  'w-full rounded-[10px] bg-surface text-[15px] text-ink placeholder:text-subtle ring-1 ring-inset ring-line-strong ' +
  'transition-shadow focus:outline-none focus:ring-2 focus:ring-brick-blue disabled:bg-sunken disabled:text-muted'

export function Label({ htmlFor, children, hint }: { htmlFor?: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px] font-medium text-ink-2">
      <span>{children}</span>
      {hint && <span className="font-normal text-subtle">{hint}</span>}
    </label>
  )
}

interface FieldWrapProps {
  label?: ReactNode
  hint?: ReactNode
  error?: string | null
  help?: ReactNode
  className?: string
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & FieldWrapProps & { leading?: ReactNode; trailing?: ReactNode }

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, help, className, leading, trailing, id, ...rest },
  ref,
) {
  const auto = useId()
  const inputId = id ?? auto
  return (
    <div className={className}>
      {label && (
        <Label htmlFor={inputId} hint={hint}>
          {label}
        </Label>
      )}
      <div className="relative">
        {leading && (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-subtle [&>svg]:size-4">
            {leading}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-err` : undefined}
          className={cn(control, 'h-11 px-3.5', leading && 'pl-9', trailing && 'pr-11', error && 'ring-red-400 focus:ring-red-500')}
          {...rest}
        />
        {trailing && <span className="absolute inset-y-0 right-1.5 flex items-center">{trailing}</span>}
      </div>
      {error ? (
        <p id={`${inputId}-err`} className="mt-1.5 text-[13px] text-brick-red">
          {error}
        </p>
      ) : (
        help && <p className="mt-1.5 text-[13px] text-muted">{help}</p>
      )}
    </div>
  )
})

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & FieldWrapProps

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, help, className, id, ...rest },
  ref,
) {
  const auto = useId()
  const inputId = id ?? auto
  return (
    <div className={className}>
      {label && (
        <Label htmlFor={inputId} hint={hint}>
          {label}
        </Label>
      )}
      <textarea ref={ref} id={inputId} className={cn(control, 'min-h-24 px-3.5 py-2.5 leading-relaxed')} {...rest} />
      {error ? <p className="mt-1.5 text-[13px] text-brick-red">{error}</p> : help && <p className="mt-1.5 text-[13px] text-muted">{help}</p>}
    </div>
  )
})

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & FieldWrapProps & { compact?: boolean }

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, help, className, id, children, compact, ...rest },
  ref,
) {
  const auto = useId()
  const inputId = id ?? auto
  return (
    <div className={className}>
      {label && (
        <Label htmlFor={inputId} hint={hint}>
          {label}
        </Label>
      )}
      <div className="relative">
        <select
          ref={ref}
          id={inputId}
          className={cn(control, 'appearance-none pr-9 pl-3.5', compact ? 'h-10 text-sm' : 'h-11')}
          {...rest}
        >
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
      </div>
      {error ? <p className="mt-1.5 text-[13px] text-brick-red">{error}</p> : help && <p className="mt-1.5 text-[13px] text-muted">{help}</p>}
    </div>
  )
})

export function Toggle({
  checked,
  onChange,
  label,
  description,
  id,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: ReactNode
  description?: ReactNode
  id?: string
}) {
  const auto = useId()
  const tid = id ?? auto
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <label htmlFor={tid} className="text-[15px] font-medium text-ink">
          {label}
        </label>
        {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
      </div>
      <button
        id={tid}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 inline-flex h-[26px] w-[44px] shrink-0 items-center rounded-full transition-colors duration-200',
          checked ? 'bg-brick-green' : 'bg-line-strong',
        )}
      >
        <span
          className={cn(
            'inline-block size-[22px] rounded-full bg-white shadow transition-transform duration-200',
            checked ? 'translate-x-[20px]' : 'translate-x-[2px]',
          )}
        />
      </button>
    </div>
  )
}
