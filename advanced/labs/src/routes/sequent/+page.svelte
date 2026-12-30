<script lang="ts">
	type Order = { id: string; lots: number };
	let book = $state.raw({
		sequence: 1,
		orders: [
			{ id: 'A', lots: 3 },
			{ id: 'B', lots: 3 }
		]
	});
	function receive(sequence: number, orders: Order[]) {
		if (sequence <= book.sequence) return;
		book = { sequence, orders };
	}
</script>

{#snippet row(order: Order)}
	<li>{order.id} · {order.lots} <label>Note {order.id}<input /></label></li>
{/snippet}
<ul>
	{#each book.orders as order (order.id)}
		{@render row(order)}
	{/each}
</ul>
<button
	onclick={() =>
		receive(3, [
			{ id: 'B', lots: 2 },
			{ id: 'A', lots: 3 }
		])}
>
	Fill
</button>
<button onclick={() => receive(2, [{ id: 'A', lots: 3 }])}>Late snapshot</button>
