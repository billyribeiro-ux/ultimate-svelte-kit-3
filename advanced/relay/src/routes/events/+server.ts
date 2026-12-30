import { queue } from '../../lib/server/instance.ts';
import type { RequestHandler } from './$types';

// A notification contains only a watermark. Reconnects always receive the current version.
export const GET: RequestHandler = ({ request }) => {
	const encoder = new TextEncoder();
	let stop: () => void = () => {};
	const stream = new ReadableStream<Uint8Array>({
		start(controller) {
			let last = -1;
			const timer = setInterval(publish, 500);
			function publish() {
				if ((controller.desiredSize ?? 0) <= 0) return;
				try {
					const version = queue().version();
					if (version !== last) {
						controller.enqueue(encoder.encode('data: ' + version + '\n\n'));
						last = version;
					}
				} catch (error) {
					stop();
					controller.error(error);
				}
			}
			const abort = () => {
				stop();
				controller.close();
			};
			stop = () => {
				clearInterval(timer);
				request.signal.removeEventListener('abort', abort);
			};
			if (request.signal.aborted) abort();
			else {
				request.signal.addEventListener('abort', abort, { once: true });
				publish();
			}
		},
		cancel() {
			stop();
		}
	});
	return new Response(stream, {
		headers: {
			'content-type': 'text/event-stream',
			'cache-control': 'no-store, no-transform',
			'x-accel-buffering': 'no'
		}
	});
};
