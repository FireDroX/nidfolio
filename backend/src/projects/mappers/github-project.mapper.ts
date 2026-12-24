import type { GithubRepositoryDetails } from '../../auth/services/github-repositories-client.service.js';
import type { Locale } from '../../portfolios/entities/localized-text.js';
import {
  DESCRIPTION_LENGTH,
  MAX_TECHNOLOGIES,
  NAME_LENGTH,
  TECHNOLOGY_LENGTH,
} from '../dto/create-project.dto.js';
import type { NewProject } from '../persistence/project.repository.js';
import { toProjectSlug } from '../project-slug.js';
import { isWebAddress } from '../web-address.js';

const CONTROLS = /\p{Cc}/gu;
const CONTROLS_BUT_LINE_BREAKS = /(?![\n\r])\p{Cc}/gu;

function clean(text: string, maxLength: number, controls = CONTROLS): string {
  const cleaned = text.toWellFormed().replace(controls, ' ').trim();
  return [...cleaned].slice(0, maxLength).join('').trimEnd();
}

export function toGithubProject(
  { name, description, homepage, url, languages }: GithubRepositoryDetails,
  publicId: string,
  locale: Locale,
): NewProject {
  const projectName = clean(name, NAME_LENGTH);
  const text = clean(
    description ?? '',
    DESCRIPTION_LENGTH,
    CONTROLS_BUT_LINE_BREAKS,
  );
  const address = homepage?.trim() ?? '';
  return {
    publicId,
    slug: toProjectSlug(projectName, publicId),
    source: 'github',
    name: projectName,
    description: text === '' ? {} : { [locale]: text },
    type: null,
    stack: languages
      .map((language) => clean(language, TECHNOLOGY_LENGTH))
      .filter((language) => language !== '')
      .slice(0, MAX_TECHNOLOGIES),
    contributors: [],
    repoUrl: url,
    demoUrl: isWebAddress(address) ? address : null,
    published: true,
    featured: false,
  };
}
