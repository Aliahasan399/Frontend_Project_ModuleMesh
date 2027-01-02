import { describe, expect, it, vi } from 'vitest';
import { EventBus, validateEvent } from '../index';

describe('validateEvent', () => {
  it('accepts a valid task.created event', () => {
    const result = validateEvent({
      type: 'task.created',
      payload: { taskId: 'task-1', projectId: 'proj-1', title: 'Add event boundary' },
      source: 'workspace',
      destination: 'all',
    });
    expect(result.ok).toBe(true);
  });

  it('rejects an unknown event type', () => {
    const result = validateEvent({
      type: 'not.a.real.event',
      payload: {},
      source: 'host',
      destination: 'all',
    });
    expect(result.ok).toBe(false);
  });

  it('rejects a payload that violates the contract', () => {
    const result = validateEvent({
      type: 'task.created',
      payload: { taskId: 'task-1', projectId: 'proj-1', title: 42 },
      source: 'workspace',
      destination: 'all',
    });
    expect(result.ok).toBe(false);
  });

  it('rejects an invalid envelope source', () => {
    const result = validateEvent({
      type: 'task.created',
      payload: { taskId: 't', projectId: 'p', title: 'x' },
      source: 'not-a-source',
      destination: 'all',
    });
    expect(result.ok).toBe(false);
  });
});

describe('EventBus', () => {
  it('publishes a valid event and notifies subscribers', () => {
    const bus = new EventBus({ now: () => new Date('2027-01-01T00:00:00.000Z') });
    const listener = vi.fn();
    bus.subscribe(listener);
    const event = bus.publish({
      type: 'experiment.event',
      payload: { note: 'hello' },
      source: 'operator',
      destination: 'all',
    });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(event.type).toBe('experiment.event');
    expect(bus.getHistory()).toHaveLength(1);
  });

  it('throws on invalid input for publish but records a failure', () => {
    const bus = new EventBus();
    const failureListener = vi.fn();
    bus.subscribeToFailures(failureListener);
    expect(() =>
      bus.publish({
        type: 'task.created',
        payload: { taskId: 't', projectId: 'p', title: 42 },
        source: 'workspace',
        destination: 'all',
      }),
    ).toThrow();
    expect(failureListener).toHaveBeenCalledTimes(1);
  });

  it('tryPublish returns null for invalid input instead of throwing', () => {
    const bus = new EventBus();
    const result = bus.tryPublish({
      type: 'task.created',
      payload: { taskId: 't', projectId: 'p', title: 42 },
      source: 'workspace',
      destination: 'all',
    });
    expect(result).toBeNull();
  });

  it('an exception in one subscriber does not stop others', () => {
    const bus = new EventBus();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const second = vi.fn();
    bus.subscribe(() => {
      throw new Error('subscriber blew up');
    });
    bus.subscribe(second);
    bus.publish({
      type: 'experiment.event',
      payload: { note: 'hello' },
      source: 'operator',
      destination: 'all',
    });
    expect(second).toHaveBeenCalledTimes(1);
    errorSpy.mockRestore();
  });

  it('caps history at 300 events', () => {
    const bus = new EventBus();
    for (let index = 0; index < 320; index += 1) {
      bus.publish({
        type: 'experiment.event',
        payload: { note: `note-${index}` },
        source: 'operator',
        destination: 'all',
      });
    }
    expect(bus.getHistory()).toHaveLength(300);
  });

  it('clear empties the history', () => {
    const bus = new EventBus();
    bus.publish({
      type: 'experiment.event',
      payload: { note: 'x' },
      source: 'operator',
      destination: 'all',
    });
    bus.clear();
    expect(bus.getHistory()).toHaveLength(0);
  });

  it('refuses to replay a domain-changing event', () => {
    const bus = new EventBus();
    const event = bus.publish({
      type: 'task.created',
      payload: { taskId: 'task-1', projectId: 'proj-1', title: 'Add event boundary' },
      source: 'workspace',
      destination: 'all',
    });
    expect(() => bus.replay(event.id)).toThrow();
  });

  it('replays a read-only event and marks it', () => {
    const bus = new EventBus();
    const event = bus.publish({
      type: 'experiment.event',
      payload: { note: 'replay me' },
      source: 'operator',
      destination: 'all',
    });
    const replayed = bus.replay(event.id);
    expect(replayed.replayed).toBe(true);
    expect(bus.getHistory()).toHaveLength(2);
  });
});
