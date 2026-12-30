<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidate } from '$app/navigation';
	import type { PageProps } from './$types';
	import './relay.css';
	let { data, form }: PageProps = $props();
	let linked = $state(false);
	const due = $derived(data.jobs.filter((j) => j.state === 'ready' && j.due <= data.time).length);
	const running = $derived(data.jobs.filter((j) => j.state === 'running').length);
	onMount(() => {
		const source = new EventSource('/events');
		source.onopen = () => (linked = true);
		source.onerror = () => (linked = false);
		source.onmessage = (message) => {
			if (Number(message.data) > data.version) void invalidate('relay:queue');
		};
		return () => source.close();
	});
</script>

<svelte:head><title>Relay · Dispatch console</title></svelte:head>
<header>
	<div>
		<strong>↗ Relay</strong><span>Dispatch console</span><small>
			{linked ? '● Live' : 'Snapshot'} · #{data.version}
		</small>
	</div>
</header>
<main>
	<section class="title">
		<div>
			<small>OPERATIONS / QUEUE 01</small>
			<h1>Work queue</h1>
		</div>
		<form method="POST" {@attach enhance()}>
			<b>Clock {data.time}s</b>
			<button name="type" value="advance">Advance 10s →</button>
		</form>
	</section>
	<div class="metrics">
		{#each [['Ready', due], ['Leased', running], ['Receipts', data.receipts], ['Dead letters', data.jobs.filter((j) => j.state === 'dead').length]] as metric}
			<div>{metric[0]}<strong>{metric[1]}</strong></div>
		{/each}
	</div>
	<div class="columns">
		<div>
			<section>
				<h2>Dispatch</h2>
				<form method="POST" {@attach enhance()}>
					<label>
						Request key<input name="key" required maxlength="48" placeholder="batch-01" />
					</label>
					<label>
						Task<input name="task" required maxlength="80" placeholder="Export manifest" />
					</label>
					<button class="primary" name="type" value="enqueue">Queue job</button>
				</form>
				{#if form}<p role="status" class={{ issue: !form.ok }}>{form.message}</p>{/if}
				{#each data.jobs as job (job.id)}
					<div class="line">
						<b>#{job.id} {job.task}</b><code>{job.state} · {job.tries}/3</code>
						{#if job.state === 'ready' || job.state === 'running'}<span>
								{job.state === 'running' ? 'Expires' : 'Due'}
								{job.due}s
							</span>{/if}
					</div>
				{:else}<p>Queue a task, then let one worker claim it.</p>{/each}
			</section>
			<section>
				<h2>Workers</h2>
				<form method="POST" {@attach enhance()}>
					<input type="hidden" name="type" value="claim" />
					{#each ['North', 'South'] as name}<button name="worker" value={name}>
							Claim · {name}
						</button>{/each}
				</form>
				<p>
					Simulate a crash by advancing the clock before completion. Claim again and try the old
					lease.
				</p>
				{#each data.leases as lease (lease.token)}
					<form class="line" method="POST" aria-label={'Lease ' + lease.token} {@attach enhance()}>
						<input type="hidden" name="token" value={lease.token} />
						<b>{lease.worker} · #{lease.job} / lease {lease.token}</b>
						<button name="type" value="complete">Complete</button>
						<button name="type" value="fail">Fail</button>
					</form>
				{/each}
			</section>
		</div>
		<section class="log">
			<h2>Event journal</h2>
			<small>Latest 12 · shared scenario clock</small>
			{#each data.log as entry (entry.seq)}
				<div class="line"><code>+{entry.at}s</code> {entry.detail}</div>
			{:else}<p>Waiting for the first command.</p>{/each}
		</section>
	</div>
</main>
