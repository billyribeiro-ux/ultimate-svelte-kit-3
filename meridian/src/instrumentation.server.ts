/**
 * INSTRUMENTATION
 * ===============
 *
 * SvelteKit 3 runs this file before any application code, with nothing to
 * switch on: in development through the Vite server, in production because
 * adapter-node wires it in front of the entry point. The ordering is the
 * reason the file exists — an OpenTelemetry provider has to be registered
 * as the *global* one before anything asks for a tracer, or those early
 * spans go to a no-op provider and vanish.
 *
 * What is registered is small: one tracer provider, a processor that
 * hands each finished span straight to the exporter, and the exporter in
 * `lib/server/tracing.ts` that keeps them in memory. An optional second processor exports
 * the incident metrics to Sextant. The global setup also
 * installs the async-context manager, which is what lets
 * `event.tracing.current` find the right span from inside an `await`.
 */

import { context, trace } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { TracerProvider, SimpleSpanProcessor } from '@opentelemetry/sdk-trace';
import { SEXTANT_INGEST_URL, SEXTANT_INGEST_KEY } from '$app/env/private';
import { SextantExporter } from '#lib/server/sextant.ts';
import { RingExporter } from '#lib/server/tracing.ts';

const spanProcessors = [new SimpleSpanProcessor({ exporter: new RingExporter() })];
if (Boolean(SEXTANT_INGEST_URL) !== Boolean(SEXTANT_INGEST_KEY)) {
	throw new Error('Supply both Sextant settings or omit both.');
}
if (SEXTANT_INGEST_URL && SEXTANT_INGEST_KEY) {
	spanProcessors.push(
		new SimpleSpanProcessor({
			exporter: new SextantExporter(SEXTANT_INGEST_URL, SEXTANT_INGEST_KEY)
		})
	);
}
const provider = new TracerProvider({ spanProcessors });

context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
trace.setGlobalTracerProvider(provider);
