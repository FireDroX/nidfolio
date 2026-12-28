import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ReportForm } from '#components/report/ReportForm'
import { ReportSent } from '#components/report/ReportSent'
import { StandalonePage } from '#components/StandalonePage'
import { alertVariants } from '#components/ui/alert'
import { usePageTitle } from '#hooks/usePageTitle'
import { readReportTarget } from '../report/target'
import { reportLanguage, reportTexts, type ReportLanguage } from '../report/texts'

const LANGUAGE_NAMES: Record<ReportLanguage, string> = { fr: 'Français', en: 'English' }

export function ReportPage() {
  const [params] = useSearchParams()
  const language = reportLanguage(params.get('lang'), navigator.languages)
  const texts = reportTexts[language]
  const target = readReportTarget(params)
  const [sentAddress, setSentAddress] = useState<string>()
  usePageTitle(texts.title)

  useEffect(() => {
    const previous = document.documentElement.lang
    document.documentElement.lang = language
    return () => {
      document.documentElement.lang = previous
    }
  }, [language])

  const withLanguage = (code: ReportLanguage) => {
    const next = new URLSearchParams(params)
    next.set('lang', code)
    return { search: `?${next}` }
  }

  return (
    <StandalonePage
      aside={
        <nav aria-label={texts.language} className="flex rounded-md border border-input text-sm">
          {(['fr', 'en'] as const).map((code) => (
            <Link
              key={code}
              to={withLanguage(code)}
              replace
              lang={code}
              aria-current={code === language ? 'true' : undefined}
              className="inline-flex min-h-10 items-center px-3.5 first:rounded-l-[5px] last:rounded-r-[5px] aria-current:bg-foreground aria-current:text-background"
            >
              {LANGUAGE_NAMES[code]}
            </Link>
          ))}
        </nav>
      }
    >
      <h1 className="wrap-anywhere">{texts.title}</h1>
      {target ? (
        <>
          <dl className="flex min-w-0 flex-col gap-1">
            <dt className="text-sm text-muted-foreground">
              {target.project === null ? texts.portfolioTarget : texts.projectTarget}
            </dt>
            <dd className="font-display text-xl font-semibold wrap-anywhere">{target.address}</dd>
          </dl>
          {sentAddress === target.address ? (
            <ReportSent target={target} texts={texts} />
          ) : (
            <>
              <p className="text-muted-foreground">{texts.intro}</p>
              <ReportForm
                key={target.address}
                target={target}
                language={language}
                onSent={() => setSentAddress(target.address)}
              />
            </>
          )}
        </>
      ) : (
        <p className={alertVariants()}>{texts.missingTarget}</p>
      )}
    </StandalonePage>
  )
}
