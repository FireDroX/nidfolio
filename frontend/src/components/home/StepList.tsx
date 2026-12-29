import { Check } from 'lucide-react'
import { Link } from 'react-router'
import type { GuideStep } from '#lib/guide-steps'
import { cn } from '#lib/utils'
import { texts } from '../../texts'

interface StepListProps {
  steps: GuideStep[]
  next: GuideStep
  className?: string
}

export function StepList({ steps, next, className = 'mt-8' }: StepListProps) {
  const labels = texts.home

  return (
    <ol aria-label={labels.stepsLabel} className={cn('border-t', className)}>
      {steps.map((step) => {
        const current = step.key === next.key
        return (
          <li key={step.key} className="border-b">
            <Link
              to={step.to}
              aria-current={current ? 'step' : undefined}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-0.5 px-2 py-3 hover:bg-card/60"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'col-start-1 row-span-2 row-start-1 grid size-5.5 place-items-center rounded-[5px] border-2 border-input',
                  step.done && 'border-foreground bg-foreground text-background',
                  current && 'border-mark-foreground bg-mark dark:border-mark',
                )}
              >
                {step.done && <Check className="size-3.5" strokeWidth={3.5} />}
              </span>
              <span className="font-display text-[1.0625rem] font-semibold">
                {labels.stepNames[step.key]}
              </span>
              <span className="col-start-2 text-sm text-muted-foreground">{step.detail}</span>
              <span className="col-start-3 row-span-2 row-start-1 text-xs text-muted-foreground">
                {step.done ? labels.done : labels.toDo}
              </span>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}
