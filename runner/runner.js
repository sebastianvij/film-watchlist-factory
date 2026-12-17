#!/usr/bin/env node
'use strict';

/**
 * Software Factory runner (Basic B).
 *
 * A small HTTP service that n8n calls. It does only what n8n cannot do:
 *   1. check out the repository on a branch issue-N
 *   2. start the coding agent (Codex CLI) with the specification as its prompt
 *   3. stop the agent after 30 minutes
 *   4. check the agent's work itself (is there a change? do the tests pass?)
 *   5. push the branch (only the runner pushes, the agent never does)
 *   6. report back: done, question or stuck
 *
 * n8n starts a task with POST /task and collects finished tasks with GET /results.
 * No dependencies: Node.js 18+ only.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');

// ---------------------------------------------------------------- config

function loadDotEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 1) continue;
    const key = line.slice(0, i).trim();
    let val = line.slice(i + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}
loadDotEnv(path.join(__dirname, '.env'));

const env = (k, d) => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : d);

const cfg = {
  host: env('RUNNER_HOST', '127.0.0.1'),
  port: Number(env('RUNNER_PORT', '8765')),
  token: env('RUNNER_TOKEN', ''),
  repoUrl: env('REPO_URL', 'https://github.com/sebastianvij/film-watchlist-factory.git'),
  baseBranch: env('BASE_BRANCH', 'main'),
  workDir: path.resolve(env('WORK_DIR', path.join(__dirname, 'work'))),
  stateDir: path.resolve(env('STATE_DIR', path.join(__dirname, 'state'))),
  logsDir: path.resolve(env('LOGS_DIR', path.join(__dirname, 'logs'))),
  timeoutSec: Number(env('AGENT_TIMEOUT_SECONDS', '1800')),
  agentCmd: env('AGENT_CMD', 'codex'),
  // {outfile} = file the agent's last message is written to. The prompt arrives on stdin ("-").
  agentArgs: env('AGENT_ARGS', 'exec --sandbox workspace-write --output-last-message {outfile} -'),
  testCmd: env('TEST_CMD', ''),
  testTimeoutSec: Number(env('TEST_TIMEOUT_SECONDS', '600')),
  gitUserName: env('GIT_USER_NAME', 'Software Factory Runner'),
  gitUserEmail: env('GIT_USER_EMAIL', 'factory-runner@users.noreply.github.com'),
  extraInstructions: env(
    'AGENT_EXTRA_INSTRUCTIONS',
    'The repository contains a small Film Watchlist web app: HTML, CSS and vanilla JavaScript, ' +
      'localStorage for persistence, no backend, no build step.'
  ),
};

if (!cfg.token) {
  console.warn('WARNING: RUNNER_TOKEN is not set. Anyone who can reach this port can start tasks.');
}

const repoDir = path.join(cfg.workDir, 'repo');
fs.mkdirSync(cfg.workDir, { recursive: true });
fs.mkdirSync(cfg.stateDir, { recursive: true });
fs.mkdirSync(cfg.logsDir, { recursive: true });

// ---------------------------------------------------------------- helpers

function splitArgs(s) {
  const out = [];
  let cur = '';
  let quote = null;
  let has = false;
  for (const ch of s) {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      has = true;
    } else if (/\s/.test(ch)) {
      if (cur || has) {
        out.push(cur);
        cur = '';
        has = false;
      }
    } else {
      cur += ch;
    }
  }
  if (cur || has) out.push(cur);
  return out;
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

function tail(text, n) {
  if (!text) return '';
  return text.length <= n ? text : '...' + text.slice(text.length - n);
}

function git(args, opts = {}) {
  const r = spawnSync('git', args, {
    cwd: opts.cwd || repoDir,
    encoding: 'utf8',
    maxBuffer: 100 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (r.error) throw r.error;
  if (r.status !== 0 && !opts.allowFail) {
    throw new Error(`git ${args.join(' ')} failed: ${(r.stderr || r.stdout || '').trim()}`);
  }
  return { status: r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

function killTree(child) {
  if (!child || !child.pid) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']);
    } else {
      process.kill(-child.pid, 'SIGKILL');
    }
  } catch {
    try {
      child.kill('SIGKILL');
    } catch {
      /* already gone */
    }
  }
}

// On Windows the Codex CLI is a .cmd shim, which Node can only start through a shell.
function spawnPortable(cmd, args, opts) {
  if (process.platform === 'win32') {
    const line = [cmd, ...args]
      .map((a) => (/[\s"&|<>^]/.test(a) ? `"${a.replace(/"/g, '""')}"` : a))
      .join(' ');
    return spawn(line, [], { ...opts, shell: true });
  }
  return spawn(cmd, args, { ...opts, detached: true });
}

// ---------------------------------------------------------------- state

const resultsFile = path.join(cfg.stateDir, 'results.json');
const currentFile = path.join(cfg.stateDir, 'current.json');
let results = readJson(resultsFile, []);
let current = null; // the task being worked on right now

function saveResults() {
  writeJsonAtomic(resultsFile, results);
}

function addResult(r) {
  results = results.filter((x) => x.issue_number !== r.issue_number);
  results.push(r);
  saveResults();
}

function setCurrent(c) {
  current = c;
  if (c) writeJsonAtomic(currentFile, c);
  else if (fs.existsSync(currentFile)) fs.unlinkSync(currentFile);
}

// If the runner died in the middle of a task, report that task as stuck.
(function recoverInterrupted() {
  const interrupted = readJson(currentFile, null);
  if (interrupted) {
    addResult({
      issue_number: interrupted.issue_number,
      title: interrupted.title,
      status: 'stuck',
      branch: interrupted.branch,
      reason: 'The runner was restarted while this task was running.',
      finished_at: new Date().toISOString(),
    });
    fs.unlinkSync(currentFile);
  }
})();

// ---------------------------------------------------------------- the agent's task

function buildPrompt(task) {
  const discussion = (task.discussion || [])
    .map((d) => `--- ${d.from || 'Human'} ---\n${d.body}`)
    .join('\n\n');
  return `You are the coding agent in a small software factory. Implement the task below in the current git repository.

# Task: Issue #${task.issue_number} - ${task.title}

## Approved specification
${task.specification}
${
  discussion
    ? `\n## Discussion since the specification was written (your earlier questions and the human's answers)\n${discussion}\n`
    : ''
}
## Original idea (rough text from the issue, for context only)
${task.idea || '(none)'}

## Rules
- ${cfg.extraInstructions}
- You are on branch issue-${task.issue_number}. Do NOT switch branches, do NOT push, do NOT touch main.
- Implement what the specification and acceptance criteria describe. Do not add unrelated functionality.
- Do not edit .github/ or the runner/ folder, and do not change existing tests to make them pass.
- Write tests for the new behaviour where practical (for example Node's built-in test runner: node --test) and run them. Tell me in the summary which tests exist and how to run them.
- If the specification is unclear or information is missing, ask instead of guessing.
- IMPORTANT: AGENTS.md describes a manual workflow (commit, push, gh pr create). Ignore those steps here. You are running under the factory runner: do NOT run git add, git commit, git push or gh. The .git folder is read-only for you; the runner commits and pushes your changes and n8n opens the pull request. Just implement, test, and finish with the RESULT block.

## How to finish
End your final message with exactly ONE of these blocks, with RESULT on its own line:

RESULT: DONE
SUMMARY: <what you changed and how you verified it, 2-8 sentences>

RESULT: QUESTION
QUESTION: <your question(s) for the human>

RESULT: STUCK
REASON: <what went wrong>
`;
}

function parseAgentResult(text) {
  const matches = [...(text || '').matchAll(/^[ \t]*RESULT:[ \t]*(DONE|QUESTION|STUCK)[ \t]*$/gim)];
  if (matches.length === 0) return null;
  const m = matches[matches.length - 1];
  const status = m[1].toLowerCase();
  const rest = text.slice(m.index + m[0].length);
  const field = (label) => {
    const fm = rest.match(new RegExp(`${label}:[ \\t]*([\\s\\S]*)$`, 'i'));
    return fm ? fm[1].trim() : '';
  };
  if (status === 'done') return { status, summary: field('SUMMARY') };
  if (status === 'question') return { status, question: field('QUESTION') };
  return { status, reason: field('REASON') };
}

function runAgent(task, outfile, logPath) {
  return new Promise((resolve) => {
    const args = splitArgs(cfg.agentArgs).map((a) =>
      a.replace('{outfile}', outfile).replace('{repo}', repoDir)
    );
    const log = fs.createWriteStream(logPath, { flags: 'a' });
    log.write(`$ ${cfg.agentCmd} ${args.join(' ')}\n\n`);

    let timedOut = false;
    let child;
    try {
      child = spawnPortable(cfg.agentCmd, args, {
        cwd: repoDir,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (e) {
      log.end();
      return resolve({ exitCode: -1, timedOut: false, error: String(e.message || e) });
    }

    child.stdout.on('data', (d) => log.write(d));
    child.stderr.on('data', (d) => log.write(d));
    child.stdin.on('error', () => {});
    child.stdin.end(buildPrompt(task));

    const timer = setTimeout(() => {
      timedOut = true;
      log.write(`\n[runner] timeout after ${cfg.timeoutSec}s, killing the agent\n`);
      killTree(child);
    }, cfg.timeoutSec * 1000);

    child.on('error', (e) => {
      clearTimeout(timer);
      log.end();
      resolve({ exitCode: -1, timedOut: false, error: String(e.message || e) });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      log.end(() => resolve({ exitCode: code, timedOut }));
    });
  });
}

// ---------------------------------------------------------------- checks after the agent

function detectTestCommand() {
  if (cfg.testCmd) return cfg.testCmd;
  const pkg = readJson(path.join(repoDir, 'package.json'), null);
  const script = pkg && pkg.scripts && pkg.scripts.test;
  if (script && !/no test specified/i.test(script)) return 'npm test';
  return '';
}

function runTests() {
  const cmd = detectTestCommand();
  if (!cmd) return { ran: false, passed: null, command: '', output: '' };
  const r = spawnSync(cmd, {
    cwd: repoDir,
    shell: true,
    encoding: 'utf8',
    timeout: cfg.testTimeoutSec * 1000,
    maxBuffer: 50 * 1024 * 1024,
  });
  const output = `${r.stdout || ''}${r.stderr || ''}`;
  return { ran: true, passed: r.status === 0, command: cmd, output: tail(output, 3000) };
}

const TEST_PATH = /(^|\/)(tests?|__tests__|spec)\//i;
const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/i;

function analyseDiff() {
  const base = `origin/${cfg.baseBranch}`;
  const names = git(['diff', '--name-status', `${base}...HEAD`]).out;
  const files = [];
  const flagReasons = [];
  for (const line of names.split('\n').filter(Boolean)) {
    const [st, ...rest] = line.split('\t');
    const file = rest[rest.length - 1];
    files.push(`${st} ${file}`);
    if (file.startsWith('.github/')) flagReasons.push(`changes ${file}`);
    else if ((TEST_PATH.test(file) || TEST_FILE.test(file)) && st[0] !== 'A') {
      flagReasons.push(`${st[0] === 'D' ? 'deletes' : 'modifies'} existing test file ${file}`);
    }
  }
  const stat = git(['diff', '--stat', `${base}...HEAD`]).out;
  return { files, flagReasons, stat };
}

// ---------------------------------------------------------------- one task, start to finish

async function runTask(task) {
  const started = Date.now();
  const n = task.issue_number;
  const branch = `issue-${n}`;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const logPath = path.join(cfg.logsDir, `issue-${n}-${stamp}.log`);
  const outfile = path.join(cfg.workDir, `last-message-${n}.txt`);
  const base = { issue_number: n, title: task.title, branch, log_file: logPath };
  const finish = (r) =>
    addResult({
      ...base,
      ...r,
      duration_sec: Math.round((Date.now() - started) / 1000),
      finished_at: new Date().toISOString(),
    });

  try {
    if (fs.existsSync(outfile)) fs.unlinkSync(outfile);

    // 1. repository on the right branch
    if (!fs.existsSync(path.join(repoDir, '.git'))) {
      git(['clone', cfg.repoUrl, 'repo'], { cwd: cfg.workDir });
    }
    git(['config', 'user.name', cfg.gitUserName]);
    git(['config', 'user.email', cfg.gitUserEmail]);
    git(['fetch', 'origin', '--prune']);
    git(['checkout', '-f', cfg.baseBranch]);
    git(['reset', '--hard', `origin/${cfg.baseBranch}`]);
    git(['clean', '-fdx', '-e', 'node_modules']);
    const remoteExists =
      git(['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${branch}`], { allowFail: true })
        .status === 0;
    git(['checkout', '-B', branch, remoteExists ? `origin/${branch}` : `origin/${cfg.baseBranch}`]);

    // 2. the agent (stopped after the timeout)
    const run = await runAgent(task, outfile, logPath);
    const logText = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : '';

    if (run.timedOut) {
      return finish({
        status: 'stuck',
        reason: `The agent ran for more than ${Math.round(cfg.timeoutSec / 60)} minutes and was stopped.`,
      });
    }
    if (run.error) {
      return finish({ status: 'stuck', reason: `The agent could not be started: ${run.error}` });
    }

    const lastMessage = fs.existsSync(outfile) ? fs.readFileSync(outfile, 'utf8') : '';
    const parsed = parseAgentResult(lastMessage || logText);

    if (!parsed) {
      return finish({
        status: 'stuck',
        reason:
          `The agent finished (exit code ${run.exitCode}) without a RESULT block. ` +
          `End of its output:\n${tail(lastMessage || logText, 1500)}`,
      });
    }
    if (parsed.status === 'question') {
      return finish({ status: 'question', question: parsed.question || '(the agent gave no text)' });
    }
    if (parsed.status === 'stuck') {
      return finish({ status: 'stuck', reason: parsed.reason || 'The agent reported that it is stuck.' });
    }

    // 3. the agent says DONE: do not trust it, check it
    git(['add', '-A']);
    const dirty = git(['status', '--porcelain']).out;
    if (dirty) git(['commit', '-m', `Issue #${n}: ${task.title}`]);

    const diff = analyseDiff();
    if (diff.files.length === 0) {
      return finish({
        status: 'stuck',
        reason: 'The agent said it was done, but there is no change in the code compared with main.',
      });
    }

    const tests = runTests();
    if (tests.ran && !tests.passed) {
      return finish({
        status: 'stuck',
        reason: `The agent said it was done, but the tests fail when the runner runs them (${tests.command}):\n${tests.output}`,
      });
    }

    // 4. only the runner pushes
    git(['push', '-u', 'origin', branch]);

    return finish({
      status: 'done',
      summary: parsed.summary || '(the agent gave no summary)',
      files: diff.files,
      diff_stat: diff.stat,
      flagged: diff.flagReasons.length > 0,
      flag_reasons: diff.flagReasons,
      tests: tests.ran
        ? { ran: true, passed: true, command: tests.command }
        : { ran: false, passed: null, command: '' },
    });
  } catch (e) {
    return finish({ status: 'stuck', reason: `Runner error: ${String(e.message || e)}` });
  }
}

// ---------------------------------------------------------------- HTTP API

function send(res, code, body) {
  const data = JSON.stringify(body);
  res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) });
  res.end(data);
}

function authorised(req) {
  if (!cfg.token) return true;
  const given = String(req.headers['x-runner-token'] || '');
  const a = Buffer.from(given);
  const b = Buffer.from(cfg.token);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 2 * 1024 * 1024) {
        reject(new Error('body too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;

    if (req.method === 'GET' && p === '/health') return send(res, 200, { ok: true });
    if (!authorised(req)) return send(res, 401, { error: 'unauthorised' });

    if (req.method === 'GET' && p === '/status') {
      return send(res, 200, { current, pending_results: results.length });
    }

    if (req.method === 'POST' && p === '/task') {
      let task;
      try {
        task = JSON.parse(await readBody(req));
      } catch {
        return send(res, 400, { error: 'invalid JSON' });
      }
      const n = Number(task.issue_number);
      if (!Number.isInteger(n) || n < 1) return send(res, 400, { error: 'issue_number must be a positive integer' });
      if (!task.title || !task.specification) {
        return send(res, 400, { error: 'title and specification are required' });
      }
      task.issue_number = n;

      // one task at a time
      if (current) {
        if (current.issue_number === n) return send(res, 200, { status: 'already_running', issue_number: n });
        return send(res, 409, { status: 'busy', running_issue: current.issue_number });
      }
      setCurrent({
        issue_number: n,
        title: task.title,
        branch: `issue-${n}`,
        started_at: new Date().toISOString(),
      });
      // answer n8n at once, work in the background
      runTask(task)
        .catch((e) => console.error('runTask crashed:', e))
        .finally(() => setCurrent(null));
      return send(res, 202, { status: 'started', issue_number: n });
    }

    if (req.method === 'GET' && p === '/results') {
      return send(res, 200, { results });
    }

    const ack = p.match(/^\/results\/(\d+)\/ack$/);
    if (req.method === 'POST' && ack) {
      const n = Number(ack[1]);
      const before = results.length;
      results = results.filter((r) => r.issue_number !== n);
      saveResults();
      return send(res, 200, { acknowledged: before - results.length });
    }

    return send(res, 404, { error: 'not found' });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: String(e.message || e) });
  }
});

server.listen(cfg.port, cfg.host, () => {
  console.log(`Runner listening on http://${cfg.host}:${cfg.port}`);
  console.log(`Repository:  ${cfg.repoUrl} (base branch ${cfg.baseBranch})`);
  console.log(`Work folder: ${repoDir}`);
  console.log(`Agent:       ${cfg.agentCmd} ${cfg.agentArgs}`);
  console.log(`Timeout:     ${cfg.timeoutSec}s per task`);
});
