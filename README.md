**Live: https://hubarahman2001-lab.github.io/instruments/**

# Air Instruments

Play music with nothing in your hands. Open the page, pick an instrument, allow the camera, and hold your hands up like you are holding it. No accounts, nothing to install, and your camera picture never leaves your device.

| Instrument | How it works |
| --- | --- |
| **Air Guitar** | One hand picks the chord by where it sits across the screen (Em, Am, C, G, D). The other hand swipes up and down to strum, harder swipes play louder. The strings are modelled like real plucked strings, and they shake on screen. |
| **Invisible Violin** | One hand slides up and down to choose the note (a two-octave D major scale). The other hand sweeps side to side like a bow: faster bowing is louder and brighter. |

With one hand in view, that hand does both jobs. With no camera, the mouse works: move left and right for the chord, swipe up and down to strum; for the violin, up and down is pitch and side to side is the bow.

Hand tracking uses MediaPipe Hands, loaded from a public CDN.

## Copyright

© 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. See LICENSE.

## Fonts
Fonts are bundled in `fonts/` (free, SIL Open Font Licence), so the app makes no outside font requests.

## Design resources used
Built and restyled from the shared tool book (claude-shared TOOLS.md and inspiration/): the motion rulebook (ease-out `cubic-bezier(.32,.72,0,1)` where animated, press scale 0.97, never animate from scale 0, reduced motion respected), self-hosted fonts instead of Google Fonts, hand-drawn SVG icons instead of emoji, and the house rules in RULEBOOK.md (own look per app, 44px tap targets, visible focus rings).
