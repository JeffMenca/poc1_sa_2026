import { beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
});

describe('eventLog', () => {
  it('starts empty', async () => {
    const { getEvents } = await import('./eventLog');
    expect(getEvents()).toEqual([]);
  });

  it('prepends new events and assigns increasing ids with a timestamp', async () => {
    const { pushEvent, getEvents } = await import('./eventLog');

    pushEvent({ method: 'GET', path: '/a', status: 200, ok: true, mode: 'session', servedBy: 'api-1' });
    pushEvent({ method: 'POST', path: '/b', status: 201, ok: true, mode: 'session', servedBy: 'api-1' });

    const events = getEvents();
    expect(events).toHaveLength(2);
    expect(events[0].path).toBe('/b');
    expect(events[1].path).toBe('/a');
    expect(events[1].id).toBeLessThan(events[0].id);
    expect(events[0].at).toEqual(expect.any(String));
  });

  it('keeps only the most recent 60 events', async () => {
    const { pushEvent, getEvents } = await import('./eventLog');

    for (let i = 0; i < 65; i += 1) {
      pushEvent({ method: 'GET', path: `/n/${i}`, status: 200, ok: true, mode: 'jwt', servedBy: 'api-1' });
    }

    const events = getEvents();
    expect(events).toHaveLength(60);
    expect(events[0].path).toBe('/n/64');
  });

  it('clearEvents empties the log', async () => {
    const { pushEvent, clearEvents, getEvents } = await import('./eventLog');

    pushEvent({ method: 'GET', path: '/a', status: 200, ok: true, mode: 'session', servedBy: 'api-1' });
    clearEvents();

    expect(getEvents()).toEqual([]);
  });

  it('notifies subscribers on push and on clear, and unsubscribe stops further notifications', async () => {
    const { pushEvent, clearEvents, subscribeEvents } = await import('./eventLog');
    const listener = vi.fn();
    const unsubscribe = subscribeEvents(listener);

    pushEvent({ method: 'GET', path: '/a', status: 200, ok: true, mode: 'session', servedBy: 'api-1' });
    expect(listener).toHaveBeenCalledTimes(1);

    clearEvents();
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    pushEvent({ method: 'GET', path: '/b', status: 200, ok: true, mode: 'session', servedBy: 'api-1' });
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
