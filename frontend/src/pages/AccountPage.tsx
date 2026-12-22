import { useOutletContext } from 'react-router'
import type { Account } from '#api/auth'
import { Badge } from '#components/ui/badge'
import { usePageTitle } from '#hooks/usePageTitle'
import { texts } from '../texts'

function planName(plan: string) {
  const { plans } = texts.account
  return Object.hasOwn(plans, plan) ? plans[plan as keyof typeof plans] : plan
}

export function AccountPage() {
  const account = useOutletContext<Account>()
  usePageTitle(texts.account.title)

  return (
    <div className="flex max-w-prose flex-col gap-4">
      <h1 className="text-2xl font-semibold">{texts.account.title}</h1>
      <dl className="flex flex-col gap-3">
        <div>
          <dt className="text-sm text-muted-foreground">{texts.account.email}</dt>
          <dd className="break-all">{account.email}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">{texts.account.plan}</dt>
          <dd>
            <Badge variant="secondary">{planName(account.plan)}</Badge>
          </dd>
        </div>
      </dl>
    </div>
  )
}
