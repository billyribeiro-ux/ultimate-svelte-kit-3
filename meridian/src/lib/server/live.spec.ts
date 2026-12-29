import { describe, it, expect } from 'vitest';
import { Mailbox, needsRead, subscribe, publish, watchers } from './live.ts';

describe('per-subscriber snapshot reuse', () => {
	it('never reuses on a cache miss, version change, document signal or rollback', () => {
		expect(needsRead('presence', undefined, 1, true)).toBe(true);
		expect(needsRead('presence', 1, 2, true)).toBe(true);
		expect(needsRead('document', 2, 2, true)).toBe(true);
		expect(needsRead('presence', 2, 2, false)).toBe(true);
		expect(needsRead('presence', 2, 2, true)).toBe(false);
	});
	it('retains edits across a burst in either order and releases the listener', async () => {
		const box = new Mailbox();
		const leave = subscribe('room', (event) => box.put(event));
		publish('room', 'presence');
		publish('room');
		publish('room', 'presence');
		expect(await box.next()).toBe('document');
		const waiting = box.next();
		publish('room', 'presence');
		expect(await waiting).toBe('presence');
		leave();
		expect(watchers('room')).toBe(0);
		const last = box.next();
		box.close();
		box.put('document');
		expect(await last).toBeNull();
	});
});
