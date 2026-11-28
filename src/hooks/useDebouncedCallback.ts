import { useCallback, useEffect, useRef } from 'react'

/** Debounces a callback; pending calls are flushed on unmount so nothing is lost. */
export function useDebouncedCallback<A extends unknown[]>(fn: (...args: A) => void, delay = 500) {
  const fnRef = useRef(fn)
  fnRef.current = fn
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastArgs = useRef<A | null>(null)

  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current)
        if (lastArgs.current) fnRef.current(...lastArgs.current)
      }
    },
    [],
  )

  return useCallback(
    (...args: A) => {
      lastArgs.current = args
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => {
        timer.current = null
        lastArgs.current = null
        fnRef.current(...args)
      }, delay)
    },
    [delay],
  )
}
