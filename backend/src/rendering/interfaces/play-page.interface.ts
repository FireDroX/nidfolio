import type { Locale } from '../../portfolios/entities/localized-text.js';
import type { PageInfo, ProjectContext } from './site-context.interface.js';

export interface PlayPageContext {
  locale: Locale;
  page: PageInfo;
  share_url: string;
  t: Record<string, string>;
  project: ProjectContext;
  portfolio: { label: string; url: string };
  report: { url: string; label: string; name: string } | null;
  script_required: string;
}
