import { registerHooks } from 'node:module';

// eslint-plugin-svelte resolves TypeScript from the linted directory. Supply
// the same compiler API as the parser, scoped to its synthetic require call.
const compiler = import.meta.resolve('typescript');
registerHooks({
	resolve(name, context, next) {
		if (name === 'typescript' && context.parentURL?.endsWith('/__placeholder__.js')) {
			return { url: compiler, shortCircuit: true };
		}
		return next(name, context);
	}
});
export { default } from 'typescript-eslint';
