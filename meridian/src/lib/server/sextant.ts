import { ExportResultCode, type ExportResult } from '@opentelemetry/core';
import type { ReadableSpan, SpanExporter } from '@opentelemetry/sdk-trace';

const ms = ([seconds, nanos]: readonly [number, number]) => seconds * 1000 + nanos / 1e6;

// Send a closed list of measurements. Arbitrary span attributes may contain
// request URLs, credentials or user data and never cross the process boundary.
export class SextantExporter implements SpanExporter {
	readonly #url: string;
	readonly #key: string;
	readonly #pending = new Set<Promise<void>>();
	constructor(url: string, key: string) {
		const endpoint = new URL(url);
		if (
			endpoint.protocol !== 'https:' &&
			!(
				endpoint.protocol === 'http:' &&
				['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname)
			)
		)
			throw new Error('Sextant requires HTTPS outside loopback');
		this.#url = url;
		this.#key = key;
	}
	export(batch: ReadableSpan[], done: (result: ExportResult) => void) {
		const spans = batch
			.filter((s) => s.name === 'trip.snapshot')
			.map((s) => ({
				timestamp: Math.round(ms(s.startTime)),
				traceId: s.spanContext().traceId,
				spanId: s.spanContext().spanId,
				parentId: s.parentSpanContext?.spanId ?? '',
				service: 'meridian',
				name: s.name,
				duration: ms(s.duration),
				status: s.status.code === 2 ? 'error' : 'ok',
				attributes: { change: s.attributes.change, read: s.attributes.read }
			}));
		if (!spans.length) return done({ code: ExportResultCode.SUCCESS });
		if (this.#pending.size >= 32)
			return done({ code: ExportResultCode.FAILED, error: new Error('Collector queue full') });
		const request = fetch(this.#url, {
			method: 'POST',
			redirect: 'error',
			signal: AbortSignal.timeout(2000),
			headers: { 'content-type': 'application/json', authorization: 'Bearer ' + this.#key },
			body: JSON.stringify({ spans })
		})
			.then(async (res) => {
				await res.body?.cancel();
				if (res.status !== 202) throw new Error('Collector returned ' + res.status);
			})
			.then(
				() => done({ code: ExportResultCode.SUCCESS }),
				(error: Error) => done({ code: ExportResultCode.FAILED, error })
			)
			.finally(() => this.#pending.delete(request));
		this.#pending.add(request);
	}
	async shutdown() {
		await Promise.allSettled(this.#pending);
	}
}
