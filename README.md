# Villa Sadaf

[Open the interactive tour](https://djordje3002.github.io/VillaSadaf/)

![The pool and the arch at sunset](assets/sunset.webp)

An architectural concept for a waterfront residence in Dubai. Scroll through the skyline, approach the central arch and step inside the salon. The film follows the scroll position in both directions. The salon section then lets you turn back toward the water.

## Exploring the villa

- Use **Play film** for an uninterrupted, silent ten-second flight or **The Tour** to move through five chapters.
- Select points on the façade to inspect the bronze lattice, timber fins and pool.
- Switch between **Inside** and **Looking out** with the buttons or by scrolling.
- Open any of seven images, then swipe or use the arrow keys. Escape closes the viewer.

## Running locally

Open index.html directly, or run `python3 -m http.server 8000` from this directory and open [localhost](http://localhost:8000). All assets are local. There is no build step.

## Motion and media

- app.js maps scroll distance to the footage. The approach slows near the arch. Reduced-motion preferences switch the flight to discrete chapter views.
- film.js uses WebCodecs when supported and native video seeking elsewhere. The decoder reads the sample table of this specific 241-frame H.264 encode, with one keyframe every ten frames. Update the timing and decoder constants when replacing the film.
- gallery.js manages a keyboard-accessible photo dialog.
- The concept images and Vidu flight are AI-generated visualizations. The property and its setting are fictional.
- Cormorant Garamond and Plus Jakarta Sans are bundled with their SIL Open Font Licenses.

Published on GitHub Pages from the root of the main branch.
