<script lang="ts">
	import { createDraft } from './draft.svelte.ts';
	const cell = createDraft();
</script>

<label>Draft <input bind:value={cell.draft.value} /></label>
<button onclick={() => cell.source.revision++}>Same value from peer</button>
<button onclick={cell.save}>Save</button>
<button onclick={cell.reset}>Reload</button>
<output>
	{cell.source.value} · {cell.source.revision} · {cell.conflict ? 'Conflict' : 'Current'}
</output>
