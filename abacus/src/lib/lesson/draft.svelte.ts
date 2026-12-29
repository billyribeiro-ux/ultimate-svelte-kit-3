/** A staged cell edit. A change to the source replaces the whole draft. */
export function createDraft(input: string) {
	const source = $state.deep({ input, revision: 0 });
	const draft = $derived.deep({ input: source.input, revision: source.revision });
	return {
		get saved() {
			return source.input;
		},
		get current() {
			return draft;
		},
		get dirty() {
			return draft.input !== source.input;
		},
		commit() {
			source.input = draft.input;
			source.revision += 1;
		},
		reset() {
			source.revision += 1;
		}
	};
}
