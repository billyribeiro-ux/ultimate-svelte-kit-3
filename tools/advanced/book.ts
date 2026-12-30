import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strict as assert } from 'node:assert';

export interface Lesson {
	slug: string;
	title: string;
	prompt: string;
	explain: string[];
	exercise: string;
	proof: string;
	command?: string;
	source: [string, number, number, string][];
}

function esc(value: string) {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');
}
const inline = (s: string) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
const number = (n: number) => String(n + 1).padStart(2, '0');
export function book(name: 'Relay' | 'Beacon', lead: string, lessons: Lesson[], check = false) {
	const root = fileURLToPath(new URL('../../', import.meta.url));
	const out = join(root, name.toLowerCase() + '-course/dist');
	const title = 'Building ' + name;
	let quotes = 0;
	const files = new Set<string>();
	function emit(file: string, text: string) {
		const path = join(out, file);
		assert(!files.has(file), file);
		files.add(file);
		if (check) assert(readFileSync(path, 'utf8') === text, 'Rebuild stale page ' + path);
		else writeFileSync(path, text);
	}
	mkdirSync(out, { recursive: true });
	const css = join(root, 'strikeflow-course/course.css');
	if (!check) copyFileSync(css, join(out, 'course.css'));
	else assert.equal(readFileSync(join(out, 'course.css'), 'utf8'), readFileSync(css, 'utf8'));
	function html(heading: string, body: string) {
		return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(heading)}</title><link rel="stylesheet" href="course.css">
</head><body class="is-home"><main class="home">${body}</main></body></html>\n`;
	}
	emit(
		'index.html',
		html(
			title,
			`
<p class="eyebrow">Advanced project ${name === 'Relay' ? '09' : '10'} · SvelteKit 3 / TypeScript</p>
<h1>${title}</h1><p class="home__lede">${inline(lead)}</p>
<p>Start in the repository root. Make a prediction and implement each change in a practice branch before opening the reference. Keep both the failed and passing results.</p>
<a class="home__start" href="${lessons[0]!.slug}.html">Start chapter 01 →</a>
<ol class="cards">${lessons.map((c, i) => `<li><a class="card" href="${c.slug}.html"><span class="card__num">${number(i)}</span><span class="card__body"><span class="card__title">${inline(c.title)}</span><span class="card__summary">${inline(c.prompt)}</span></span></a></li>`).join('\n')}</ol>`
		)
	);
	for (const [i, c] of lessons.entries()) {
		const link = (step: number, dir: string) => {
			const other = lessons[i + step];
			return other
				? `<a class="pager__link pager__link--${dir}" href="${other.slug}.html"><span class="pager__dir">${step < 0 ? '← Previous' : 'Next →'}</span><span class="pager__title">${inline(other.title)}</span></a>`
				: '';
		};
		const excerpts = c.source.map(([path, start, end, anchor]) => {
			const lines = readFileSync(join(root, path), 'utf8').trimEnd().split('\n');
			assert(
				start > 0 && end <= lines.length && end >= start && lines[start - 1]!.includes(anchor),
				path + ' ' + start
			);
			const code = lines.slice(start - 1, end).join('\n');
			quotes++;
			return `<details><summary>Compare with ${esc(path)} · lines ${start}–${end}</summary><figure class="code"><pre><code>${esc(code)}</code></pre></figure></details>`;
		});
		emit(
			c.slug + '.html',
			html(
				c.title + ' · ' + name,
				`
<a href="index.html">← ${title}</a>
<article style="overflow-wrap:anywhere"><p class="eyebrow">Chapter ${number(i)} of ${lessons.length}</p>
<h1>${inline(c.title)}</h1><p class="lede">${inline(c.prompt)}</p>
${c.explain.map((text) => '<p>' + inline(text) + '</p>').join('\n')}
<h2>Build and challenge it</h2><p>${inline(c.exercise)}</p>
${c.command ? '<figure class="code"><pre><code>' + esc(c.command) + '</code></pre></figure>' : ''}
${excerpts.join('\n')}
<aside class="callout callout--check"><h3>Evidence for review</h3><p>${inline(c.proof)}</p></aside></article>
<nav class="pager" aria-label="Chapters">${link(-1, 'prev')}${link(1, 'next')}</nav>`
			)
		);
	}
	if (check) assert.deepEqual(readdirSync(out).sort(), [...files, 'course.css'].sort());
	console.log(name, lessons.length, 'chapters,', quotes, 'checked excerpts');
}
