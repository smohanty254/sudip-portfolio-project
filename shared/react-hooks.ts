import { useCallback, useEffect, useRef, useState, useTransition } from 'react'

export function sanitizeUserText(value: string, maxLength = 500): string {
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLength)
}

export function useSanitizedInput(initialValue = '', maxLength = 500) {
  const [value, setValue] = useState(initialValue)
  const update = useCallback((next: string) => setValue(sanitizeUserText(next, maxLength)), [maxLength])
  return [value, update] as const
}

export function useAbortableTask() {
  const controllerRef = useRef<AbortController | null>(null)
  const run = useCallback(async <T,>(task: (signal: AbortSignal) => Promise<T>): Promise<T> => {
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    try {
      return await task(controller.signal)
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null
    }
  }, [])

  useEffect(() => () => controllerRef.current?.abort(), [])
  return run
}

export function useOptimizedAction() {
  const [pending, startTransition] = useTransition()
  const run = useCallback((action: () => void | Promise<void>) => {
    startTransition(() => { void action() })
  }, [])
  return { pending, run }
}

export function useStoredState<T>(key: string, initialValue: T, validate: (value: unknown) => value is T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = window.localStorage.getItem(key)
      if (!stored) return initialValue
      const parsed: unknown = JSON.parse(stored)
      return validate(parsed) ? parsed : initialValue
    } catch {
      return initialValue
    }
  })

  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // Storage can be unavailable in private or restricted browser contexts.
    }
  }, [key, value])

  return [value, setValue] as const
}
