<script lang="ts">
	import type { PageProps } from './$types';
	import { enhance } from '$app/forms';
	import { policy } from '../lib/policy.ts';
	import './beacon.css';
	let { data, form }: PageProps = $props();
	const report = $derived(form?.report ?? data.report);
	const peak = $derived(Math.max(policy.ceiling, ...report.rows.map((row) => row.visibleP95ms)));
	const submitted = $derived(form?.report !== undefined);
</script>

<svelte:head><title>Beacon · Rollout analysis</title></svelte:head>
<main>
	<header><strong>◉ Beacon</strong> <span>Release engineering</span></header>
	<p class="eyebrow">MERIDIAN / TRIP SNAPSHOTS</p>
	<h1>Rollout analysis</h1>
	<p>
		{submitted ? 'Submitted trial' : 'Recorded rehearsal'} · {report.rows.reduce(
			(n, row) => n + row.events,
			0
		)} pointer events · four phases
	</p>
	<div class="panels">
		<section>
			<h2>Visible latency <small>p95 · ms</small></h2>
			{#each report.rows as row (row.label)}
				<div class="row">
					<div><b>{row.label}</b> <span>{row.visibleP95ms} ms</span></div>
					<div class="track">
						<div
							class={{ over: row.visibleP95ms > policy.ceiling }}
							style:width={(100 * row.visibleP95ms) / peak + '%'}
						></div>
						<i style:left={(100 * policy.ceiling) / peak + '%'}></i>
					</div>
					<small>
						{row.fullReads} full reads / {row.snapshots} snapshots · server p95 {row.snapshotP95ms} ms
					</small>
				</div>
			{/each}
			<p>
				Dashed line at {policy.ceiling} ms. Each bar is one phase. The baseline and rollback both disable
				reuse.
			</p>
		</section>
		<section class="decision" aria-live="polite">
			<div class="eyebrow">RELEASE DECISION</div>
			<h2>{report.verdict}</h2>
			{#each report.reasons as reason}<p>{reason}</p>{:else}<p>
					Review sampling, access and recovery evidence with a second engineer before deployment.
				</p>{/each}
			<hr />
			<h3>Paired trial</h3>
			<p>{report.wins} / {report.pairs} blocks below +{policy.margin} ms</p>
			{#if report.pairs}<p>One-sided sign test p = {report.tail.toPrecision(3)}</p>{/if}
			<small>
				The comparison uses the p95 difference within each independent block. A tie at the margin
				counts against the candidate.
			</small>
		</section>
	</div>
	<section>
		<h2>Evaluate a trial</h2>
		<p>
			Paste aggregate telemetry only. Use one JSON object per line. The budgets are course policy. A
			review result never deploys code.
		</p>
		<form
			method="POST"
			{@attach enhance(() => async ({ update }) => {
				await update({ reset: false });
			})}
		>
			<label>
				Four rehearsal records<textarea
					name="history"
					maxlength="48000"
					rows="6"
					value={form?.history ?? data.history}></textarea>
			</label>
			<label>
				Paired blocks (optional)<textarea
					name="trial"
					maxlength="48000"
					rows="3"
					placeholder="Control and candidate timings from matched runs"
					value={form?.trial ?? data.trial}></textarea>
			</label>
			{#if form?.issue}<p role="alert">{form.issue} Showing the recorded rehearsal.</p>{/if}
			<button>Evaluate</button>
		</form>
	</section>
</main>
