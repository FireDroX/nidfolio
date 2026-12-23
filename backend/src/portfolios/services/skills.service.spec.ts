import { SkillNotFoundException } from '../../common/exceptions/portfolios/skill-not-found.exception.js';
import type { SkillRepository } from '../persistence/skill.repository.js';
import { SkillsService } from './skills.service.js';

describe('SkillsService', () => {
  const skills = {
    findAll: vi.fn(),
    findOne: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    reorder: vi.fn(),
    delete: vi.fn(),
  } satisfies SkillRepository;
  const service = new SkillsService(skills);

  beforeEach(() => vi.resetAllMocks());

  it('trims the category and the name', async () => {
    await service.create(3, { category: ' Langages ', name: ' C ' });
    expect(skills.create).toHaveBeenCalledWith(3, {
      category: 'Langages',
      name: 'C',
    });
  });

  it('only changes what is sent', async () => {
    await service.update(3, '4', { name: ' Go ' });
    await service.update(3, '4', { category: ' Outils ' });
    expect(skills.update.mock.calls).toEqual([
      [3, 4, { name: 'Go' }],
      [3, 4, { category: 'Outils' }],
    ]);
  });

  it.each(['0', '01', '-1', 'abc', '12345678901'])(
    'finds no skill under the identifier %j',
    async (id) => {
      for (const call of [
        () => service.get(3, id),
        () => service.update(3, id, { name: 'Go' }),
        () => service.delete(3, id),
      ]) {
        await expect(call()).rejects.toThrow(SkillNotFoundException);
      }
      expect(skills.findOne).not.toHaveBeenCalled();
      expect(skills.update).not.toHaveBeenCalled();
      expect(skills.delete).not.toHaveBeenCalled();
    },
  );

  it('reports a skill the portfolio does not have', async () => {
    skills.findOne.mockResolvedValue(null);
    await expect(service.get(3, '4')).rejects.toThrow(SkillNotFoundException);
    expect(skills.findOne).toHaveBeenCalledWith(3, 4);
  });
});
