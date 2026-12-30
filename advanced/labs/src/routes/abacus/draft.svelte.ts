export function createDraft() {
	const source = $state.deep({ value: 'A', revision: 1 });
	const draft = $state.deep({ value: source.value, base: source.revision });
	const conflict = $derived(draft.base !== source.revision);
	function reset() {
		draft.value = source.value;
		draft.base = source.revision;
	}
	return {
		source,
		draft,
		reset,
		get conflict() {
			return conflict;
		},
		save() {
			if (conflict) return;
			source.value = draft.value;
			source.revision++;
			reset();
		}
	};
}
