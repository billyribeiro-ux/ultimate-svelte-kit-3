/**
 * THE LIVE TRIP
 * =============
 *
 * `watchTrip` is a `query.live`: an async generator on the server, a
 * `.current` in the browser. It yields the whole trip document plus who is
 * looking at it, first immediately and then every time the room is woken —
 * by a command bumping the version, by somebody arriving or leaving, by a
 * pointer moving onto a different stop.
 *
 * The whole document, not a diff. A trip is a few hundred rows at most,
 * the serialisation is a millisecond, and "the client holds exactly what
 * the server holds" is a property worth more than the bytes it costs. The
 * mailbox makes sure a burst of ten changes becomes one send.
 *
 * The generator ends when the request's abort signal fires — the tab
 * closed, the person navigated away — which is what closes the mailbox
 * and, through `finally`, unsubscribes from the room. Without that, every
 * visitor who ever opened the trip would be a listener forever.
 *
 * It also ends when the person may no longer read the trip. A connection
 * is not a permission: a companion removed while their tab stays open, or
 * somebody reading by link after the owner makes the trip private, would
 * otherwise go on receiving every snapshot for as long as the tab lives.
 * So access is asked again on every wake, before anything is read.
 */

import * as v from 'valibot';
import { command, getRequestEvent, query } from '$app/server';
import { IdSchema, PresenceSchema, SlugSchema } from '#lib/domain/schemas.ts';
import { readableTrip, requireMember } from '#lib/server/access.ts';
import { trace, SpanStatusCode } from '@opentelemetry/api';
import { LIVE_REUSE } from '$app/env/private';
import { Mailbox, subscribe, needsRead, type Change } from '#lib/server/live.ts';
import * as presence from '#lib/server/presence.ts';
import * as trips from '#lib/server/trips.ts';
import type { TripDocument } from '#lib/server/trips.ts';

export interface LiveTrip {
	readonly document: TripDocument;
	readonly presence: presence.Presence[];
}

export const watchTrip = query.live(SlugSchema, async function* (slug) {
	let viewer = await readableTrip(slug);
	const tripId = viewer.trip.id;

	const mailbox = new Mailbox();
	const unsubscribe = subscribe(tripId, (change) => mailbox.put(change));

	const { signal } = getRequestEvent().request;
	const close = () => mailbox.close();
	signal.addEventListener('abort', close, { once: true });

	let document: TripDocument | null = null;
	let change: Change | null = 'document';
	try {
		while (change && !signal.aborted) {
			// Recheck membership and link visibility before every subsequent yield,
			// even when we only intend to reuse this subscription's previous snapshot.
			const span = trace.getTracer('meridian').startSpan('trip.snapshot');
			try {
				if (document) viewer = await readableTrip(slug);
				if (viewer.trip.id !== tripId) break;
				const read = needsRead(
					change,
					document?.trip.version,
					viewer.trip.version,
					LIVE_REUSE === 'on'
				);
				span.setAttributes({ change, read });
				if (read) document = await trips.loadDocument(tripId);
			} catch (error) {
				span.setStatus({ code: SpanStatusCode.ERROR });
				throw error;
			} finally {
				span.end();
			}
			if (!document) {
				yield null;
				break;
			}
			const snapshot: LiveTrip = { document, presence: presence.list(tripId) };
			yield snapshot;
			change = await mailbox.next();
		}
	} finally {
		signal.removeEventListener('abort', close);
		unsubscribe();
	}
});

/** "I am here, looking at this stop." Sent on arrival, on hover, and every fifteen seconds. */
export const heartbeat = command(PresenceSchema, async ({ tripId, stopId }) => {
	const { user } = await requireMember(tripId);
	presence.touch(tripId, { userId: user.id, name: user.name, stopId });
});

/** Sent from `beforeunload`, so the chip disappears now rather than in thirty seconds. */
export const leave = command(v.object({ tripId: IdSchema }), async ({ tripId }) => {
	const { user } = await requireMember(tripId);
	presence.leave(tripId, user.id);
});
