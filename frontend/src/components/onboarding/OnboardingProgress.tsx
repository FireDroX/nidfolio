import { Check } from 'lucide-react'
import { cn } from '#lib/utils'
import { texts } from '../../texts'

const BOXES = {
  done: 'border-foreground bg-foreground text-background',
  current: 'border-foreground',
  todo: 'border-input',
}

export function OnboardingProgress({ step }: { step: 1 | 2 }) {
  const { names, states } = texts.onboarding.progress

  return (
    <ol className="grid grid-cols-2 gap-3">
      {[names.username, names.template].map((name, index) => {
        const position = index + 1
        const state = position < step ? 'done' : position === step ? 'current' : 'todo'
        return (
          <li
            key={name}
            aria-current={state === 'current' ? 'step' : undefined}
            className="flex min-w-0 items-center gap-2.5"
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-5.5 shrink-0 items-center justify-center rounded-sm border-2',
                BOXES[state],
              )}
            >
              {state === 'done' && <Check className="size-3.5" strokeWidth={3.5} />}
            </span>
            <span className="min-w-0">
              <span className="block font-display font-semibold">{name}</span>
              <span className="block text-xs text-muted-foreground">{states[state]}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
