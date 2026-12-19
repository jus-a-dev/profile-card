# Profile Card

**Live demo: https://jus-a-dev.github.io/profile-card/**

A responsive personal profile card in a single `index.html` file: HTML, CSS and JavaScript, with no frameworks, build step or external requests.

![Desktop, light mode](screenshots/desktop-light-panel.png)

## Features

- **Profile:** name, role and three technical skills.
- **Light/dark mode toggle:**
  - starts from the operating system's colour scheme
  - remembers the visitor's choice in `localStorage`
  - is applied before first paint, so the page never flashes the wrong theme
  - follows live OS changes until the visitor picks a theme
- **Responsive layout:** fluid sizing with `clamp()`, and wrapping chips and buttons. It works from 320px phones to desktop screens and never scrolls sideways.
- **Extra feature, "skill proof" panel:** clicking a skill opens the project behind it, with its tech stack, a short summary, an animated key number and a link to the code.
- **Copy profile link:** uses the Clipboard API, with a fallback for `file://` pages and older browsers, and confirms with a toast.
- **Keyboard shortcuts:** `T` switches the theme, `1`–`3` open a skill, and `Esc` closes the panel. The hint is hidden on touch-only devices.
- **Accessibility:**
  - semantic buttons, with `aria-pressed` and `aria-expanded`
  - visible focus rings
  - a live region for the panel
  - support for `prefers-reduced-motion`

<p align="center"><img src="screenshots/mobile-dark-panel.png" width="280" alt="Mobile, dark mode"></p>

## Run it locally

Open `index.html` in any modern browser. You can double-click it, or run:

```sh
xdg-open index.html     # Linux
open index.html         # macOS
start index.html        # Windows
```

## Tests

`tests/test_card.py` drives Chrome through Playwright, at a desktop size (1280×800, light) and a mobile size (360×740, dark). It checks 13 behaviours at each size, 26 checks in total:

- the initial theme follows the system setting
- the toggle and its `aria-pressed` state
- the theme is remembered after a reload
- keyboard shortcuts
- the skill panel opens, switches and closes
- the count-up animation reaches its final value
- the copy-link toast
- no sideways scrolling, and no console errors

```sh
pip install playwright
python3 tests/test_card.py      # uses the installed Google Chrome; saves screenshots to screenshots/
```

Two bugs found by testing and fixed:

1. On short desktop windows, the card's top was cut off when the panel was open. The page centred the card in a fixed-height body, so the overflow was lost. The fix was to use `min-height: 100dvh` instead.
2. On phones, the skills heading wrapped badly, and the keyboard hint appeared on touch screens.
