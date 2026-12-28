# Villa Sadaf

[Explore the villa](https://djordje3002.github.io/VillaSadaf/)

![The Dubai skyline reflected in the pool at sunset](assets/sunset.webp)

Villa Sadaf is an interactive architectural study of a fictional waterfront house in Dubai. Its defining feature is a tall bronze arch that frames the view from the salon to the pool.

## Explore

- **Light** · Drag the scale between the sun and moon to watch the house change from golden hour to blue hour.
- **The tour** · Scroll in either direction through five chapters. Jump to a chapter, scrub the timeline or select **Auto tour** for a hands-free flight. **Play film** opens the original silent ten-second sequence.
- **Architecture** · Slide the engraved elevation across the finished façade to compare the linework with the render.
- **Interiors** · Scroll through the salon, suite, bath and terrace, or select a thumbnail to go straight to a room.
- **Grounds** · Follow the numbered stops from the courtyard to the beach.
- **Gallery** · Drag through ten views or switch to a grid. Select a photograph to enlarge it. Swipe or use the arrow keys to change pictures and Escape to close.

![The villa lit up at blue hour](assets/blue.webp)

## Run locally

Run `python3 -m http.server 8000` in the repository root and open [localhost](http://localhost:8000). No build step or external asset service is required. GitHub Pages publishes the root of the main branch.

## How the tour works

- `app.js` coordinates the native scroll position, arch transition, light control, chapter rail, interiors and gallery. Reduced motion switches the tour to discrete views and removes parallax.
- `director.js` maps scroll distance to film frames with a monotone cubic curve, slowing the camera as it passes through the arch.
- `film.js` uses WebCodecs when available, with native video seeking as a fallback. The sample reader expects this 241-frame H.264 encode with a ten-frame keyframe interval. Update the decoder constants and timing cues when replacing the clip.
- `architecture.js` handles the SVG overlay, drawing sequence and comparison controls. `gallery.js` supplies the image list and keyboard-accessible viewer.

The stills and the Vidu flight are AI-generated visualizations. Cormorant Garamond and Plus Jakarta Sans are bundled with their SIL Open Font Licenses.
