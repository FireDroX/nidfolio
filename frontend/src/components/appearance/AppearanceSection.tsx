import { useId } from 'react'
import {
  COLOR_NAMES,
  FONT_ROLES,
  OPTIONAL_PAGES,
  SCHEMES,
  THEME_FONTS,
  THEME_MODES,
  type ColorName,
  type PortfolioConfig,
  type Scheme,
  type Template,
  type ThemeFont,
  type ThemeMode,
} from '#api/portfolio'
import { ApiErrorMessage } from '#components/ApiErrorMessage'
import { EditSection } from '#components/form/EditSection'
import { Field } from '#components/form/Field'
import { TemplateCard } from '#components/onboarding/TemplateCard'
import { Button } from '#components/ui/button'
import { NativeSelect } from '#components/ui/native-select'
import type { useAppearanceForm } from '#hooks/useAppearanceForm'
import { colorKey, effectiveTheme, normalizeConfig, resetToTemplate } from '#lib/appearance-config'
import { texts } from '../../texts'
import { ColorField } from './ColorField'
import { ContrastWarnings } from './ContrastWarnings'
import { SwitchField } from './SwitchField'

type AppearanceSectionProps = ReturnType<typeof useAppearanceForm> & {
  savedTemplate: Template
  saveDescribedBy?: string
}

export function AppearanceSection({
  form,
  templates,
  savedTemplate,
  saveDescribedBy,
}: AppearanceSectionProps) {
  const templateErrorId = useId()
  const { draft, saved, errors, change, formRef, dirty } = form
  const { config } = draft
  const labels = texts.appearance

  const listed = templates.state.status === 'ready' ? templates.state.templates : []
  const options = listed.some(({ slug }) => slug === savedTemplate.slug)
    ? listed
    : [savedTemplate, ...listed]
  const { defaults } = options.find(({ slug }) => slug === draft.template) ?? savedTemplate
  const theme = effectiveTheme(defaults, config)

  const configure = (next: PortfolioConfig, ...cleared: string[]) =>
    change({ ...draft, config: normalizeConfig(next) }, ...cleared)

  const paint = (scheme: Scheme, name: ColorName, value: string | undefined) =>
    configure(
      {
        ...config,
        colors: { ...config.colors, [scheme]: { ...config.colors?.[scheme], [name]: value } },
      },
      colorKey(scheme, name),
    )

  const cancel = () => {
    formRef.current?.querySelector<HTMLElement>('[type="submit"]')?.focus()
    change(saved, ...Object.keys(errors))
  }

  return (
    <EditSection
      title={labels.settings.heading}
      saveLabel={labels.settings.save}
      saveDescribedBy={saveDescribedBy}
      form={form}
      saveVariant={dirty ? 'mark' : 'outline'}
      onCancel={dirty ? cancel : undefined}
    >
      <div className="flex flex-col gap-6">
        <fieldset
          data-invalid={errors.template ? true : undefined}
          tabIndex={errors.template ? -1 : undefined}
          aria-describedby={errors.template ? templateErrorId : undefined}
          className="flex min-w-0 flex-col gap-2"
        >
          <legend className="mb-2">{labels.template.legend}</legend>
          <div className="grid grid-cols-2 gap-3">
            {options.map((template) => (
              <TemplateCard
                key={template.slug}
                template={template}
                checked={template.slug === draft.template}
                onSelect={() => change({ ...draft, template: template.slug }, 'template')}
              />
            ))}
          </div>
          {errors.template && (
            <p id={templateErrorId} className="text-sm font-semibold text-destructive">
              {errors.template}
            </p>
          )}
        </fieldset>
        {templates.state.status === 'loading' && (
          <p className="text-sm text-muted-foreground">{labels.template.loading}</p>
        )}
        {templates.state.status === 'error' && (
          <>
            <ApiErrorMessage error={templates.state.error} />
            <Button
              type="button"
              variant="outline"
              className="self-start"
              onClick={templates.retry}
            >
              {texts.common.retry}
            </Button>
          </>
        )}

        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10.625rem),1fr))] items-start gap-4">
          <Field label={labels.mode.label}>
            {(control) => (
              <NativeSelect
                {...control}
                value={config.mode ?? ''}
                onChange={(event) =>
                  configure({
                    ...config,
                    mode: (event.target.value || undefined) as ThemeMode | undefined,
                  })
                }
              >
                <option value="">
                  {labels.mode.fromTemplate(labels.mode.options[defaults.mode])}
                </option>
                {THEME_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {labels.mode.options[mode]}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          {FONT_ROLES.map((role) => (
            <Field key={role} label={labels.fonts.labels[role]}>
              {(control) => (
                <NativeSelect
                  {...control}
                  value={config.fonts?.[role] ?? ''}
                  onChange={(event) =>
                    configure({
                      ...config,
                      fonts: {
                        ...config.fonts,
                        [role]: (event.target.value || undefined) as ThemeFont | undefined,
                      },
                    })
                  }
                >
                  <option value="">
                    {labels.fonts.fromTemplate(labels.fonts.options[defaults.fonts[role]])}
                  </option>
                  {THEME_FONTS.map((font) => (
                    <option key={font} value={font}>
                      {labels.fonts.options[font]}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
          ))}
        </div>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11.875rem),1fr))] items-start gap-x-5 gap-y-6">
          {SCHEMES.map((scheme) => (
            <fieldset key={scheme} className="flex min-w-0 flex-col gap-3">
              <legend className="mb-2">{labels.colors.legends[scheme]}</legend>
              {theme.mode !== 'auto' && theme.mode !== scheme && (
                <p className="text-sm text-muted-foreground">{labels.colors.unused}</p>
              )}
              {COLOR_NAMES.map((name) => (
                <ColorField
                  key={name}
                  label={labels.colors.names[name]}
                  value={config.colors?.[scheme]?.[name]}
                  fallback={defaults.colors[scheme][name]}
                  error={errors[colorKey(scheme, name)]}
                  onChange={(value) => paint(scheme, name, value)}
                />
              ))}
            </fieldset>
          ))}
        </div>
        <ContrastWarnings theme={theme} defaults={defaults} />

        <fieldset className="flex min-w-0 flex-col gap-1">
          <legend className="mb-1">{labels.pages.legend}</legend>
          <p className="text-sm text-muted-foreground">{labels.pages.home}</p>
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            {OPTIONAL_PAGES.map((page) => (
              <SwitchField
                key={page}
                label={labels.pages.names[page]}
                checked={config.pages?.[page] !== false}
                onChange={(shown) =>
                  configure({ ...config, pages: { ...config.pages, [page]: shown } })
                }
              />
            ))}
          </div>
        </fieldset>
        <SwitchField
          label={labels.achievements.label}
          hint={labels.achievements.hint}
          checked={config.achievements === true}
          onChange={(achievements) => configure({ ...config, achievements })}
        />

        <Button
          type="button"
          variant="link"
          className="self-start"
          onClick={() => configure(resetToTemplate(config), ...Object.keys(errors))}
        >
          {labels.settings.reset}
        </Button>
      </div>
    </EditSection>
  )
}
