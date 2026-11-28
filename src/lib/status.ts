import type { BuildStatus } from '../types'

export const STATUS_ORDER: BuildStatus[] = ['not_started', 'in_progress', 'completed', 'missing_pieces']

export const STATUS_META: Record<BuildStatus, { label: string; short: string; dot: string; badge: string }> = {
  not_started: {
    label: 'Not started',
    short: 'Not started',
    dot: 'bg-stone-400',
    badge: 'bg-stone-100 text-stone-700 ring-stone-200',
  },
  in_progress: {
    label: 'In progress',
    short: 'Rebuilding',
    dot: 'bg-brick-blue',
    badge: 'bg-blue-50 text-blue-800 ring-blue-200',
  },
  completed: {
    label: 'Completed',
    short: 'Completed',
    dot: 'bg-brick-green',
    badge: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  },
  missing_pieces: {
    label: 'Missing pieces',
    short: 'Missing pieces',
    dot: 'bg-brick-yellow',
    badge: 'bg-amber-50 text-amber-900 ring-amber-200',
  },
}
