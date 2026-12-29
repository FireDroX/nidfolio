import { FeedbackNotFoundException } from '../../common/exceptions/feedback/feedback-not-found.exception.js';
import type { FeedbackRepository } from '../persistence/feedback.repository.js';
import { FeedbackService } from './feedback.service.js';

describe('FeedbackService', () => {
  const record = vi.fn();
  const findPage = vi.fn();
  const findById = vi.fn();
  const findByUser = vi.fn();
  const resolveOpen = vi.fn();
  const service = new FeedbackService({
    record,
    findPage,
    findById,
    findByUser,
    resolveOpen,
  } satisfies FeedbackRepository);

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('records the message of the account, trimmed and well formed', async () => {
    await service.submit(7, {
      page: '/projects',
      message: ' \n Stuck \ud800 here \n ',
    });
    expect(record).toHaveBeenCalledExactlyOnceWith({
      userId: 7,
      page: '/projects',
      message: 'Stuck \ufffd here',
      browser: null,
      system: null,
    });
  });

  it('records the browser and the system it was sent with', async () => {
    await service.submit(7, {
      page: '/projects',
      message: 'Stuck',
      browser: 'Edge 141',
      system: 'Windows',
    });
    expect(record).toHaveBeenCalledExactlyOnceWith({
      userId: 7,
      page: '/projects',
      message: 'Stuck',
      browser: 'Edge 141',
      system: 'Windows',
    });
  });

  it('lists a page of 20 messages of a state', async () => {
    const items = [{ id: 1 }];
    findPage.mockResolvedValue([items, 21]);
    await expect(service.list({ status: 'open', page: 2 })).resolves.toEqual({
      items,
      total: 21,
      page: 2,
      pageSize: 20,
    });
    expect(findPage).toHaveBeenCalledExactlyOnceWith({
      status: 'open',
      page: 2,
      pageSize: 20,
    });
  });

  it('marks a message handled now and answers it', async () => {
    const found = { id: 3 };
    findById.mockResolvedValue(found);
    await expect(service.resolve(3)).resolves.toBe(found);
    expect(resolveOpen).toHaveBeenCalledExactlyOnceWith(3, expect.any(Date));
  });

  it('refuses to resolve an unknown message', async () => {
    findById.mockResolvedValue(null);
    await expect(service.resolve(3)).rejects.toBeInstanceOf(
      FeedbackNotFoundException,
    );
  });

  it('gives the messages of an account', async () => {
    const messages = [{ id: 1 }];
    findByUser.mockResolvedValue(messages);
    await expect(service.findOwn(7)).resolves.toBe(messages);
    expect(findByUser).toHaveBeenCalledExactlyOnceWith(7);
  });
});
