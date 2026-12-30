<script lang="ts">
	import { onMount } from 'svelte';
	import type { LayoutProps } from './$types';
	let { children }: LayoutProps = $props();
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
</script>

<main data-ready={ready}>{@render children()}</main>
