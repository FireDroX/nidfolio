import { UnavailableTemplateException } from '../../common/exceptions/templates/unavailable-template.exception.js';
import type { Template } from '../entities/template.entity.js';
import { TemplatesService } from './templates.service.js';

function template(slug: string, minPlan = 'free', available = true): Template {
  return { slug, minPlan, available } as Template;
}

describe('TemplatesService', () => {
  const service = new TemplatesService({
    findAll: () =>
      Promise.resolve([
        template('open'),
        template('withdrawn', 'free', false),
        template('paid', 'pro'),
        template('withdrawn-paid', 'pro', false),
      ]),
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
