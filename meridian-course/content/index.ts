/**
 * THE COURSE, IN ORDER
 * ====================
 *
 * Nine parts followed by an engineering review and incident drill. Each part is a file, each chapter an
 * object with a slug (the page's file name), a title, a summary, a goal and
 * its blocks. `build.ts` numbers them from the order here, so moving a
 * chapter is moving a line — and the prose names chapters by slug
 * (`ch. {{the-trip-page}}`), so a cross-reference follows the chapter it
 * names wherever it moves. `verify.ts` refuses a number written by hand.
 *
 *   part0  01–05  What we are building, the workspace, the toolchain, the config, the map
 *   part1  06–09  The geodesy library: maths, a class with runes, packaging
 *   part2  10–14  The domain: ids, dates, money, fair splits, schemas, the database
 *   part3  15–20  The server: hooks, identity, remote functions, live collaboration
 *   part4  21–22  Three languages
 *   part5  23–33  The interface, tab by tab, and the motion in it
 *   part6  34–39  The pages around the trip, and the trip with no network
 *   part7  40–43  The ecosystem: what was chosen, and the three shapes of a library
 *   part8  44–51  Proof and production: tests, the compiler's messages, security, the
 *                 container, upgrading a major, what is next, and the exit criteria
 */

import { part0 } from './part0.ts';
import { part1 } from './part1.ts';
import { part2 } from './part2.ts';
import { part3 } from './part3.ts';
import { part4 } from './part4.ts';
import { part5 } from './part5.ts';
import { part6 } from './part6.ts';
import { part7 } from './part7.ts';
import { part8 } from './part8.ts';

import { assessment, introduce, incident } from '../../tools/assessment.ts';

export const chapters: import('../../tools/course.ts').Chapter[] = [
	...part0,
	...part1,
	...part2,
	...part3,
	...part4,
	...part5,
	...part6,
	...part7,
	...part8,
	assessment('meridian'),
	incident
];
introduce(chapters[0], 'meridian');

// A slug is a file name; two chapters with one slug would overwrite each other.
const seen = new Set();
for (const chapter of chapters) {
	if (seen.has(chapter.slug)) throw new Error(`duplicate chapter slug: ${chapter.slug}`);
	seen.add(chapter.slug);
}
