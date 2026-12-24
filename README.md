# farid4amiri.github.io

[![projects](https://github.com/Farid4amiri/farid4amiri.github.io/actions/workflows/projects.yml/badge.svg)](https://github.com/Farid4amiri/farid4amiri.github.io/actions/workflows/projects.yml)

My personal website: my childhood room in 3D, with a gaming PC you can sit down at.

**Live:** https://farid4amiri.github.io

[![The room, with a desk, a bed, posters and a Persian carpet](preview.jpg)](https://farid4amiri.github.io)

Drag to look around, scroll or pinch to zoom. Click the computer, the posters, the notebook page, the lamp, the shelf, the flag, the ball or the gamepad.

## Projects

| Project | What it is |
|---|---|
| [minibox](projects/minibox) | A Linux sandbox in C, with Landlock and seccomp |
| [sealed-model](projects/sealed-model) | Remote attestation for AI models, simulated in Python |
| [harden-check](projects/harden-check) | Finds weak settings on a Linux machine or image |

Their tests run on GitHub Actions at every change.

## Changing things

| To change | Edit |
|---|---|
| The text in every window and poster | `index.html` |
| Colours and layout | `css/style.css` |
| Furniture, toys, posters on the wall | `js/room.js` |
| Carpet, floor, blanket, notebook page | `js/textures.js` |
| Camera, light switch, clicks | `js/main.js` |
| The stealth game (the map is drawn in text) | `js/mission.js` |

There is no build step. GitHub Pages serves these files as they are, so a push to `main` updates the site.

    python3 -m http.server    # then open http://localhost:8000
    npm test                  # checks that the stealth level can still be won

## Credits

- [three.js](https://threejs.org), MIT licence, in `vendor/`
- Baloo 2 and Patrick Hand fonts, SIL Open Font License, in `fonts/`
- The posters are original fan tributes. Project I.G.I., IGI 2, Spider-Man and Toy Story belong to their owners, who have nothing to do with this site.
- The lion and sun flag was drawn for this site after the historical flag of Iran.
