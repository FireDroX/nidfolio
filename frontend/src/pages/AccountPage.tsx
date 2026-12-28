import { useId, type ReactNode } from 'react'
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
  const headingId = useId()

  return (
    <section aria-labelledby={headingId} className="mt-9 border-t pt-5">
      <h2 id={headingId}>{title}</h2>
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
    <div className="max-w-176">
      <h1>{texts.account.title}</h1>
      <Section title={texts.account.identity}>
        <dl className="mt-4 flex flex-col gap-3">
          <div>
            <dt className="text-sm text-muted-foreground">{texts.account.email}</dt>
            <dd className="wrap-anywhere">{account.email}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">{texts.account.plan}</dt>
            <dd>
              <Badge variant="outline">{planName(account.plan)}</Badge>
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">{texts.account.github}</dt>
            <dd className="wrap-anywhere">{githubLogin || texts.account.githubUnknown}</dd>
          </div>
        </dl>
      </Section>
      <Section title={texts.account.export.heading}>
        <p className="mt-3 mb-4 max-w-[60ch]">{texts.account.export.intro}</p>
        <AccountExport state={exportState} onStart={startExport} />
      </Section>
      <Section title={texts.account.deletion.heading}>
        <p className="mt-3 mb-4 max-w-[60ch]">{texts.account.deletion.intro}</p>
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
