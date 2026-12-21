import { Ajv2020 } from 'ajv/dist/2020.js';
import { InvalidPortfolioConfigException } from '../../common/exceptions/rendering/invalid-portfolio-config.exception.js';
import { InvalidTemplateException } from '../../common/exceptions/rendering/invalid-template.exception.js';
import portfolioConfigSchema from './portfolio-config.schema.json' with { type: 'json' };
import type { PortfolioConfig, Theme } from './theme.interface.js';
import themeSchema from './theme.schema.json' with { type: 'json' };

const ajv = new Ajv2020();
const isPortfolioConfig = ajv.compile<PortfolioConfig>(portfolioConfigSchema);
const isTheme = ajv.compile<Theme>(themeSchema);

export function parsePortfolioConfig(value: unknown): PortfolioConfig {
  if (!isPortfolioConfig(value)) {
    throw new InvalidPortfolioConfigException(
      ajv.errorsText(isPortfolioConfig.errors),
    );
  }
  return value;
}

export function parseTheme(slug: string, value: unknown): Theme {
  if (!isTheme(value)) {
    throw new InvalidTemplateException(slug, ajv.errorsText(isTheme.errors));
  }
  return value;
}
