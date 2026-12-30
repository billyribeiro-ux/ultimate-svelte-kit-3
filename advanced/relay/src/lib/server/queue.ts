import { DatabaseSync } from 'node:sqlite';

export type Command =
	| { type: 'enqueue'; key: string; task: string }
	| { type: 'claim'; worker: 'North' | 'South' }
	| { type: 'advance' }
	| { type: 'complete' | 'fail'; token: number };

type Job = {
	id: number;
	task: string;
	state: 'ready' | 'running' | 'done' | 'dead';
	tries: number;
	due: number;
	token: number | null;
};
type Lease = { token: number; job: number; worker: string; until: number };
type Entry = { seq: number; at: number; detail: string };
export type Result = { ok: boolean; message: string };

/** One database per training session. All timestamps use the shared scenario clock. */
export class Queue {
	readonly #db: DatabaseSync;
	constructor(file: string) {
		this.#db = new DatabaseSync(file);
		this.#db.exec(`
			PRAGMA busy_timeout=5000;
			PRAGMA journal_mode=WAL;
			CREATE TABLE IF NOT EXISTS clock(id INTEGER PRIMARY KEY CHECK(id=1), t INTEGER NOT NULL);
			INSERT OR IGNORE INTO clock VALUES(1,0);
			CREATE TABLE IF NOT EXISTS jobs(
				id INTEGER PRIMARY KEY, request TEXT UNIQUE NOT NULL, task TEXT NOT NULL,
				state TEXT NOT NULL DEFAULT 'ready', tries INTEGER NOT NULL DEFAULT 0,
				due INTEGER NOT NULL DEFAULT 0, token INTEGER);
			CREATE TABLE IF NOT EXISTS leases(
				token INTEGER PRIMARY KEY, job INTEGER REFERENCES jobs(id), worker TEXT, until INTEGER);
			CREATE TABLE IF NOT EXISTS receipts(job INTEGER PRIMARY KEY REFERENCES jobs(id), token INTEGER);
			CREATE TABLE IF NOT EXISTS journal(seq INTEGER PRIMARY KEY, at INTEGER, detail TEXT);
			CREATE INDEX IF NOT EXISTS available ON jobs(state,due,id);
		`);
	}
	close() {
		this.#db.close();
	}
	#transaction<T>(write: boolean, body: () => T): T {
		this.#db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
		try {
			const result = body();
			this.#db.exec('COMMIT');
			return result;
		} catch (error) {
			this.#db.exec('ROLLBACK');
			throw error;
		}
	}
	#time() {
		return Number(this.#db.prepare('SELECT t FROM clock').get()!.t);
	}
	version() {
		return Number(this.#db.prepare('SELECT coalesce(max(seq),0) AS v FROM journal').get()!.v);
	}
	snapshot() {
		return this.#transaction(false, () => ({
			time: this.#time(),
			version: this.version(),
			receipts: Number(this.#db.prepare('SELECT count(*) AS n FROM receipts').get()!.n),
			jobs: this.#db
				.prepare('SELECT id,task,state,tries,due,token FROM jobs ORDER BY id')
				.all() as Job[],
			leases: this.#db
				.prepare(
					'SELECT * FROM leases WHERE token IN (SELECT token FROM jobs) OR token IN (SELECT token FROM leases ORDER BY token DESC LIMIT 10) ORDER BY token DESC'
				)
				.all() as Lease[],
			log: this.#db.prepare('SELECT * FROM journal ORDER BY seq DESC LIMIT 12').all() as Entry[]
		}));
	}
	run(command: Command): Result {
		return this.#transaction(true, () => {
			const db = this.#db;
			const now = this.#time();
			const record = (message: string, ok = true) => {
				db.prepare('INSERT INTO journal(at,detail) VALUES(?,?)').run(this.#time(), message);
				return { ok, message };
			};
			switch (command.type) {
				case 'enqueue': {
					const previous = db.prepare('SELECT id,task FROM jobs WHERE request=?').get(command.key);
					if (previous)
						return previous.task === command.task
							? record('Replay of job #' + previous.id)
							: record('Key already used for another task', false);
					const row = db
						.prepare('INSERT INTO jobs(request,task,due) VALUES(?,?,?)')
						.run(command.key, command.task, now);
					return record('Queued job #' + row.lastInsertRowid);
				}
				case 'advance': {
					db.exec('UPDATE clock SET t=t+10');
					const expired = db
						.prepare(
							`UPDATE jobs SET token=NULL,
						state=CASE WHEN tries>=3 THEN 'dead' ELSE 'ready' END
						WHERE state='running' AND due<=?`
						)
						.run(now + 10);
					return record('Clock +10s · expired ' + expired.changes);
				}
				case 'claim': {
					const job = db
						.prepare("SELECT id FROM jobs WHERE state='ready' AND due<=? ORDER BY due,id LIMIT 1")
						.get(now);
					if (!job) return record('No job is due', false);
					const lease = db
						.prepare('INSERT INTO leases(job,worker,until) VALUES(?,?,?)')
						.run(job.id!, command.worker, now + 10);
					db.prepare(
						"UPDATE jobs SET state='running', tries=tries+1, token=?, due=? WHERE id=?"
					).run(lease.lastInsertRowid, now + 10, job.id!);
					return record(
						command.worker + ' claimed #' + job.id + ' · lease ' + lease.lastInsertRowid
					);
				}
				case 'complete':
				case 'fail': {
					// Match the current grant inside the same transaction that writes the receipt.
					const job = db
						.prepare("SELECT id,tries FROM jobs WHERE token=? AND state='running' AND due>?")
						.get(command.token, now);
					if (!job) return record('Stale lease ' + command.token + ' refused', false);
					if (command.type === 'complete') {
						db.prepare('INSERT INTO receipts VALUES(?,?)').run(job.id!, command.token);
						db.prepare("UPDATE jobs SET state='done', token=NULL WHERE id=?").run(job.id!);
						return record('Committed receipt for #' + job.id);
					}
					const tries = Number(job.tries);
					const due = now + 10 * 2 ** (tries - 1);
					db.prepare('UPDATE jobs SET state=?, token=NULL, due=? WHERE id=?').run(
						tries >= 3 ? 'dead' : 'ready',
						due,
						job.id!
					);
					return record(
						tries >= 3 ? 'Dead letter #' + job.id : 'Retry #' + job.id + ' at ' + due + 's'
					);
				}
			}
		});
	}
}
