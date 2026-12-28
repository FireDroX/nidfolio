import type { TemplateDefaults } from '#api/portfolio'
import { findLowContrasts } from '#lib/contrast'
import { texts } from '../../texts'

const roundedDown = (ratio: number) => (Math.floor(ratio * 10) / 10).toFixed(1).replace('.', ',')

interface ContrastWarningsProps {
  theme: TemplateDefaults
  defaults: TemplateDefaults
}

export function ContrastWarnings({ theme, defaults }: ContrastWarningsProps) {
  const { contrast, colors } = texts.appearance
  const warnings = findLowContrasts(theme.colors, theme.mode, defaults.colors)

  return (
    <div aria-live="polite" className="text-sm empty:sr-only">
      {warnings.length > 0 && (
        <div className="flex flex-col gap-1 rounded-md border border-destructive px-3.5 py-3">
          <p className="font-semibold">{contrast.heading}</p>
          <ul className="list-disc pl-5">
            {warnings.map(({ scheme, text, background, ratio }) => (
              <li key={`${scheme}.${text}.${background}`}>
                {contrast.line(
                  colors.legends[scheme],
                  contrast.color(colors.names[text], theme.colors[scheme][text]),
                  contrast.color(colors.names[background], theme.colors[scheme][background]),
                  roundedDown(ratio),
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
