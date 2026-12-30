import { Queue } from '../../advanced/relay/src/lib/server/queue.ts';
const queue = new Queue(process.argv[2]!);
process.once('message', () => {
	const result = queue.run({
		type: 'claim',
		worker: process.argv[3] === 'North' ? 'North' : 'South'
	});
	queue.close();
	process.send!(result);
});
process.send!('ready');
