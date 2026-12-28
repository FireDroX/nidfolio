import { InvalidTemplateException } from '../../common/exceptions/rendering/invalid-template.exception.js';
import { UnavailableTemplateException } from '../../common/exceptions/templates/unavailable-template.exception.js';
import type { Template } from '../entities/template.entity.js';
import type { TemplateRegistryService } from './template-registry.service.js';
import { TemplatesService } from './templates.service.js';

function template(slug: string, minPlan = 'free', available = true): Template {
  return { slug, minPlan, available } as Template;
}

describe('TemplatesService', () => {
  const getTheme = vi.fn();
  const service = new TemplatesService(
    {
      findAll: () =>
        Promise.resolve([
          template('open'),
          template('withdrawn', 'free', false),
          template('paid', 'pro'),
          template('withdrawn-paid', 'pro', false),
        ]),
    },
    { getTheme } as unknown as TemplateRegistryService,
  );

  it('describes a template with the defaults of its theme', () => {
    const defaults = {
      mode: 'auto',
      colors: { dark: { bg: '#000000' }, light: { bg: '#ffffff' } },
      fonts: { display: 'inter', text: 'dm-mono' },
    };
    getTheme.mockReturnValue({ name: 'Theme name', ...defaults });
    expect(
      service.describe({
        id: 3,
        slug: 'withdrawn',
        name: 'Withdrawn',
        available: false,
      } as Template),
    ).toEqual({ slug: 'withdrawn', name: 'Withdrawn', defaults });
    expect(getTheme).toHaveBeenCalledWith('withdrawn');
  });

  it('does not hide a template whose theme cannot be read', () => {
    getTheme.mockImplementation(() => {
      throw new InvalidTemplateException('open', 'theme.json is missing');
    });
    expect(() => service.describe(template('open'))).toThrow(
      InvalidTemplateException,
    );
  });

  it.each([
    ['free', ['open']],
    ['pro', ['open', 'paid']],
    ['unknown', ['open']],
  ])('offers the %s plan %j', async (plan, slugs) => {
    const usable = await service.findUsable(plan);
    expect(usable.map(({ slug }) => slug)).toEqual(slugs);
  });

  it('returns a template the plan can use', async () => {
    await expect(service.getUsable('paid', 'pro')).resolves.toMatchObject({
      slug: 'paid',
    });
  });

  it.each([
    ['nope', 'pro'],
    ['Open', 'free'],
    ['withdrawn', 'free'],
    ['withdrawn-paid', 'pro'],
    ['paid', 'free'],
    ['paid', 'unknown'],
  ])('refuses %s to the %s plan', async (slug, plan) => {
    await expect(service.getUsable(slug, plan)).rejects.toThrow(
      UnavailableTemplateException,
    );
  });
});
