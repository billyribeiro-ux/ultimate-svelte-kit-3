<script lang="ts">
	import type { PageProps } from './$types';
	let { form }: PageProps = $props();
</script>

<form method="POST">
	<label>Slot <input name="slot" /></label>
	<label>Attempt <input name="attempt" /></label>
	<button>Book</button>
</form>
{#if form}<p role="status">{form.result}</p>{/if}
