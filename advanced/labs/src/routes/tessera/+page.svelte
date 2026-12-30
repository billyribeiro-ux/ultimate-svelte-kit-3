<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	let scale = $state(1);
	let mounted = $state(true);
	let hits = $state(0);
	let x = $state(0);

	const track: Attachment<HTMLDivElement> = (node) => {
		function move(event: PointerEvent) {
			x = (event.clientX - node.getBoundingClientRect().left) / scale;
			hits++;
		}
		window.addEventListener('pointermove', move);
		return () => window.removeEventListener('pointermove', move);
	};
</script>

<button onclick={() => (scale *= 2)}>Zoom</button>
<button onclick={() => (mounted = !mounted)}>Toggle</button>
{#if mounted}<div id="board" style="margin-left: 25px" {@attach track}>Board</div>{/if}
<output>{hits} / {x}</output>
