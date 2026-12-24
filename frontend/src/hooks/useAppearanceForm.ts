import { updateAppearance, type AppearanceSettings } from '#api/appearance'
import type { Portfolio } from '#api/portfolio'
import { useEditForm } from '#hooks/useEditForm'
import { useTemplates } from '#hooks/useTemplates'
import { findInvalidColors, isSameConfig, normalizeConfig } from '#lib/appearance-config'
import { usePortfolio } from '../portfolio/usePortfolio'
import { texts } from '../texts'

const toSettings = ({ template, config }: Portfolio): AppearanceSettings => ({
  template: template.slug,
  config: normalizeConfig(config),
})

const isSame = (draft: AppearanceSettings, saved: AppearanceSettings) =>
  draft.template === saved.template && isSameConfig(draft.config, saved.config)

export function useAppearanceForm(portfolio: Portfolio) {
  const { setPortfolio } = usePortfolio()
  const templates = useTemplates()
  const labels = texts.appearance

  const form = useEditForm<AppearanceSettings>({
    initial: () => toSettings(portfolio),
    isSame,
    validate: ({ config }) =>
      Object.fromEntries(findInvalidColors(config).map((key) => [key, labels.colors.invalid])),
    save: async (draft) => {
      const updated = await updateAppearance(draft)
      setPortfolio(updated)
      return toSettings(updated)
    },
    mapServerError: (field) => {
      if (field !== 'template') {
        return undefined
      }
      templates.reload()
      return { template: labels.template.unavailable }
    },
    describeFailure: (error) => (error.field === 'config' ? labels.settings.refused : undefined),
  })

  return { form, templates }
}
