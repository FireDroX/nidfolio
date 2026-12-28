import type { ReactNode } from 'react'
import { useOutletContext } from 'react-router'
import type { Account } from '#api/auth'
import { AccountExport } from '#components/account/AccountExport'
import { DeleteAccountDialog } from '#components/account/DeleteAccountDialog'
import { Badge } from '#components/ui/badge'
import { useAccountExport } from '#hooks/useAccountExport'
import { usePageTitle } from '#hooks/usePageTitle'
import { usePortfolio } from '../portfolio/usePortfolio'
import { texts } from '../texts'

function planName(plan: string) {
  const { plans } = texts.account
  return Object.hasOwn(plans, plan) ? plans[plan as keyof typeof plans] : plan
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t pt-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

export function AccountPage() {
  const account = useOutletContext<Account>()
  const { portfolio } = usePortfolio()
  const { state: exportState, start: startExport } = useAccountExport()
  const githubLogin = account.signInMethods.find(({ provider }) => provider === 'github')?.login
  usePageTitle(texts.account.title)

  return (
    <div className="flex max-w-prose flex-col gap-6">
      <h1 className="text-2xl font-semibold">{texts.account.title}</h1>
      <Section title={texts.account.identity}>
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
          <div>
            <dt className="text-sm text-muted-foreground">{texts.account.github}</dt>
            <dd className="break-all">{githubLogin || texts.account.githubUnknown}</dd>
          </div>
        </dl>
      </Section>
      <Section title={texts.account.export.heading}>
        <p className="text-sm">{texts.account.export.intro}</p>
        <AccountExport state={exportState} onStart={startExport} />
      </Section>
      <Section title={texts.account.deletion.heading}>
        <p className="text-sm">{texts.account.deletion.intro}</p>
        <DeleteAccountDialog
          account={account}
          portfolio={portfolio}
          exportState={exportState}
          onExport={startExport}
        />
      </Section>
    </div>
  )
}
