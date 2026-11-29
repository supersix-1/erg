// Task tracker. Reads the task files in docs/tasks/ and answers "what can be worked
// on right now, and which tasks are safe to do at the same time?".
//
//   npm run tasks                    full board, plus what is ready
//   npm run tasks -- --ready         only the ready list
//   npm run tasks -- --json          everything as JSON (for scripts)
//   npm run tasks -- --validate      check the task files for mistakes (used by `npm run check`)
//   npm run tasks -- set T1 done     change a task's status (todo | in-progress | done)
//
// Each task file starts with a small header between two `---` lines, e.g.
//   id: T1
//   title: Dune shape
//   milestone: M2
//   status: todo
//   who: agent            (or: eric — a step only Eric can do)
//   depends: [S0]
//   owns: [src/terrain/dunes.js, tests/unit/dunes.test.js]
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const DIR = 'docs/tasks';
const STATUSES = ['todo', 'in-progress', 'done'];
// Agents may build this many milestones past the last one Eric has signed off.
// It keeps several agents busy without stacking lots of work on something that
// might not feel right yet. Eric signs off by completing a gate task (G1, G2, ...).
const WORK_AHEAD = 4;
// Files several tasks legitimately touch. They have their own rules (see CLAUDE.md)
// and are ignored by the "two tasks own the same file" check.
const SHARED = new Set([
  'src/tuning.js',
  'src/systems.js',
  'src/types.js',
  'src/core/settings.js',
  'src/debug/hooks.js',
  'package.json',
]);

function parseHeader(text, file) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match) throw new Error(`${file}: missing the --- header block`);
  const task = { file, depends: [], owns: [], who: 'agent' };
  for (const line of match[1].split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const m = line.match(/^(\w+):\s*(.*)$/);
    if (!m) throw new Error(`${file}: cannot read header line "${line}"`);
    const [, key, raw] = m;
    const value = raw.trim();
    task[key] = value.startsWith('[')
      ? value
          .slice(1, -1)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : value;
  }
  return task;
}

async function loadTasks() {
  const files = (await readdir(DIR)).filter((f) => f.endsWith('.md') && f !== 'README.md' && !f.startsWith('_')).sort();
  const tasks = [];
  for (const f of files) tasks.push(parseHeader(await readFile(join(DIR, f), 'utf8'), f));
  return tasks;
}

const milestoneNumber = (t) => Number(String(t.milestone).replace(/\D/g, ''));

function analyse(tasks) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const problems = [];

  for (const t of tasks) {
    for (const key of ['id', 'title', 'milestone', 'status']) if (!t[key]) problems.push(`${t.file}: missing "${key}"`);
    if (t.id && !t.file.startsWith(`${t.id}-`)) problems.push(`${t.file}: file name must start with "${t.id}-"`);
    if (!STATUSES.includes(t.status)) problems.push(`${t.file}: status "${t.status}" is not one of ${STATUSES.join(', ')}`);
    if (!['agent', 'eric'].includes(t.who)) problems.push(`${t.file}: who must be "agent" or "eric"`);
    if (!/^M\d+$/.test(t.milestone ?? '')) problems.push(`${t.file}: milestone must look like M3`);
    for (const d of t.depends) if (!byId.has(d)) problems.push(`${t.file}: depends on unknown task "${d}"`);
  }
  if (byId.size !== tasks.length) problems.push('two task files share the same id');

  // Everything a task depends on, directly or through other tasks.
  const upstream = new Map();
  const visit = (id, trail) => {
    if (upstream.has(id)) return upstream.get(id);
    if (trail.includes(id)) {
      problems.push(`dependency loop: ${[...trail, id].join(' -> ')}`);
      return new Set();
    }
    const all = new Set();
    for (const d of byId.get(id)?.depends ?? []) {
      all.add(d);
      for (const u of visit(d, [...trail, id])) all.add(u);
    }
    upstream.set(id, all);
    return all;
  };
  for (const t of tasks) visit(t.id, []);

  // Two tasks may only own the same file if one comes strictly after the other.
  const ordered = (a, b) => upstream.get(a.id)?.has(b.id) || upstream.get(b.id)?.has(a.id);
  for (let i = 0; i < tasks.length; i++) {
    for (let j = i + 1; j < tasks.length; j++) {
      const a = tasks[i];
      const b = tasks[j];
      const clash = a.owns.filter((f) => !SHARED.has(f) && b.owns.includes(f));
      if (clash.length && !ordered(a, b)) {
        problems.push(`${a.id} and ${b.id} both own ${clash.join(', ')} but neither depends on the other`);
      }
    }
  }

  // The last milestone in an unbroken run of signed-off gates, starting from M1.
  const gates = tasks.filter((t) => t.who === 'eric').sort((a, b) => milestoneNumber(a) - milestoneNumber(b));
  let signedOff = 0;
  for (const g of gates) {
    if (g.status === 'done' && milestoneNumber(g) === signedOff + 1) signedOff = milestoneNumber(g);
    else break;
  }
  const limit = signedOff + WORK_AHEAD;

  for (const t of tasks) {
    const depsDone = t.depends.every((d) => byId.get(d)?.status === 'done');
    t.waitingOn = t.depends.filter((d) => byId.get(d)?.status !== 'done');
    t.beyondLimit = t.who === 'agent' && milestoneNumber(t) > limit;
    t.ready = t.status === 'todo' && depsDone && !t.beyondLimit;
  }
  return { problems, signedOff, limit };
}

function print(tasks, { signedOff, limit }, { readyOnly }) {
  const mark = { todo: '[ ]', 'in-progress': '[~]', done: '[x]' };
  if (!readyOnly) {
    let current = '';
    for (const t of [...tasks].sort((a, b) => milestoneNumber(a) - milestoneNumber(b) || a.id.localeCompare(b.id, 'en', { numeric: true }))) {
      if (t.milestone !== current) {
        current = t.milestone;
        console.log(`\n${current}`);
      }
      const note = t.status !== 'todo' ? '' : t.ready ? '  <- ready' : t.beyondLimit ? '  (waiting for Eric to sign off earlier milestones)' : `  (needs ${t.waitingOn.join(', ')})`;
      console.log(`  ${mark[t.status]} ${t.id.padEnd(4)} ${t.who === 'eric' ? 'ERIC: ' : ''}${t.title}${note}`);
    }
    console.log(`\nEric has signed off through M${signedOff}. Agents may work up to M${limit}.`);
  }

  const inProgress = tasks.filter((t) => t.status === 'in-progress');
  if (inProgress.length) console.log(`\nIN PROGRESS: ${inProgress.map((t) => t.id).join(', ')}`);

  const readyAgent = tasks.filter((t) => t.ready && t.who === 'agent');
  const readyEric = tasks.filter((t) => t.ready && t.who === 'eric');
  console.log('\nREADY FOR AGENTS (safe to run all of these at the same time):');
  if (!readyAgent.length) console.log('  nothing');
  for (const t of readyAgent) console.log(`  ${t.id.padEnd(4)} ${t.title}   -> docs/tasks/${t.file}`);
  console.log('\nWAITING ON ERIC:');
  if (!readyEric.length) console.log('  nothing');
  for (const t of readyEric) console.log(`  ${t.id.padEnd(4)} ${t.title}   -> docs/tasks/${t.file}`);
}

async function setStatus(id, status) {
  if (!STATUSES.includes(status)) throw new Error(`status must be one of ${STATUSES.join(', ')}`);
  const tasks = await loadTasks();
  const task = tasks.find((t) => t.id === id);
  if (!task) throw new Error(`no task with id ${id}`);
  const path = join(DIR, task.file);
  const text = await readFile(path, 'utf8');
  await writeFile(path, text.replace(/^status:.*$/m, `status: ${status}`));
  console.log(`${id}: ${task.status} -> ${status}`);
}

const argv = process.argv.slice(2);
try {
  if (argv[0] === 'set') {
    await setStatus(argv[1], argv[2]);
  } else {
    const tasks = await loadTasks();
    const result = analyse(tasks);
    if (argv.includes('--json')) {
      console.log(JSON.stringify({ ...result, tasks }, null, 2));
    } else if (argv.includes('--validate')) {
      if (result.problems.length) {
        console.error(`Task files have ${result.problems.length} problem(s):\n  ${result.problems.join('\n  ')}`);
        process.exit(1);
      }
      console.log(`Task files OK (${tasks.length} tasks).`);
    } else {
      print(tasks, result, { readyOnly: argv.includes('--ready') });
      if (result.problems.length) console.log(`\nPROBLEMS:\n  ${result.problems.join('\n  ')}`);
    }
  }
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
