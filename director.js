/* Scroll choreography for the 241-frame Villa Sadaf flight. */
(() => {
  'use strict';
  // Positions on the chapter rail and the slightly earlier entrances of captions.
  const stops = Object.freeze([0, .29, .59, .78, 1]);
  const starts = Object.freeze([0, .18, .485, .695, .89]);
  const cues = [
    [stops[0], 0],      // Skyline
    [.13, 58],
    [.215, 93],
    [stops[1], 106],    // Façade, arch and pool in frame
    [.385, 114],        // Slow the crossing of the threshold
    [.5, 124],
    [stops[2], 136],    // Symmetrical view through the salon
    [.645, 149],
    [.705, 162],        // Round the palm
    [stops[3], 185],    // Golden reflection on the pool
    [.89, 213],
    [stops[4], 240]     // Sunset
  ];
  const last = cues.length - 1;
  const clamp = p => Math.max(0, Math.min(1, Number(p) || 0));

  // A monotone cubic Hermite curve keeps the camera speed continuous across
  // cues. Shared tangents avoid a stop or a change of direction at a chapter.
  const widths = cues.slice(1).map(([p], i) => p - cues[i][0]);
  const speeds = widths.map((width, i) => (cues[i + 1][1] - cues[i][1]) / width);
  const slopes = cues.map((_, i) => {
    if (!i) return speeds[0] * .75;
    if (i === last) return speeds[last - 1] * .55;
    const a = 2 * widths[i] + widths[i - 1];
    const b = widths[i] + 2 * widths[i - 1];
    return (a + b) / (a / speeds[i - 1] + b / speeds[i]);
  });

  function time(progress) {
    const p = clamp(progress);
    let i = 0;
    while (p > cues[i + 1][0]) i++;
    const [start, frame] = cues[i];
    const width = widths[i], t = (p - start) / width, v = 1 - t;
    const curve = (cues[i + 1][1] - frame) * t * t * (3 - 2 * t);
    const tangent = width * t * v * (v * slopes[i] - t * slopes[i + 1]);
    return (frame + curve + tangent) / cues[last][1];
  }

  function chapter(progress) {
    let i = starts.length - 1;
    const p = clamp(progress);
    while (p < starts[i]) i--;
    return i;
  }
  window.SadafDirector = Object.freeze({time, stops, starts, chapter});
})();
