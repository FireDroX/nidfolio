import { Ajv2020 } from 'ajv/dist/2020.js';
import { InvalidPortfolioConfigException } from '../../common/exceptions/rendering/invalid-portfolio-config.exception.js';
import { InvalidTemplateException } from '../../common/exceptions/rendering/invalid-template.exception.js';
import cvSchema from './cv.schema.json' with { type: 'json' };
import portfolioConfigSchema from './portfolio-config.schema.json' with { type: 'json' };
import type { CvTheme, PortfolioConfig, Theme } from './theme.interface.js';
import themeSchema from './theme.schema.json' with { type: 'json' };

const ajv = new Ajv2020();
const isPortfolioConfig = ajv.compile<PortfolioConfig>(portfolioConfigSchema);
const isTheme = ajv.compile<Theme>(themeSchema);
const isCvTheme = ajv.compile<CvTheme>(cvSchema);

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

export function parseCvTheme(slug: string, value: unknown): CvTheme {
  if (!isCvTheme(value)) {
    throw new InvalidTemplateException(
      slug,
      ajv.errorsText(isCvTheme.errors, { dataVar: 'cv.json' }),
    );
  }
  return value;
}
