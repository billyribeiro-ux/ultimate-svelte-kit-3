<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	let { form }: PageProps = $props();
</script>

<form method="POST" action="?/join" {@attach enhance()}>
	<label>
		Email <input
			name="email"
			aria-invalid={!!form?.issue}
			aria-describedby={form?.issue ? 'issue' : undefined}
		/>
	</label>
	<button>Join</button>
	{#if form?.issue}
		<p id="issue" role="alert">{form.issue}</p>
	{:else if form}
		<p role="status">Accepted</p>
	{/if}
</form>
