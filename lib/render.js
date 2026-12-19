'use strict';

const fs = require('node:fs');
const path = require('node:path');

const TEMPLATE_PATH = path.join(__dirname, '..', 'template', 'index.html');
const MAX_SKILLS = 6;

class ProfileError extends Error {}

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Read an optional or required string field, trimmed, with a length cap. */
function str(value, where, { required = false, max = 200 } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw new ProfileError(`${where} is required`);
    return '';
  }
  if (typeof value !== 'string') throw new ProfileError(`${where} must be a string`);
  const s = value.trim();
  if (required && !s) throw new ProfileError(`${where} is required`);
  if (s.length > max) throw new ProfileError(`${where} must be at most ${max} characters`);
  return s;
}

/** Only http(s) links: blocks javascript: and data: URLs from ending up in an href. */
function url(value, where) {
  const s = str(value, where, { max: 500 });
  if (!s) return '';
  let u;
  try { u = new URL(s); } catch { throw new ProfileError(`${where} must be a full URL, e.g. https://github.com/you`); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new ProfileError(`${where} must start with http:// or https://`);
  return u.href;
}

function initialsOf(name) {
  const letters = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => [...w][0].toUpperCase());
  return letters.join('') || '?';
}

/**
 * "730.9" counts up to 730.9; "rank 1" keeps "rank " and counts the 1; "95%" keeps "%".
 * A value with no single number in it (e.g. "11 → 731") is shown as plain text.
 */
function parseStat(stat, where) {
  if (stat === undefined || stat === null) return null;
  if (typeof stat !== 'object' || Array.isArray(stat)) throw new ProfileError(`${where} must be an object like {"value": "95%", "label": "..."}`);
  const value = str(stat.value === undefined ? undefined : String(stat.value), `${where}.value`, { required: true, max: 24 });
  const label = str(stat.label, `${where}.label`, { max: 120 });
  const m = value.match(/^(\D*?)(-?\d+(?:\.\d+)?)(\D*)$/);
  if (!m) return { text: value, label };
  let from = 0;
  if (stat.from !== undefined) {
    from = Number(stat.from);
    if (!Number.isFinite(from)) throw new ProfileError(`${where}.from must be a number`);
  }
  return { prefix: m[1], from, to: Number(m[2]), decimals: (m[2].split('.')[1] || '').length, suffix: m[3], label };
}

/** Check a raw profile object and return a clean copy, or throw ProfileError naming the bad field. */
function normalizeProfile(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ProfileError('profile must be a JSON object');

  const name = str(raw.name, 'name', { required: true, max: 80 });
  const profile = {
    name,
    role: str(raw.role, 'role', { required: true, max: 80 }),
    initials: str(raw.initials, 'initials', { max: 3 }) || initialsOf(name),
    meta: str(raw.meta, 'meta', { max: 120 }),
    bio: str(raw.bio, 'bio', { max: 280 }),
    link: null,
    skills: [],
  };

  if (raw.link !== undefined && raw.link !== null) {
    const linkUrl = url(raw.link.url, 'link.url');
    if (linkUrl) {
      const isGitHub = new URL(linkUrl).hostname === 'github.com';
      profile.link = { url: linkUrl, label: str(raw.link.label, 'link.label', { max: 30 }) || (isGitHub ? 'GitHub' : 'Website') };
    }
  }

  if (!Array.isArray(raw.skills) || raw.skills.length === 0) throw new ProfileError('skills must be a list with at least one skill');
  if (raw.skills.length > MAX_SKILLS) throw new ProfileError(`skills can have at most ${MAX_SKILLS} entries`);

  raw.skills.forEach((skill, i) => {
    const where = `skills[${i}]`;
    const s = typeof skill === 'string' ? { name: skill } : skill;
    if (!s || typeof s !== 'object') throw new ProfileError(`${where} must be a string or an object`);
    const out = { name: str(s.name, `${where}.name`, { required: true, max: 40 }), proof: null };
    if (s.proof !== undefined && s.proof !== null) {
      const p = s.proof;
      out.proof = {
        project: str(p.project, `${where}.proof.project`, { required: true, max: 80 }),
        stack: str(p.stack, `${where}.proof.stack`, { max: 160 }),
        text: str(p.text, `${where}.proof.text`, { required: true, max: 400 }),
        stat: parseStat(p.stat, `${where}.proof.stat`),
        url: url(p.url, `${where}.proof.url`),
        note: str(p.note, `${where}.proof.note`, { max: 160 }),
      };
    }
    profile.skills.push(out);
  });

  return profile;
}

/** JSON that is safe inside a <script> element: no "</script>" breakout, no raw line separators. */
function jsonForScript(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

const GITHUB_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5a11.5 11.5 0 0 0-3.6 22.4c.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0C17.3 4.7 18.3 5 18.3 5c.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.2c0 .3.2.7.8.6A11.5 11.5 0 0 0 12 .5z"/></svg>';
const LINK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>';
const COPY_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';

/** Render a profile (raw or normalized) into a complete HTML page. */
function render(rawProfile, template = fs.readFileSync(TEMPLATE_PATH, 'utf8')) {
  const p = normalizeProfile(rawProfile);
  const e = escapeHtml;

  const proofs = {};
  const skillsHtml = p.skills.map((s, i) => {
    if (!s.proof) {
      return `        <li><span class="skill static"><span class="dot" aria-hidden="true"></span>${e(s.name)}</span></li>`;
    }
    proofs[String(i)] = s.proof;
    return `        <li><button class="skill" type="button" data-skill="${i}" aria-expanded="false" aria-controls="evidence"><span class="dot" aria-hidden="true"></span>${e(s.name)}</button></li>`;
  }).join('\n');
  const proofCount = Object.keys(proofs).length;

  let actionsHtml = '';
  if (p.link) {
    const icon = new URL(p.link.url).hostname === 'github.com' ? GITHUB_ICON : LINK_ICON;
    actionsHtml = `
      <div class="actions">
        <a class="btn btn-primary" href="${e(p.link.url)}" target="_blank" rel="noopener noreferrer">
          ${icon}
          ${e(p.link.label)}
        </a>
        <button class="btn btn-ghost" id="copyBtn" type="button">
          ${COPY_ICON}
          Copy profile link
        </button>
      </div>
`;
  }

  let hint = 'Press <kbd>T</kbd> to switch theme';
  if (proofCount === 1) hint += ' · <kbd>1</kbd> for the skill';
  if (proofCount > 1) hint += ` · <kbd>1</kbd>–<kbd>${proofCount}</kbd> for skills`;

  const values = {
    TITLE: e(`${p.name} · ${p.role}`),
    DESCRIPTION: e(`Profile card for ${p.name}, ${p.role}.`),
    INITIALS: e(p.initials),
    NAME: e(p.name),
    ROLE: e(p.role),
    META_HTML: p.meta ? `      <p class="meta">${e(p.meta)}</p>\n` : '',
    BIO_HTML: p.bio ? `      <p class="bio">${e(p.bio)}</p>\n` : '',
    SKILLS_HINT_HTML: proofCount ? ' <span>Tap a skill to see the proof</span>' : '',
    SKILLS_HTML: skillsHtml,
    ACTIONS_HTML: actionsHtml,
    HINT_HTML: hint,
    DATA_JSON: jsonForScript({ link: p.link, proofs }),
  };

  // A function replacement, so "$&" and similar in user text are not treated as patterns.
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (match, key) => {
    if (!(key in values)) throw new Error(`template has an unknown placeholder ${match}`);
    return values[key];
  });
}

module.exports = { render, normalizeProfile, parseStat, escapeHtml, ProfileError, MAX_SKILLS };
