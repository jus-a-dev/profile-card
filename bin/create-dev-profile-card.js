#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { render, normalizeProfile, ProfileError } = require('../lib/render');
const { version } = require('../package.json');

const HELP = `create-dev-profile-card ${version}

Generate a responsive profile card page (one index.html, no dependencies)
with light/dark mode and a "skill proof" panel.

Usage
  npx create-dev-profile-card [folder] [options]
  npm init dev-profile-card [folder] -- [options]

Arguments
  folder              where to write index.html and profile.json (default: profile-card)

Options
  -c, --config FILE   read the profile from a JSON file instead of asking questions
  -y, --yes           skip the questions and use placeholder content
  -f, --force         overwrite an existing index.html
  -h, --help          show this help
  -v, --version       show the version

Edit profile.json later and regenerate with:
  npx create-dev-profile-card <folder> --config <folder>/profile.json --force
`;

const PLACEHOLDER_PROFILE = {
  name: 'Alex Morgan',
  role: 'Full-Stack Developer',
  meta: 'Open to work · Remote',
  bio: 'I build fast, accessible web apps and the APIs behind them.',
  link: { url: 'https://github.com/your-username', label: 'GitHub' },
  skills: [
    {
      name: 'JavaScript',
      proof: {
        project: 'task-tracker',
        stack: 'React · TypeScript · Vite',
        text: 'Replace this with a project that shows the skill: what it does and what you built.',
        stat: { value: '98', label: 'Lighthouse accessibility score' },
        url: 'https://github.com/your-username/task-tracker',
      },
    },
    {
      name: 'CSS',
      proof: {
        project: 'design-system',
        stack: 'CSS custom properties · Storybook',
        text: 'Replace this with a project that shows the skill.',
        stat: { value: '40 components', label: 'themable in light and dark' },
      },
    },
    {
      name: 'Node.js',
      proof: {
        project: 'notes-api',
        stack: 'Node.js · Express · PostgreSQL',
        text: 'Replace this with a project that shows the skill.',
        stat: { value: '120 ms', from: 900, label: 'p95 latency after adding caching (was 900 ms)' },
      },
    },
  ],
};

function fail(message, code = 1) {
  process.stderr.write(`\x1b[31m✖\x1b[0m ${message}\n`);
  process.exit(code);
}

async function askProfile() {
  const readline = require('node:readline/promises');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.on('SIGINT', () => { rl.close(); process.stdout.write('\n'); process.exit(130); });

  const ask = async (question, fallback = '') => {
    const shown = fallback ? ` \x1b[2m(${fallback})\x1b[0m` : '';
    const answer = (await rl.question(`  ${question}${shown}: `)).trim();
    return answer || fallback;
  };
  const askUrl = async (question) => {
    for (;;) {
      const answer = await ask(question);
      if (!answer || /^https?:\/\/\S+$/i.test(answer)) return answer;
      process.stdout.write('    Please enter a full link starting with https://, or leave it empty.\n');
    }
  };
  const yes = async (question) => /^y(es)?$/i.test(await ask(`${question} (y/N)`));

  try {
    process.stdout.write('\nAbout you\n');
    const profile = {
      name: await ask('Your name', PLACEHOLDER_PROFILE.name),
      role: await ask('Professional role', PLACEHOLDER_PROFILE.role),
      meta: await ask('Short line under the role (optional)'),
      bio: await ask('One-sentence bio (optional)'),
      link: { url: await askUrl('Profile link, e.g. https://github.com/you (optional)') },
      skills: [],
    };

    process.stdout.write('\nThree technical skills. For each, you can add a project that proves it.\n');
    for (let i = 0; i < 3; i++) {
      const skill = { name: await ask(`Skill ${i + 1}`, PLACEHOLDER_PROFILE.skills[i].name) };
      if (await yes('    Add a project for it?')) {
        const proof = {
          project: await ask('    Project name', 'my-project'),
          text: await ask('    What it is and what you did, in a sentence', 'Describe the project here.'),
          stack: await ask('    Tech stack (optional)'),
        };
        const value = await ask('    Key number, e.g. 95% or 120 ms (optional)');
        if (value) proof.stat = { value, label: await ask('    What the number means (optional)') };
        proof.url = await askUrl('    Project link (optional)');
        skill.proof = proof;
      }
      profile.skills.push(skill);
    }
    return profile;
  } catch (err) {
    if (err && err.code === 'ABORT_ERR') process.exit(130);
    throw err;
  } finally {
    rl.close();
  }
}

async function main() {
  let args;
  try {
    args = parseArgs({
      allowPositionals: true,
      options: {
        config: { type: 'string', short: 'c' },
        yes: { type: 'boolean', short: 'y' },
        force: { type: 'boolean', short: 'f' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
      },
    });
  } catch (err) {
    fail(`${err.message}\nRun with --help to see the options.`);
  }
  const { values: opts, positionals } = args;

  if (opts.help) return void process.stdout.write(HELP);
  if (opts.version) return void process.stdout.write(`${version}\n`);
  if (positionals.length > 1) fail('Give at most one folder.');

  const outDir = path.resolve(positionals[0] || 'profile-card');
  const htmlPath = path.join(outDir, 'index.html');
  const jsonPath = path.join(outDir, 'profile.json');

  if (fs.existsSync(htmlPath) && !opts.force) {
    fail(`${path.relative(process.cwd(), htmlPath) || htmlPath} already exists. Use --force to overwrite it.`);
  }

  let raw;
  let configPath = null;
  if (opts.config) {
    configPath = path.resolve(opts.config);
    try {
      raw = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    } catch (err) {
      fail(err.code === 'ENOENT' ? `Can't find ${opts.config}` : `Can't read ${opts.config}: ${err.message}`);
    }
  } else if (opts.yes) {
    raw = PLACEHOLDER_PROFILE;
  } else if (process.stdin.isTTY) {
    raw = await askProfile();
  } else {
    fail('No terminal to ask questions in. Pass --yes for placeholder content, or --config profile.json.');
  }

  let html;
  let profile;
  try {
    profile = normalizeProfile(raw);
    html = render(raw);
  } catch (err) {
    if (err instanceof ProfileError) fail(`Profile problem: ${err.message}`);
    throw err;
  }

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(htmlPath, html);
  // Keep the editable source next to the page, unless it is the file we just read.
  if (configPath !== jsonPath) fs.writeFileSync(jsonPath, `${JSON.stringify(raw, null, 2)}\n`);

  const rel = path.relative(process.cwd(), outDir) || '.';
  const proofs = profile.skills.filter((s) => s.proof).length;
  process.stdout.write(`
\x1b[32m✔\x1b[0m Created a profile card for ${profile.name} in ${rel}/
    index.html    the page (${profile.skills.length} skills, ${proofs} with a project)
    profile.json  your details: edit it, then regenerate

Open it:      open ${path.join(rel, 'index.html')}   (Linux: xdg-open, Windows: start)
Regenerate:   npx create-dev-profile-card ${rel} --config ${path.join(rel, 'profile.json')} --force
Publish:      push the folder to GitHub and turn on Pages (Settings → Pages → main, / (root))
`);
}

main().catch((err) => fail(err && err.stack ? err.stack : String(err)));
