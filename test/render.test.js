'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { render, normalizeProfile, parseStat, ProfileError } = require('../lib/render');

const CLI = path.join(__dirname, '..', 'bin', 'create-dev-profile-card.js');
const base = () => ({ name: 'Ada Lovelace', role: 'Engineer', skills: ['A', 'B', 'C'] });
const dataOf = (html) => JSON.parse(html.match(/<script type="application\/json" id="profile-data">([\s\S]*?)<\/script>/)[1]);

test('fills every placeholder', () => {
  const html = render(base());
  assert.doesNotMatch(html, /\{\{[A-Z_]+\}\}/);
  assert.match(html, /<h1 id="name">Ada Lovelace<\/h1>/);
  assert.match(html, /<title>Ada Lovelace · Engineer<\/title>/);
  assert.match(html, />AL<\/div>/, 'initials come from the name');
});

test('escapes HTML in every text field', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const html = render({ ...base(), name: evil, role: evil, meta: evil, bio: evil, skills: [evil] });
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test('text in the JSON block cannot close the script tag', () => {
  const html = render({ ...base(), skills: [{ name: 'X', proof: { project: 'p', text: '</script><script>alert(1)</script>' } }] });
  assert.equal(html.match(/<\/script>/g).length, 3, 'only the page\'s own three script tags close');
  assert.equal(dataOf(html).proofs['0'].text, '</script><script>alert(1)</script>', 'the text survives round-trip');
});

test('"$" patterns in user text are kept literally', () => {
  assert.match(render({ ...base(), bio: "costs $& and $' and $1" }), /costs \$&amp; and \$&#39; and \$1/);
});

test('rejects non-http links', () => {
  for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'not a url']) {
    assert.throws(() => normalizeProfile({ ...base(), link: { url: bad } }), ProfileError);
    assert.throws(() => normalizeProfile({ ...base(), skills: [{ name: 'X', proof: { project: 'p', text: 't', url: bad } }] }), ProfileError);
  }
});

test('validates required fields and skill count', () => {
  assert.throws(() => normalizeProfile({ ...base(), name: '  ' }), /name is required/);
  assert.throws(() => normalizeProfile({ ...base(), role: undefined }), /role is required/);
  assert.throws(() => normalizeProfile({ ...base(), skills: [] }), /at least one skill/);
  assert.throws(() => normalizeProfile({ ...base(), skills: Array(7).fill('x') }), /at most 6/);
  assert.throws(() => normalizeProfile({ ...base(), skills: [{ name: 'X', proof: { project: 'p' } }] }), /skills\[0\]\.proof\.text is required/);
});

test('parses stats into count-up parts or plain text', () => {
  assert.deepEqual(parseStat({ value: '730.9', from: 11 }, 's'), { prefix: '', from: 11, to: 730.9, decimals: 1, suffix: '', label: '' });
  assert.deepEqual(parseStat({ value: 'rank 1', from: 2, label: 'L' }, 's'), { prefix: 'rank ', from: 2, to: 1, decimals: 0, suffix: '', label: 'L' });
  assert.deepEqual(parseStat({ value: '95%' }, 's'), { prefix: '', from: 0, to: 95, decimals: 0, suffix: '%', label: '' });
  assert.deepEqual(parseStat({ value: '11 → 731' }, 's'), { text: '11 → 731', label: '' });
  assert.deepEqual(parseStat({ value: 42 }, 's').to, 42, 'numbers are accepted as values');
});

test('skills without a project render as static chips, and the hint counts only proofs', () => {
  const html = render({ ...base(), skills: ['A', { name: 'B', proof: { project: 'p', text: 't' } }] });
  assert.match(html, /<span class="skill static">/);
  assert.equal((html.match(/<button class="skill"/g) || []).length, 1);
  assert.match(html, /<kbd>1<\/kbd> for the skill/);
  assert.deepEqual(Object.keys(dataOf(html).proofs), ['1']);
});

test('no link means no action buttons', () => {
  const html = render(base());
  assert.doesNotMatch(html, /id="copyBtn"/);
  assert.equal(dataOf(html).link, null);
});

test('CLI: --yes writes index.html and profile.json, and refuses to overwrite without --force', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pcard-'));
  const out = path.join(dir, 'card');
  execFileSync(process.execPath, [CLI, out, '--yes']);
  assert.ok(fs.existsSync(path.join(out, 'index.html')));
  const saved = JSON.parse(fs.readFileSync(path.join(out, 'profile.json'), 'utf8'));
  assert.equal(saved.name, 'Alex Morgan');

  const again = spawnSync(process.execPath, [CLI, out, '--yes'], { encoding: 'utf8' });
  assert.equal(again.status, 1);
  assert.match(again.stderr, /already exists/);

  saved.name = 'Grace Hopper';
  fs.writeFileSync(path.join(out, 'profile.json'), JSON.stringify(saved));
  execFileSync(process.execPath, [CLI, out, '--config', path.join(out, 'profile.json'), '--force']);
  assert.match(fs.readFileSync(path.join(out, 'index.html'), 'utf8'), /<h1 id="name">Grace Hopper<\/h1>/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('CLI: reports a bad profile clearly, and refuses to prompt without a terminal', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pcard-'));
  const cfg = path.join(dir, 'p.json');
  fs.writeFileSync(cfg, JSON.stringify({ name: 'X', skills: ['a'] }));
  const bad = spawnSync(process.execPath, [CLI, dir, '--config', cfg], { encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /Profile problem: role is required/);

  const noTty = spawnSync(process.execPath, [CLI, path.join(dir, 'x')], { encoding: 'utf8', input: '' });
  assert.equal(noTty.status, 1);
  assert.match(noTty.stderr, /No terminal/);
  fs.rmSync(dir, { recursive: true, force: true });
});
