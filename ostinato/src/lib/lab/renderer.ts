import { createRenderer, type NodeType } from 'svelte/renderer';

/** A host tree for inspecting a sequencer step without a DOM or an audio device. */
export class StepNode extends EventTarget {
	readonly kind: NodeType;
	value: string;
	parent: StepNode | null = null;
	children: StepNode[] = [];
	attributes = new Map<string, string>();
	constructor(kind: NodeType, value = '') {
		super();
		this.kind = kind;
		this.value = value;
	}
	detach() {
		if (!this.parent) return;
		const siblings = this.parent.children;
		siblings.splice(siblings.indexOf(this), 1);
		this.parent = null;
	}
}
function insert(parent: StepNode, node: StepNode, anchor: StepNode | null) {
	if (node.kind === 'fragment') {
		for (const child of [...node.children]) insert(parent, child, anchor);
		return;
	}
	if (anchor === node) return;
	if (anchor && anchor.parent !== parent) throw new Error('Anchor belongs to another track');
	node.detach();
	parent.children.splice(
		anchor ? parent.children.indexOf(anchor) : parent.children.length,
		0,
		node
	);
	node.parent = parent;
}
export default createRenderer<Record<NodeType, StepNode>>({
	createFragment: () => new StepNode('fragment'),
	createElement: (name) => new StepNode('element', name),
	createText: (value) => new StepNode('text', value),
	createComment: (value) => new StepNode('comment', value),
	getNodeType: (node) => node.kind,
	getText: (node) => node.value,
	getAttribute: (node, key) => node.attributes.get(key) ?? null,
	setAttribute: (node, key, value) => {
		node.attributes.set(key, String(value));
	},
	removeAttribute: (node, key) => {
		node.attributes.delete(key);
	},
	hasAttribute: (node, key) => node.attributes.has(key),
	setText: (node, value) => {
		node.value = value;
	},
	getFirstChild: (node) => node.children[0] ?? null,
	getLastChild: (node) => node.children.at(-1) ?? null,
	getNextSibling(node) {
		const siblings = node.parent?.children;
		return siblings?.[siblings.indexOf(node) + 1] ?? null;
	},
	insert,
	remove: (node) => node.detach(),
	getParent: (node) => node.parent,
	addEventListener: (node, type, handler, options) => node.addEventListener(type, handler, options),
	removeEventListener: (node, type, handler, options) =>
		node.removeEventListener(type, handler, options)
});
