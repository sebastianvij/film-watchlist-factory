#!/usr/bin/env node
'use strict';

// A fake coding agent for testing the runner without Codex.
// It reads the prompt on stdin, picks a behaviour from "[mode:xxx]" in the task title,
// and writes its last message to the file given as argv[2].

const fs = require('fs');
const path = require('path');

const outfile = process.argv[2];
let prompt = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => (prompt += d));
process.stdin.on('end', () => {
  const head = prompt.match(/# Task: Issue #(\d+) - (.*)/);
  const n = head ? head[1] : '0';
  const title = head ? head[2] : '';
  const mode = (title.match(/\[mode:(\w+)\]/) || [, 'done'])[1];
  const say = (text) => fs.writeFileSync(outfile, text);

  switch (mode) {
    case 'done':
      fs.writeFileSync(`feature-${n}.txt`, `implemented issue ${n}\n`);
      say(`I added feature-${n}.txt.\n\nRESULT: DONE\nSUMMARY: Added feature-${n}.txt with the feature.`);
      break;
    case 'nochange':
      say('RESULT: DONE\nSUMMARY: I think it was already implemented.');
      break;
    case 'question':
      say('RESULT: QUESTION\nQUESTION: Should ratings be 1-5 or 1-10?');
      break;
    case 'stuck':
      say('RESULT: STUCK\nREASON: I could not find the file to change.');
      break;
    case 'noresult':
      say('I did some work but forgot the result block.');
      break;
    case 'flag':
      fs.mkdirSync('.github/workflows', { recursive: true });
      fs.writeFileSync(path.join('.github', 'workflows', 'ci.yml'), 'name: ci\n');
      say('RESULT: DONE\nSUMMARY: Added a CI file.');
      break;
    case 'failtests':
      fs.writeFileSync('package.json', JSON.stringify({ scripts: { test: 'node -e "process.exit(1)"' } }));
      fs.writeFileSync(`feature-${n}.txt`, 'x\n');
      say('RESULT: DONE\nSUMMARY: Done, tests included.');
      break;
    case 'passtests':
      fs.writeFileSync('package.json', JSON.stringify({ scripts: { test: 'node -e "process.exit(0)"' } }));
      fs.writeFileSync(`feature-${n}.txt`, 'x\n');
      say('RESULT: DONE\nSUMMARY: Done, tests pass.');
      break;
    case 'hang':
      setInterval(() => {}, 1000); // never finishes: the runner must kill it
      return;
    case 'sawdiscussion': {
      const ok = /Should ratings be 1-5/.test(prompt) && /Use 1-5/.test(prompt);
      fs.writeFileSync(`feature-${n}.txt`, ok ? 'saw discussion\n' : 'did not see discussion\n');
      say(`RESULT: DONE\nSUMMARY: ${ok ? 'saw discussion' : 'did not see discussion'}`);
      break;
    }
    default:
      say('RESULT: STUCK\nREASON: unknown fake mode');
  }
  process.exit(0);
});
