import type { PlayPageContext } from '../interfaces/play-page.interface.js';
import type {
  ProjectContext,
  SiteContext,
} from '../interfaces/site-context.interface.js';
import { MESSAGES } from '../messages/messages.js';
import { playPath, publicAddresses } from './site-addresses.js';

export function toPlayPageContext(
  context: SiteContext,
  project: ProjectContext,
): PlayPageContext {
  const { locale, page, report } = context;
  const messages = MESSAGES[locale];
  const shared = new URL(page.canonical_url);
  shared.pathname = playPath(
    publicAddresses(context.username).basePath,
    project.slug,
  );
  return {
    locale,
    page,
    share_url: shared.href,
    t: context.t,
    project,
    portfolio: {
      label: messages.play_portfolio(context.profile.name),
      url: context.nav.find(({ key }) => key === 'home')!.url,
    },
    report: report && {
      url: report.url,
      label: messages.play_report,
      name: report.label,
    },
    script_required: messages.play_script_required,
  };
}
