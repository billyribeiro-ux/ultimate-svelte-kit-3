<script lang="ts">
	let playing = $state(false);
	let steps = $state(0);
	let cursor = 0;

	// Simulated clock events carry an absolute step number. No device or sound required.
	$effect(() => {
		if (!playing) return;
		function advance(event: Event) {
			const next: unknown = (event as CustomEvent<unknown>).detail;
			if (typeof next !== 'number' || !Number.isSafeInteger(next) || next <= cursor) return;
			steps += next - cursor;
			cursor = next;
		}
		window.addEventListener('clock', advance);
		return () => window.removeEventListener('clock', advance);
	});
</script>

<button onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>
<output>{steps}</output>
