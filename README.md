# create-dev-profile-card

[![npm](https://img.shields.io/npm/v/create-dev-profile-card)](https://www.npmjs.com/package/create-dev-profile-card)

**Live demo: https://jus-a-dev.github.io/profile-card/** · **npm: https://www.npmjs.com/package/create-dev-profile-card**

Generate a responsive developer profile card: one `index.html` with light/dark mode and a "skill proof" panel. It has no dependencies, needs no build step and makes no external requests, so you can host it on GitHub Pages as is.

```sh
npx create-dev-profile-card my-card
```

![Desktop, light mode](https://raw.githubusercontent.com/jus-a-dev/profile-card/main/screenshots/desktop-light-panel.png)

## Usage

```sh
npx create-dev-profile-card my-card                # asks for your name, role, skills and projects
npx create-dev-profile-card my-card --yes          # placeholder content you can edit later
npx create-dev-profile-card my-card --config me.json
npm init dev-profile-card my-card                  # same thing, via npm init
```

This writes two files to `my-card/`:

- `index.html`: the page. Open it in a browser, or push it to GitHub and turn on Pages.
- `profile.json`: your details. Edit it, then regenerate:

```sh
npx create-dev-profile-card my-card --config my-card/profile.json --force
```

| Option | |
|---|---|
| `-c, --config FILE` | read the profile from a JSON file |
| `-y, --yes` | skip the questions and use placeholder content |
| `-f, --force` | overwrite an existing `index.html` |
| `-h, --help` | show help |

Requires Node.js 18.3 or later.

## profile.json

```json
{
  "name": "Sam Lee",
  "role": "Data Engineer",
  "meta": "Open to work · Remote",
  "bio": "I build reliable data pipelines.",
  "link": { "url": "https://github.com/samlee", "label": "GitHub" },
  "skills": [
    {
      "name": "SQL",
      "proof": {
        "project": "warehouse",
        "stack": "dbt · Postgres",
        "text": "What the project is and what you did.",
        "stat": { "value": "120 ms", "from": 900, "label": "p95 query time (was 900 ms)" },
        "url": "https://github.com/samlee/warehouse"
      }
    },
    "Python",
    "Spark"
  ]
}
```

- **Required:** `name`, `role`, and 1–6 `skills`. All other fields are optional.
- **Skills:** a skill can be a plain string, or an object with a `proof`. Skills with a proof are clickable and open the project panel.
- **Proof fields:** each `proof` needs `project` and `text`.
  - `url` must be `http(s)`.
  - `note` adds a line of small text, e.g. "Private repo: walkthrough on request."
- **The `stat` number counts up** when the panel opens.
  - The number inside `value` animates from `from` (default 0), and any text around it stays fixed. For example, `"rank 1"` with `"from": 2` counts 2 → 1, and `"95%"` counts 0 → 95.
  - A value with no single number, such as `"11 → 731"`, is shown as plain text.
- **Initials:** `initials` overrides the avatar letters, which otherwise come from your name.
- **Escaping:** all text is HTML-escaped, so quotes, `<` and `&` are safe to use.

## What the page does

- **Light/dark mode toggle:**
  - starts from the operating system's colour scheme
  - remembers the visitor's choice in `localStorage`
  - is applied before first paint, so the page never flashes the wrong theme
  - follows live OS changes until the visitor picks a theme
- **Responsive layout:** fluid sizing with `clamp()`, and wrapping chips and buttons. It works from 320px phones to desktop screens and never scrolls sideways.
- **Skill proof panel:** clicking a skill opens the project behind it, with its tech stack, a short summary, an animated key number and a link.
- **Copy profile link:** uses the Clipboard API, with a fallback for `file://` pages and older browsers, and confirms with a toast.
- **Keyboard shortcuts:** `T` switches the theme, `1`–`9` open skills, and `Esc` closes the panel. The hint is hidden on touch-only devices.
- **Accessibility:**
  - semantic buttons, with `aria-pressed` and `aria-expanded`
  - visible focus rings
  - a live region for the panel
  - support for `prefers-reduced-motion`

<p align="center"><img src="https://raw.githubusercontent.com/jus-a-dev/profile-card/main/screenshots/mobile-dark-panel.png" width="280" alt="Mobile, dark mode"></p>

## Development

The live demo (`index.html` in this repo) is generated from `profile.json` by the package itself.

```sh
npm test                # 11 unit tests: escaping, URL checks, validation, stat parsing, CLI
npm run build:demo      # regenerate index.html from profile.json
npm run test:browser    # build, then 26 Playwright checks in Chrome (needs: pip install playwright)
```

The browser test runs at a desktop size (1280×800, light) and a mobile size (360×740, dark). It checks 13 behaviours at each size, 26 checks in total:

- the initial theme follows the system setting
- the toggle and its `aria-pressed` state
- the theme is remembered after a reload
- keyboard shortcuts
- the skill panel opens, switches and closes
- the count-up animation reaches its final value
- the copy-link toast
- no sideways scrolling, and no console errors

Bugs that testing found and fixed:

1. On short desktop windows, the card's top was cut off when the panel was open. The page centred the card in a fixed-height body, so the overflow was lost. The fix was to use `min-height: 100dvh` instead.
2. On phones, the skills heading wrapped badly, and the keyboard hint appeared on touch screens.
3. Stats with units, such as "120 ms", wrapped onto two lines.
4. Skills without a project looked clickable.

## License

MIT
