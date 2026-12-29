## Project Configuration

- **Language**: TypeScript 7.1.2. TypeScript 6.0.3 is isolated in tools/lint for the parser peer.
- **Toolchain**: Node 26.15.1, pnpm 12.31.0, SvelteKit 3.7.0, Svelte 5.63.0, Vite 8.4.6, Vitest 5.1.2 and Playwright 1.66.1 as of December 29, 2026.
- **Package Manager**: pnpm workspace with the app at the root, packages/waypoint and tools/lint. Run `pnpm peers check` when upgrading.
- **Add-ons**: experimental, prettier, eslint, vitest, playwright, sveltekit-adapter, drizzle, better-auth, mdsvex, paraglide, ai-tools, enhanced-img

---

You are able to use the Svelte MCP server, where you have access to comprehensive Svelte 5 and SvelteKit documentation. Here's how to use the available tools effectively:

## Available Svelte MCP Tools:

### 1. list-sections

Use this FIRST to discover all available documentation sections. Returns a structured list with titles, use_cases, and paths.
When asked about Svelte or SvelteKit topics, ALWAYS use this tool at the start of the chat to find relevant sections.

### 2. get-documentation

Retrieves full documentation content for specific sections. Accepts single or multiple sections.
After calling the list-sections tool, you MUST analyze the returned documentation sections (especially the use_cases field) and then use the get-documentation tool to fetch ALL documentation sections that are relevant for the user's task.

### 3. svelte-autofixer

Analyzes Svelte code and returns issues and suggestions.
You MUST use this tool whenever writing Svelte code before sending it to the user. Keep calling it until no issues or suggestions are returned.

### 4. playground-link

Generates a Svelte Playground link with the provided code.
After completing the code, ask the user if they want a playground link. Only call this tool after user confirmation and NEVER if code was written to files in their project.
