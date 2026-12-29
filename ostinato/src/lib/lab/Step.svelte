<svelte:options customRenderer="./renderer.ts" />

<script lang="ts">
	let { velocity }: { velocity: number } = $props();
</script>

<span data-velocity={velocity}>{velocity > 0 ? 'hit' : 'rest'}</span>
