/**
 * INSTRUMENTATION
 * ===============
 *
 * SvelteKit guarantees this file runs before any application code — in
 * development through the Vite server, in production because the adapter
 * wires it in front of the entrypoint with `builder.instrument`. That ordering
 * is the reason the file exists: an OpenTelemetry provider has to be
 * registered as the *global* one before anything asks for a tracer, or those
 * early spans go to a no-op provider and vanish.
 *
 * What is registered is small. One tracer provider, one processor that hands
 * each finished span straight to the exporter, and the exporter in
 * `lib/server/tracing.ts` that keeps them in memory. `The global setup also
 * installs the async-context manager, which is what lets `event.tracing.current`
 * find the right span from inside an `await`.
 */

import { context, trace } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { TracerProvider, SimpleSpanProcessor } from '@opentelemetry/sdk-trace';
import { RingExporter } from '#lib/server/tracing.ts';

const provider = new TracerProvider({
	spanProcessors: [new SimpleSpanProcessor({ exporter: new RingExporter() })]
});

context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
trace.setGlobalTracerProvider(provider);
