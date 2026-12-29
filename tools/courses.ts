import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

function run(path: string) {
	execFileSync(process.execPath, [path], { stdio: 'inherit' });
}

for (const dir of readdirSync('.').filter((name) => name.endsWith('-course'))) {
	console.log(dir);
	run(dir + '/build.ts');
	run(dir + '/verify.ts');
}
run('meridian-course/tools/exit-criteria.ts');
