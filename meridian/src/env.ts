/**
 * Every environment variable this app reads, declared once.
 *
 * SvelteKit 3 replaced the `$env/*` magic modules with this file. A variable not
 * declared here cannot be imported — a type error at build time rather than an
 * `undefined` that surfaces in production three weeks later — and `public: true`
 * is something you have to type, so a secret cannot reach the browser by
 * accident.
 *
 * The schemas are valibot. They run once, at boot, against the real environment.
 */
import { defineEnvVars } from '@sveltejs/kit/env';
import { building } from '$app/env';
import * as v from 'valibot';

const required = v.pipe(v.string(), v.trim(), v.minLength(1));

/**
 * Required when the server starts; allowed to be missing while it is built.
 *
 * SvelteKit checks every variable here during `vite build` as well, because
 * it analyses the app by running it — "if a value is invalid, the app will
 * fail to start (or build)" — and its documentation gives the opt-out in the
 * next sentence: `building` from `$app/env`, with a schema that accepts a
 * missing value. That is what this is, for the two private, dynamic secrets.
 * Neither is inlined into the bundle and the build has no use for either, so
 * an image can be built knowing nothing secret and pointing at no database;
 * the Dockerfile's build stage used to invent both. When the server starts,
 * `building` is `false`, and a missing or bad value stops it at once.
 *
 * The cost is in the types: both import as `string | undefined`, because at
 * build time they can be. The two modules that read them,
 * `#lib/server/db/index.ts` and `#lib/server/auth.ts`, check `building`
 * themselves.
 */
function neededAtRuntime<Schema extends v.GenericSchema<string, string>>(schema: Schema) {
	return building ? v.optional(schema) : schema;
}

export const variables = defineEnvVars({
	DATABASE_URL: {
		description: 'libSQL connection string. `file:local.db` in development. Not needed to build.',
		schema: neededAtRuntime(required)
	},

	PUBLIC_ORIGIN: {
		description:
			'Where the app is served from, with no trailing slash. The CSRF origin and Better Auth’s base URL.',
		public: true,

		/*
		 * `static: true` means the value is inlined at build time rather than read
		 * from the environment at runtime. It has to be: `paths.origin` in
		 * `vite.config.ts` reads the same variable during the build, and a value
		 * that could differ between build and run would make the CSRF check compare
		 * two different origins.
		 */
		static: true,
		schema: v.pipe(
			required,
			v.url('Must be an absolute URL'),
			v.transform((value) => value.replace(/\/+$/, ''))
		)
	},

	BETTER_AUTH_SECRET: {
		description:
			'Signs the session cookie. Generate with `openssl rand -base64 32`. Not needed to build.',
		schema: neededAtRuntime(v.pipe(required, v.minLength(32, 'Use at least 32 characters')))
	},

	LIVE_REUSE: {
		description: 'Set to off to restore full reads on every live update.',
		schema: v.optional(v.picklist(['on', 'off']), 'on')
	},
	SEXTANT_INGEST_URL: {
		description: 'Optional private collector endpoint for the incident lab.',
		schema: v.optional(v.pipe(v.string(), v.url()))
	},
	SEXTANT_INGEST_KEY: {
		description: 'Private ingest-only credential, paired with SEXTANT_INGEST_URL.',
		schema: v.optional(required)
	},
	STOP_LIMIT: {
		description: 'The most stops one trip may hold.',
		/*
		 * A string in, a number out. Environment variables are always strings, and
		 * the place to turn one into a number is here — once — rather than in every
		 * file that reads it with a `Number()` and a hopeful default.
		 */
		schema: v.optional(
			v.pipe(
				v.string(),
				v.transform(Number),
				v.number(),
				v.integer(),
				v.minValue(10, 'Ten stops is the smallest useful trip'),
				v.maxValue(10_000, 'Ten thousand stops is a dataset, not a trip')
			),
			'500'
		)
	}
});
