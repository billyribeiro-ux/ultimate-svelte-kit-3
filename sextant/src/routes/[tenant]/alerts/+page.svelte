<script lang="ts">
	import { isHttpError } from '@sveltejs/kit';
	import { deleteRule, rules, saveRule, toggleRule } from '#lib/remote/alerts.remote.ts';
	import { clock, relative } from '#lib/reactivity/clock.svelte.ts';
	import { formatDuration } from '#lib/time/range.ts';
	import type { PageProps } from './$types.js';

	let { data }: PageProps = $props();

	/** One rule as the list query returns it, with its last evaluation. */
	type Rule = Awaited<ReturnType<typeof rules>>[number];

	/** The rule being edited, or `null` for the new-rule form. */
	let editing = $state<string | null>(null);
	let creating = $state(false);

	/**
	 * How stale an evaluation may be before it is worth saying so.
	 *
	 * Three intervals. One missed tick is a slow query; three is an evaluator that
	 * has stopped, and an alert that is not being evaluated is not an alert —
	 * showing it as "ok" would be the most dangerous thing this page could do.
	 */
	function stale(evaluatedAt: number, intervalMs: number, now: number): boolean {
		return evaluatedAt > 0 && now - evaluatedAt > intervalMs * 3;
	}

	/** The chip's word, and the tone class that colours it — none for a quiet state. */
	type Tone = 'chip--ok' | 'chip--warn' | 'chip--danger' | null;

	function stateOf(rule: Rule, now: number): { label: string; tone: Tone } {
		if (!rule.enabled) return { label: 'Disabled', tone: null };
		if (rule.evaluatedAt === 0) return { label: 'Not yet evaluated', tone: null };
		if (stale(rule.evaluatedAt, rule.intervalMs, now)) {
			return { label: 'Evaluation is behind', tone: 'chip--warn' };
		}
		if (rule.state === 'firing') return { label: 'Firing', tone: 'chip--danger' };
		if (rule.state === 'pending') return { label: 'Pending', tone: 'chip--warn' };
		return { label: 'OK', tone: 'chip--ok' };
	}

	/** The last toggle the server refused, and what it said. */
	let refused = $state<{ id: string; message: string } | null>(null);

	/**
	 * Enable or disable, and say so when the server will not.
	 *
	 * Nothing draws a command's failure for it: no boundary sees an event
	 * handler, and the rejection used to go unhandled, leaving the box showing
	 * what was asked for rather than what the server kept. So the box is put back
	 * and the refusal is shown in the row.
	 *
	 * What arrives here is NOT an `App.Error`. A boundary is handed what
	 * `handleError` made of a failure; awaiting a command hands back the
	 * `HttpError` the client rebuilt from the response, and its message is on
	 * `body`. `isHttpError` tells it from a request that never reached the server.
	 */
	async function toggle(id: string, box: HTMLInputElement): Promise<void> {
		const enabled = box.checked;
		refused = null;
		try {
			await toggleRule({ tenant: data.tenant, id, enabled });
		} catch (error) {
			box.checked = !enabled;
			refused = {
				id,
				message: isHttpError(error) ? error.body.message : 'The change did not reach the server.'
			};
		}
	}
</script>

<svelte:head>
	<title>Alerts · {data.tenant} · Sextant</title>
</svelte:head>

<div class="page">
	<header class="page__head">
		<h1>Alerts</h1>
		<button
			type="button"
			class="btn btn--primary btn--sm"
			onclick={() => {
				creating = !creating;
				editing = null;
			}}
		>
			{creating ? 'Cancel' : 'New rule'}
		</button>
	</header>

	{#if creating}
		{@render ruleForm(null)}
	{/if}

	<!--
		The rules are awaited here, inside the boundary, and not in the script: in
		the script the server waited for them and then drew a `pending` snippet in
		their place. The traces page says why, and what the boundary does instead.
	-->
	<svelte:boundary>
		{const list = $derived(await rules({ tenant: data.tenant }))}

		{#if list.length === 0}
			<p class="empty">
				No rules yet. A rule runs a query on a schedule and fires when the first number it returns
				crosses a threshold.
			</p>
		{:else}
			<ul class="rules">
				{#each list as rule (rule.id)}
					{const state = $derived(stateOf(rule, clock.now))}
					<!--
						`.for(rule.id)`, not the bare form object.

						A remote form is a single object with one attached `<form>` element, so
						spreading the same one inside an `{#each}` throws "A form object can only
						be attached to a single `<form>` element" — and the whole page then
						renders its error branch. `.for` mints one instance per id, which is also
						what gives each row its own pending state.
					-->
					{const remove = $derived(deleteRule.for(rule.id))}
					<li class="rule">
						<div class="rule__head">
							<span class={['chip', state.tone]}>{state.label}</span>
							<h2>{rule.name}</h2>

							<div class="rule__actions">
								<!--
									A checkbox, not a switch made of two divs.

									It is announced correctly, it is reachable with Tab, it toggles
									with Space, and the label is associated with it. Every one of
									those is work to rebuild and easy to get subtly wrong.
								-->
								<label class="toggle">
									<input
										type="checkbox"
										checked={rule.enabled}
										onchange={(event) => toggle(rule.id, event.currentTarget)}
									/>
									<span>Enabled</span>
								</label>

								<button
									type="button"
									class="btn btn--sm"
									onclick={() => {
										editing = editing === rule.id ? null : rule.id;
										creating = false;
									}}
								>
									{editing === rule.id ? 'Close' : 'Edit'}
								</button>

								<form {...remove}>
									<input {...remove.fields.tenant.as('hidden', data.tenant)} />
									<input {...remove.fields.id.as('hidden', rule.id)} />
									<button type="submit" class="btn btn--sm btn--danger">Delete</button>
								</form>
							</div>
						</div>

						{#if refused?.id === rule.id}
							<p class="rule__refused" role="alert">{refused.message}</p>
						{/if}

						<p class="rule__query mono truncate" title={rule.query}>{rule.query}</p>

						<dl class="rule__facts">
							<div>
								<dt>Fires</dt>
								<dd>
									{rule.direction}
									{rule.threshold}
									{#if rule.forMs > 0}for {formatDuration(rule.forMs)}{/if}
								</dd>
							</div>
							{#if rule.clearsAt !== null}
								<div>
									<dt>Clears</dt>
									<dd>{rule.direction === 'above' ? 'below' : 'above'} {rule.clearsAt}</dd>
								</div>
							{/if}
							<div>
								<dt>Window</dt>
								<dd>{formatDuration(rule.windowMs)}</dd>
							</div>
							<div>
								<dt>Last value</dt>
								<dd>{rule.value === null ? 'no data' : rule.value.toLocaleString()}</dd>
							</div>
							<div>
								<dt>Evaluated</dt>
								<dd>
									{rule.evaluatedAt === 0 ? 'never' : relative(rule.evaluatedAt, clock.now)}
								</dd>
							</div>
							{#if rule.state === 'firing' && rule.firingSince}
								<div>
									<dt>Firing for</dt>
									<dd>{formatDuration(clock.now - rule.firingSince)}</dd>
								</div>
							{/if}
						</dl>

						{#if editing === rule.id}
							{@render ruleForm(rule)}
						{/if}
					</li>
				{/each}
			</ul>
		{/if}

		<!-- An `App.Error`, not an `HttpError`, unlike the toggle's rejection above. -->
		{#snippet failed(error)}
			<p class="empty" role="alert">{(error as App.Error).message}</p>
		{/snippet}
	</svelte:boundary>
</div>

<!--
	ONE FORM SNIPPET FOR CREATE AND EDIT.

	Two forms would be two places to add a field to and one place to forget. The
	only difference between them is a hidden `id`, which is exactly what the server
	branches on.
-->
{#snippet ruleForm(rule: Rule | null)}
	{const save = $derived(saveRule.for(rule?.id ?? 'new'))}
	<!--
		EVERY FIELD COMES FROM `save.fields`, NOT FROM A `name` ATTRIBUTE.

		A remote form validates against its schema on both sides, and it knows which
		inputs belong to it because each one is created by `fields.<key>.as(type)`.
		A plain `name="threshold"` is not merely undeclared — it throws "Form
		contained a field that wasn't created with form.fields.as(...)" and the
		submission fails with a 500 that says nothing about which field.

		What the spread buys is worth the ceremony: the field carries its own
		`aria-invalid`, its value survives a failed submission without the page
		re-rendering, and a rename in the valibot schema is a type error here rather
		than a form that silently posts a key the server ignores.
	-->
	<form {...save} class="form">
		<input {...save.fields.tenant.as('hidden', data.tenant)} />
		<input {...save.fields.id.as('hidden', rule?.id ?? '')} />

		<div class="field">
			<label for="name-{rule?.id ?? 'new'}">Name</label>
			<input
				id="name-{rule?.id ?? 'new'}"
				class="input"
				required
				placeholder="Checkout error rate"
				{...save.fields.name.as('text', rule?.name ?? '')}
			/>
		</div>

		<div class="field field--wide">
			<label for="query-{rule?.id ?? 'new'}">Query</label>
			<input
				id="query-{rule?.id ?? 'new'}"
				class="input mono"
				required
				{...save.fields.query.as(
					'text',
					rule?.query ?? 'from logs | where level == "error" | summarize n = count()'
				)}
			/>
			<p class="field__hint">
				The first numeric column of the first row is the value under test. A query that returns no
				rows means <strong>no data</strong>, which holds the rule's state rather than resolving it.
			</p>
		</div>

		<div class="field">
			<label for="direction-{rule?.id ?? 'new'}">Fires when the value is</label>
			<!--
				`as('select', …)` sets the select's **value property**; `defaultValue`
				sets the option a reset returns to. Only the second is `defaultSelected`,
				and only `defaultSelected` survives a reset — so without this line every
				option's default is false and a reset falls to the first one. Editing a
				`below` rule and saving it then leaves the control showing `above`, which
				is a different rule.

				A remote form resets itself after a successful submission, so that is the
				path rather than an edge case. `e2e/alerts.e2e.ts` deletes this attribute's
				effect and watches the control read `above`; that is what it is for.
			-->
			<select
				id="direction-{rule?.id ?? 'new'}"
				class="select"
				{...save.fields.direction.as('select', rule?.direction ?? 'above')}
				defaultValue={rule?.direction ?? 'above'}
			>
				<option value="above">above the threshold</option>
				<option value="below">below the threshold</option>
			</select>
		</div>

		<div class="field">
			<label for="threshold-{rule?.id ?? 'new'}">Threshold</label>
			<input
				id="threshold-{rule?.id ?? 'new'}"
				class="input"
				inputmode="decimal"
				required
				{...save.fields.threshold.as('text', String(rule?.threshold ?? 10))}
			/>
		</div>

		<div class="field">
			<label for="clears-{rule?.id ?? 'new'}">Clears at (optional)</label>
			<input
				id="clears-{rule?.id ?? 'new'}"
				class="input"
				inputmode="decimal"
				{...save.fields.clearsAt.as(
					'text',
					rule?.clearsAt === null ? '' : String(rule?.clearsAt ?? '')
				)}
			/>
			<p class="field__hint">
				A separate resolve threshold stops a value sitting on the line from firing and resolving on
				alternate evaluations.
			</p>
		</div>

		<div class="field">
			<label for="for-{rule?.id ?? 'new'}">For (minutes)</label>
			<input
				id="for-{rule?.id ?? 'new'}"
				class="input"
				inputmode="numeric"
				{...save.fields.forMinutes.as('text', String((rule?.forMs ?? 0) / 60_000))}
			/>
			<p class="field__hint">
				Zero fires on the first crossing. Use it only for things never briefly true.
			</p>
		</div>

		<div class="field">
			<label for="window-{rule?.id ?? 'new'}">Window (minutes)</label>
			<input
				id="window-{rule?.id ?? 'new'}"
				class="input"
				inputmode="numeric"
				{...save.fields.windowMinutes.as('text', String((rule?.windowMs ?? 300_000) / 60_000))}
			/>
		</div>

		<div class="form__actions">
			<button type="submit" class="btn btn--primary">
				{rule ? 'Save changes' : 'Create rule'}
			</button>
		</div>
	</form>
{/snippet}

<style>
	.page {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		padding: var(--space-3);
		max-width: 68rem;
		width: 100%;
	}

	.page__head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	h1 {
		margin: 0;
		font-size: var(--fs-lg);
	}

	h2 {
		margin: 0;
		font-size: var(--fs-md);
	}

	.rules {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.rule {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		padding: var(--space-3);
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
	}

	.rule__head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.rule__actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		margin-inline-start: auto;
	}

	.toggle {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		font-size: var(--fs-xs);
		color: var(--text-muted);
	}

	.rule__refused {
		margin: 0;
		color: var(--danger);
		font-size: var(--fs-xs);
	}

	.rule__query {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--fs-xs);
	}

	.rule__facts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-4);
		margin: 0;
		font-size: var(--fs-xs);
	}

	.rule__facts div {
		display: flex;
		gap: var(--space-1);
	}

	dt {
		color: var(--text-faint);
	}

	dd {
		margin: 0;
		color: var(--text);
		font-family: var(--font-mono);
	}

	.form {
		display: grid;
		grid-template-columns: 1fr;
		gap: var(--space-3);
		padding: var(--space-3);
		background: var(--surface-raised);
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-md);
	}

	.form__actions {
		display: flex;
		justify-content: flex-end;
	}

	.empty {
		padding: var(--space-5);
		margin: 0;
		color: var(--text-muted);
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
	}

	@media (min-width: 48rem) {
		.form {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.field--wide,
		.form__actions {
			grid-column: 1 / -1;
		}
	}
</style>
