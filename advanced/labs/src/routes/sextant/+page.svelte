<script lang="ts">
	let query = $state('');
	let result = $state('Idle');
	let run = 0;
	async function execute() {
		const current = ++run;
		result = 'Pending';
		try {
			const response = await fetch('/sextant/query?q=' + encodeURIComponent(query));
			if (!response.ok) throw new Error('Refused');
			const value = await response.text();
			if (current === run) result = value;
		} catch {
			if (current === run) result = 'Retry';
		}
	}
</script>

<label>Filter <input bind:value={query} /></label>
<button onclick={execute}>Run</button>
<output>{result}</output>
