import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ReportForm } from '#components/report/ReportForm'
import { ReportSent } from '#components/report/ReportSent'
import { usePageTitle } from '#hooks/usePageTitle'
import { APP_NAME } from '../config'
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
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <p className="min-w-0 font-semibold wrap-anywhere">{APP_NAME}</p>
        <nav aria-label={texts.language} className="flex text-sm">
          {(['fr', 'en'] as const).map((code) => (
            <Link
              key={code}
              to={withLanguage(code)}
              replace
              lang={code}
              aria-current={code === language ? 'true' : undefined}
              className="inline-flex h-10 items-center px-2 underline-offset-4 hover:underline aria-current:font-semibold aria-current:underline"
            >
              {LANGUAGE_NAMES[code]}
            </Link>
          ))}
        </nav>
      </div>
      <h1 className="text-2xl font-semibold break-words">{texts.title}</h1>
      {target ? (
        <>
          <dl className="flex min-w-0 flex-col gap-1">
            <dt className="text-sm text-muted-foreground">
              {target.project === null ? texts.portfolioTarget : texts.projectTarget}
            </dt>
            <dd className="font-medium wrap-anywhere">{target.address}</dd>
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
        <p>{texts.missingTarget}</p>
      )}
    </main>
  )
}
