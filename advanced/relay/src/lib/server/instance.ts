import { Queue } from './queue.ts';

let store: Queue | undefined;
export function queue() {
	return (store ??= new Queue(process.env.RELAY_DB || 'relay.db'));
}
