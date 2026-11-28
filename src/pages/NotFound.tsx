import { Compass } from 'lucide-react'
import { EmptyState } from '../components/ui/EmptyState'
import { LinkButton } from '../components/ui/Button'

export function NotFound() {
  return (
    <EmptyState
      icon={<Compass />}
      title="Page not found"
      description="That page doesn't exist in BrickVault."
      actions={<LinkButton to="/">Go to dashboard</LinkButton>}
    />
  )
}
