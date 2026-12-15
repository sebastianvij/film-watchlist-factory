#!/usr/bin/env node
'use strict';

// Integration test of the runner with a fake agent and a local "origin" repository.
// Run: node runner/test/selftest.js

const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const PORT = 18765;
const TOKEN = 'test-token';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-test-'));
const origin = path.join(tmp, 'origin.git');
const seed = path.join(tmp, 'seed');

function sh(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

// origin repository with a main branch
sh('git', ['init', '--bare', '-b', 'main', origin], tmp);
sh('git', ['init', '-b', 'main', seed], tmp);
sh('git', ['config', 'user.email', 't@t'], seed);
sh('git', ['config', 'user.name', 't'], seed);
fs.writeFileSync(path.join(seed, 'README.md'), '# seed\n');
fs.mkdirSync(path.join(seed, 'tests'));
fs.writeFileSync(path.join(seed, 'tests', 'old.test.js'), '// existing test\n');
sh('git', ['add', '-A'], seed);
sh('git', ['commit', '-m', 'seed'], seed);
sh('git', ['remote', 'add', 'origin', origin], seed);
sh('git', ['push', 'origin', 'main'], seed);

function request(method, p, body, token = TOKEN) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        host: '127.0.0.1',
        port: PORT,
        path: p,
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'x-runner-token': token } : {}),
          ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
        },
      },
      (res) => {
        let buf = '';
        res.on('data', (c) => (buf += c));
        res.on('end', () => resolve({ status: res.statusCode, body: buf ? JSON.parse(buf) : null }));
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(name, cond, extra) {
  if (cond) console.log(`  ok   ${name}`);
  else {
    failures++;
    console.log(`  FAIL ${name}${extra ? ' -> ' + JSON.stringify(extra) : ''}`);
  }
}

async function waitResult(n, timeoutMs = 40000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const { body } = await request('GET', '/results');
    const r = body.results.find((x) => x.issue_number === n);
    if (r) return r;
    await sleep(300);
  }
  throw new Error(`no result for issue ${n}`);
}

function task(n, mode, extra = {}) {
  return {
    issue_number: n,
    title: `Test task [mode:${mode}]`,
    idea: 'rough idea',
    specification: '## Objective\nx\n## User Story\nx\n## Acceptance Criteria\nx',
    discussion: [],
    ...extra,
  };
}

async function runOne(n, mode, extra) {
  const r = await request('POST', '/task', task(n, mode, extra));
  if (r.status !== 202) throw new Error(`task ${n} not accepted: ${r.status} ${JSON.stringify(r.body)}`);
  const result = await waitResult(n);
  await request('POST', `/results/${n}/ack`);
  return result;
}

(async () => {
  const runner = spawn(process.execPath, [path.join(__dirname, '..', 'runner.js')], {
    env: {
      ...process.env,
      RUNNER_PORT: String(PORT),
      RUNNER_TOKEN: TOKEN,
      REPO_URL: origin,
      WORK_DIR: path.join(tmp, 'work'),
      STATE_DIR: path.join(tmp, 'state'),
      LOGS_DIR: path.join(tmp, 'logs'),
      AGENT_CMD: process.execPath,
      AGENT_ARGS: `"${path.join(__dirname, 'fake-agent.js')}" {outfile}`,
      AGENT_TIMEOUT_SECONDS: '4',
    },
    stdio: ['ignore', 'inherit', 'inherit'],
  });

  try {
    for (let i = 0; i < 50; i++) {
      try {
        if ((await request('GET', '/health', null, '')).status === 200) break;
      } catch {
        await sleep(100);
      }
    }

    console.log('auth');
    check('health needs no token', (await request('GET', '/health', null, '')).status === 200);
    check('task without token -> 401', (await request('POST', '/task', task(1, 'done'), '')).status === 401);
    check('wrong token -> 401', (await request('POST', '/task', task(1, 'done'), 'nope')).status === 401);
    check('bad body -> 400', (await request('POST', '/task', { issue_number: 'x' })).status === 400);

    console.log('one task at a time');
    const first = await request('POST', '/task', task(11, 'hang'));
    check('first task accepted (202)', first.status === 202, first);
    const second = await request('POST', '/task', task(12, 'done'));
    check('other issue while busy -> 409', second.status === 409, second);
    const same = await request('POST', '/task', task(11, 'hang'));
    check('same issue again -> 200 already_running', same.status === 200 && same.body.status === 'already_running', same);
    const hung = await waitResult(11);
    check('hanging agent is killed after the timeout -> stuck', hung.status === 'stuck' && /stopped/.test(hung.reason), hung);
    await request('POST', '/results/11/ack');

    console.log('happy path');
    const done = await runOne(21, 'done');
    check('done', done.status === 'done', done);
    check('summary passed on', /feature-21/.test(done.summary || ''), done);
    check('changed files listed', (done.files || []).some((f) => f.includes('feature-21.txt')), done);
    check('no tests configured is reported', done.tests && done.tests.ran === false, done);
    check('not flagged', done.flagged === false, done);
    const heads = sh('git', ['ls-remote', '--heads', origin], tmp);
    check('branch issue-21 pushed to origin', /refs\/heads\/issue-21/.test(heads), heads);
    check('main untouched', !/feature-21/.test(sh('git', ['--git-dir', origin, 'log', 'main', '--stat'], tmp)));

    console.log('checks of the agent\'s work');
    const nochange = await runOne(22, 'nochange');
    check('"done" without changes -> stuck', nochange.status === 'stuck' && /no change/.test(nochange.reason), nochange);
    const failing = await runOne(23, 'failtests');
    check('failing tests -> stuck', failing.status === 'stuck' && /tests fail/.test(failing.reason), failing);
    check('failing tests: branch not pushed', !/issue-23/.test(sh('git', ['ls-remote', '--heads', origin], tmp)));
    const passing = await runOne(24, 'passtests');
    check('passing tests -> done, tests.ran true', passing.status === 'done' && passing.tests.ran && passing.tests.passed, passing);
    const flagged = await runOne(25, 'flag');
    check('change in .github -> flagged', flagged.status === 'done' && flagged.flagged && /\.github/.test(flagged.flag_reasons.join()), flagged);

    console.log('agent reports');
    const q = await runOne(31, 'question');
    check('question', q.status === 'question' && /1-5/.test(q.question), q);
    const st = await runOne(32, 'stuck');
    check('stuck with reason', st.status === 'stuck' && /could not find/.test(st.reason), st);
    const nr = await runOne(33, 'noresult');
    check('no RESULT block -> stuck', nr.status === 'stuck' && /without a RESULT block/.test(nr.reason), nr);

    console.log('discussion reaches the agent');
    const disc = await runOne(34, 'sawdiscussion', {
      discussion: [
        { from: 'Codex (earlier question)', body: 'Should ratings be 1-5 or 1-10?' },
        { from: 'Human', body: 'Use 1-5.' },
      ],
    });
    check('questions and answers are in the prompt', disc.status === 'done' && /saw discussion/.test(disc.summary), disc);

    console.log('results and acknowledgement');
    const pending = (await request('GET', '/results')).body.results;
    check('acknowledged results are gone', pending.length === 0, pending);
    const idle = (await request('GET', '/status')).body;
    check('runner is idle again', idle.current === null, idle);
  } catch (e) {
    failures++;
    console.log('ERROR', e);
  } finally {
    runner.kill();
  }
  console.log(failures === 0 ? '\nALL OK' : `\n${failures} FAILED`);
  process.exit(failures === 0 ? 0 : 1);
})();
