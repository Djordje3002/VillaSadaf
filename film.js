/* One silent, seekable H.264 file serves both the tour and the player. */
(() => {
  'use strict';
  const folder = new URL('media/', document.currentScript?.src || document.baseURI);
  const movie = new URL('tour.mp4', folder).href;
  const poster = new URL('poster.webp', folder).href;
  const FPS = 24, LAST = 240, GOP = 10;

  // Our fast-start MP4 has one contiguous video track, fixed GOPs, no B frames.
  // Read the sample sizes and AVC configuration directly from the moov header.
  function indexMovie(bytes) {
    const view = new DataView(bytes.buffer);
    const header = new TextDecoder('latin1').decode(bytes.subarray(0, 4096));
    const sizes = header.indexOf('stsz');
    const avc = header.indexOf('avcC');
    const start = header.indexOf('mdat') + 4;
    if (sizes < 0 || avc < 0 || start < 4 || view.getUint32(sizes + 12) !== LAST + 1)
      throw new Error('Different tour format');
    const offsets = [start];
    for (let i = 0; i <= LAST; i++)
      offsets.push(offsets[i] + view.getUint32(sizes + 16 + i * 4));
    if (offsets[LAST + 1] !== bytes.length) throw new Error('Unexpected sample table');
    const description = bytes.slice(avc + 4, avc - 4 + view.getUint32(avc - 4));
    const profile = Array.from(description.slice(1, 4), n => n.toString(16).padStart(2, '0')).join('');
    return {offsets, config: {codec: 'avc1.' + profile, description, optimizeForLatency: true}};
  }

  window.SadafFilm = function SadafFilm(container) {
    function layer(tag) {
      const el = document.createElement(tag);
      el.setAttribute('aria-hidden', 'true');
      el.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none;opacity:0';
      container.appendChild(el);
      return el;
    }

    const still = layer('img');
    still.alt = '';
    still.style.opacity = '1';
    still.src = poster;
    const cache = new Map();
    const request = new AbortController();
    let canvas, ctx, decoder, bytes, offsets, video;
    let busy = false, dead = false, direction = 1;
    let received = 0, target = 0, drawn = -1, nativeTarget = -1, timeout;

    function closeDecoder() {
      request.abort();
      clearTimeout(timeout);
      if (decoder && decoder.state !== 'closed') decoder.close();
      cache.forEach(frame => frame.close());
      cache.clear();
      bytes = offsets = decoder = null;
    }

    // Local files, low-memory devices and unsupported codecs use native video.
    // Coalesce requests so repeated scroll updates cannot cancel an in-flight seek.
    function syncNative() {
      if (dead || !video || video.readyState < 1 || video.seeking) return;
      const frame = Math.round(target);
      if (nativeTarget === frame) return;
      nativeTarget = frame;
      video.currentTime = Math.min((frame + 0.25) / FPS, Math.max(0, video.duration - 0.01));
    }

    function useNative() {
      if (dead || video) return;
      closeDecoder();
      video = layer('video');
      video.muted = video.defaultMuted = video.playsInline = true;
      video.preload = navigator.connection?.saveData && !target ? 'metadata' : 'auto';
      video.disablePictureInPicture = true;
      video.onloadedmetadata = syncNative;
      video.onseeked = () => {
        video.style.opacity = '1';
        syncNative();
      };
      video.src = movie;
    }

    function paint() {
      const frame = cache.get(Math.round(target));
      if (!frame || drawn === target) return;
      const low = cache.get(Math.floor(target)), high = cache.get(Math.ceil(target));
      // Fractional motion between adjacent source frames at slow scrolling speeds.
      const blend = low && high && low !== high;
      ctx.drawImage(blend ? low : frame, 0, 0, canvas.width, canvas.height);
      if (blend) {
        ctx.globalAlpha = target % 1;
        ctx.drawImage(high, 0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
      }
      drawn = blend ? target : Math.round(target);
      canvas.style.opacity = '1';
    }

    // Decode only the current ten-frame block and its neighbor in the scroll
    // direction. Close the other frames explicitly to recycle GPU surfaces.
    async function pump() {
      if (dead || video) return;
      try {
        paint();
        if (busy || !decoder) return;
        const here = Math.floor(Math.round(target) / GOP) * GOP;
        const ahead = here + direction * GOP;
        const first = cache.has(here) ? ahead : here;
        if (first < 0 || first > LAST || cache.has(first)) return;
        const end = Math.min(first + GOP, LAST + 1);
        if (offsets[end] > received) return;
        for (const [i, frame] of cache) {
          const block = Math.floor(i / GOP) * GOP;
          if (block !== here && block !== ahead) {
            frame.close();
            cache.delete(i);
          }
        }
        busy = true;
        clearTimeout(timeout);
        timeout = setTimeout(useNative, 1800);
        for (let i = first; i < end; i++) {
          decoder.decode(new EncodedVideoChunk({
            type: i === first ? 'key' : 'delta',
            timestamp: Math.round(i * 1e6 / FPS),
            data: bytes.subarray(offsets[i], offsets[i + 1])
          }));
        }
        await decoder.flush();
        if (dead || video) return;
        if (!cache.has(end - 1)) throw new Error('Frame unavailable');
        busy = false;
        clearTimeout(timeout);
        pump();
      } catch { useNative(); }
    }

    async function stream() {
      const response = await fetch(movie, {signal: request.signal});
      const length = Number(response.headers.get('Content-Length'));
      if (!response.ok || !length || !response.body) return useNative();
      bytes = new Uint8Array(length);
      const reader = response.body.getReader();
      for (;;) {
        const {done, value} = await reader.read();
        if (dead || video) return;
        if (done) break;
        bytes.set(value, received);
        received += value.length;
        if (!decoder && received >= 4096) {
          const index = indexMovie(bytes);
          offsets = index.offsets;
          canvas = layer('canvas');
          canvas.width = 1920;
          canvas.height = 1080;
          ctx = canvas.getContext('2d', {alpha: false});
          decoder = new VideoDecoder({
            output(frame) {
              if (dead || video) return frame.close();
              const i = Math.round(frame.timestamp * FPS / 1e6);
              cache.set(i, frame);
              if (i === Math.round(target)) paint();
            },
            error: useNative
          });
          decoder.configure(index.config);
        }
        pump();
      }
      if (!decoder || received !== length) useNative();
    }

    if (!window.VideoDecoder || !window.EncodedVideoChunk || location.protocol === 'file:' ||
        navigator.deviceMemory <= 4 || navigator.connection?.saveData) {
      useNative();
    } else {
      timeout = setTimeout(useNative, 6500);
      stream().catch(useNative);
    }

    return {
      seek(fraction) {
        if (dead || !Number.isFinite(fraction)) return;
        const next = Math.round(Math.max(0, Math.min(1, fraction)) * LAST * 4) / 4;
        if (next === target) return;
        direction = next > target ? 1 : -1;
        target = next;
        if (video) syncNative();
        else pump();
      },
      destroy() {
        dead = true;
        closeDecoder();
        if (video) {
          video.onseeked = video.onloadedmetadata = null;
          video.removeAttribute('src');
          video.load();
          video.remove();
        }
        canvas?.remove();
        still.remove();
      }
    };
  };
})();
