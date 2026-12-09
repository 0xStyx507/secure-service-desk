import { ConfigService } from '@nestjs/config';
import { QueueRecoveryService } from './queue-recovery.service';

function queryResult(rows: unknown[]) {
  return {
    sort: () => ({
      limit: () => ({
        select: () => ({
          lean: () => ({
            exec: jest.fn().mockResolvedValue(rows),
          }),
        }),
        exec: jest.fn().mockResolvedValue(rows),
      }),
    }),
  };
}

function setup({
  notifications = [],
  reports = [],
  outbox = [],
}: { notifications?: unknown[]; reports?: unknown[]; outbox?: unknown[] } = {}) {
  const model = (rows: unknown[]) => ({ find: jest.fn().mockReturnValue(queryResult(rows)) });
  const notificationsQueue = { add: jest.fn().mockResolvedValue({}) };
  const reportsQueue = { add: jest.fn().mockResolvedValue({}) };
  const outboxService = { markDispatched: jest.fn().mockResolvedValue(undefined) };

  const service = new QueueRecoveryService(
    model(notifications) as never,
    model(reports) as never,
    model(outbox) as never,
    notificationsQueue as never,
    reportsQueue as never,
    new ConfigService(),
    outboxService as never,
  );

  return { service, notificationsQueue, reportsQueue, outboxService };
}

describe('QueueRecoveryService', () => {
  it('reports partial enqueue failures instead of treating the cycle as successful', async () => {
    const { service, notificationsQueue, reportsQueue } = setup({
      notifications: [{ _id: 'notification-1' }],
      reports: [{ _id: 'report-1', requestedBy: 'actor-1' }],
    });
    notificationsQueue.add.mockRejectedValueOnce(new Error('Redis write failed'));

    await expect(service.recover()).rejects.toThrow(
      'Queue recovery failed to enqueue 1 pending job(s).',
    );
    expect(reportsQueue.add).toHaveBeenCalledTimes(1);
  });

  it('keeps an outbox event pending if enqueue fails and reuses the job ID on retry', async () => {
    const { service, notificationsQueue, outboxService } = setup({
      outbox: [
        { id: 'event-1', payload: { notificationId: 'notification-1' }, aggregateId: 'fallback' },
      ],
    });
    notificationsQueue.add.mockRejectedValueOnce(new Error('Redis temporarily unavailable'));

    await expect(service.recover()).rejects.toThrow('failed to enqueue 1 pending job(s)');
    expect(outboxService.markDispatched).not.toHaveBeenCalled();

    await expect(service.recover()).resolves.toBeUndefined();
    const job = [
      'deliver-internal',
      { notificationId: 'notification-1' },
      expect.objectContaining({ jobId: 'notification-notification-1' }),
    ];
    expect(notificationsQueue.add).toHaveBeenCalledTimes(2);
    expect(notificationsQueue.add).toHaveBeenNthCalledWith(1, ...job);
    expect(notificationsQueue.add).toHaveBeenNthCalledWith(2, ...job);
    expect(outboxService.markDispatched).toHaveBeenCalledTimes(1);
    expect(outboxService.markDispatched).toHaveBeenCalledWith('event-1');
  });

  it('falls back to the aggregate ID when the outbox payload has no notification ID', async () => {
    const { service, notificationsQueue, outboxService } = setup({
      outbox: [{ id: 'event-2', payload: {}, aggregateId: 'notification-2' }],
    });

    await service.recover();

    expect(notificationsQueue.add).toHaveBeenCalledWith(
      'deliver-internal',
      { notificationId: 'notification-2' },
      expect.objectContaining({ jobId: 'notification-notification-2' }),
    );
    expect(outboxService.markDispatched).toHaveBeenCalledWith('event-2');
  });

  it('reports a malformed outbox event without dispatching it', async () => {
    const { service, notificationsQueue, outboxService } = setup({
      outbox: [{ payload: { notificationId: 'notification-3' }, aggregateId: 'notification-3' }],
    });

    await expect(service.recover()).rejects.toMatchObject({
      errors: [new Error('Outbox event identifier is missing.')],
    });
    expect(notificationsQueue.add).not.toHaveBeenCalled();
    expect(outboxService.markDispatched).not.toHaveBeenCalled();
  });
});
