/** Authoring contracts shared by the eight offline books. */
export interface Quotation {
	type: 'code';
	code: string;
	lang?: string;
	file?: string;
	label?: string;
	from?: number;
	to?: number;
	partial?: boolean;
}
export type Block =
	| Quotation
	| { type: 'terminal'; code: string }
	| { type: 'p' | 'note' | 'warn' | 'why' | 'h3'; text: string; id?: string; title?: string }
	| { type: 'ul' | 'ol'; items: string[] }
	| { type: 'checkpoint'; items?: string[]; text?: string }
	| { type: 'table'; caption: string; head: string[]; rows: string[][] };
export interface Chapter {
	slug: string;
	title: string;
	summary: string;
	goal: string;
	blocks: Block[];
}
export interface Page {
	chapter: Chapter;
	index: number;
	all: Chapter[];
}
export interface Backlog {
	id: string;
	what: string;
	why: string;
}
