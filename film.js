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
    const ranges = new Set();
    const overlap = 4;
    let canvas, ctx, decoder, bytes, offsets, video;
    let busy = false, dead = false, direction = 1;
    let received = 0, target = 0, drawn = -1, nativeTarget = -1;
    let moving = false, blend = false, rangeBusy = false, canRange = true;
    let networkTimer, decodeTimer, rangeTimer, settleTimer, idleTimer;

    function trim(min, max) {
      for (const [i, frame] of cache) {
        if (i < min || i > max) {
          frame.close();
          cache.delete(i);
        }
      }
    }

    function closeDecoder() {
      request.abort();
      clearTimeout(networkTimer);
      clearTimeout(decodeTimer);
      clearTimeout(rangeTimer);
      clearTimeout(settleTimer);
      clearTimeout(idleTimer);
      if (decoder && decoder.state !== 'closed') decoder.close();
      trim(1, 0);
      bytes = offsets = decoder = null;
    }

    // Local files, low-memory devices and unsupported codecs use native video.
    // One seek in flight at a time, always followed by the newest request.
    function syncNative() {
      if (dead || !video || video.readyState < 1 || video.seeking) return;
      const frame = Math.round(target);
      if (nativeTarget === frame) return;
      if (!frame && nativeTarget < 0 && video.preload === 'metadata') return;
      nativeTarget = frame;
      video.currentTime = Math.min((frame + .25) / FPS, Math.max(0, video.duration - .01));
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
        if (drawn < 0 || nativeTarget === Math.round(target)) {
          video.style.opacity = '1';
          canvas?.remove();
          canvas = ctx = null;
        }
        syncNative();
      };
      video.src = movie;
    }

    function paint(position = target) {
      const index = Math.round(position), frame = cache.get(index);
      if (!frame) return;
      // Sub-frame motion is useful in the wide shots. At the arch and palm,
      // adjacent frames move too far apart to mix without a double image.
      const fraction = position % 1;
      const mix = blend && position === target && fraction > .125 && fraction < .875;
      const low = mix && cache.get(Math.floor(position));
      const high = mix && cache.get(Math.ceil(position));
      const sample = low && high ? position : index;
      if (drawn === sample) return;
      ctx.drawImage(low && high ? low : frame, 0, 0, canvas.width, canvas.height);
      if (low && high) {
        const t = (fraction - .125) / .75;
        ctx.globalAlpha = t * t * (3 - 2 * t);
        ctx.drawImage(high, 0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
      }
      if (drawn < 0) canvas.style.opacity = '1';
      drawn = sample;
    }

    const block = index => Math.floor(index / GOP) * GOP;
    const endOf = first => Math.min(first + GOP, LAST + 1);
    const available = first => offsets[endOf(first)] <= received || ranges.has(first);

    // A chapter jump can land several megabytes ahead of the progressive
    // download. Fetch just that group after a short pause in the scrolling.
    async function jump() {
      rangeTimer = null;
      if (dead || video || !offsets) return;
      const first = block(Math.round(target));
      if (available(first) || offsets[first] - received < 512 * 1024) return;
      const start = offsets[first], end = offsets[endOf(first)];
      rangeBusy = true;
      try {
        const response = await fetch(movie, {
          headers: {Range: 'bytes=' + start + '-' + (end - 1)}, signal: request.signal
        });
        if (response.status !== 206 ||
            response.headers.get('Content-Range') !== 'bytes ' + start + '-' + (end - 1) + '/' + bytes.length) {
          canRange = false;
          await response.body?.cancel();
          return;
        }
        const data = new Uint8Array(await response.arrayBuffer());
        if (dead || video) return;
        if (data.length !== end - start) {
          canRange = false;
          return;
        }
        bytes.set(data, start);
        ranges.add(first);
      } catch {
        canRange = false;
      } finally {
        rangeBusy = false;
        pump();
      }
    }

    function releaseOnIdle() {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        const i = Math.round(target);
        if (!busy) trim(i - 1, i + 1);
      }, 1800);
    }

    function rest() {
      moving = blend = false;
      if (dead || video) return;
      pump();
      releaseOnIdle();
    }

    // Decode one ten-frame group. At a boundary, hold onto just the nearest
    // four frames of the previous group while decoding the next one.
    async function pump() {
      if (dead || video) return;
      try {
        paint();
        if (busy || !decoder) return;
        const index = Math.round(target), here = block(index);
        const ahead = here + direction * GOP;
        const edge = direction > 0 ? ahead : here - 1;
        let first = here;
        if (cache.has(index)) {
          if (!moving) return;
          const next = index + direction;
          if (next < 0 || next > LAST) return;
          if (cache.has(next) || block(next) !== here) {
            if (Math.abs(edge - index) > overlap || cache.has(edge)) return;
            first = ahead;
          }
        }
        if (first < 0 || first > LAST) return;
        if (!available(first)) {
          if (first === here && canRange && !rangeTimer && !rangeBusy)
            rangeTimer = setTimeout(jump, 160);
          return;
        }
        const end = endOf(first);
        const keepPrevious = first > here || (first === here && direction > 0);
        if (keepPrevious) trim(first - overlap, first - 1);
        else trim(end, end + overlap - 1);
        busy = true;
        decodeTimer = setTimeout(useNative, 1800);
        for (let i = first; i < end; i++) {
          decoder.decode(new EncodedVideoChunk({
            type: i === first ? 'key' : 'delta',
            timestamp: Math.round(i * 1e6 / FPS),
            data: bytes.subarray(offsets[i], offsets[i + 1])
          }));
        }
        await decoder.flush();
        if (dead || video) return;
        clearTimeout(decodeTimer);
        busy = false;
        for (let i = first; i < end; i++) {
          if (!cache.has(i)) throw new Error('Frame unavailable');
        }
        if (!moving) releaseOnIdle();
        // During a fast fling show progress from a completed group only if
        // it is still on the path to the latest target. Never rewind to it.
        const candidate = Math.max(first, Math.min(end - 1, Math.round(target)));
        if (moving && !cache.has(Math.round(target)) && drawn >= 0 &&
            (candidate - drawn) * (target - candidate) > 0) paint(candidate);
        pump();
      } catch { useNative(); }
    }

    async function stream() {
      const response = await fetch(movie, {signal: request.signal});
      const length = Number(response.headers.get('Content-Length'));
      if (dead || video) return;
      if (!response.ok || !length || !response.body) return useNative();
      bytes = new Uint8Array(length);
      const reader = response.body.getReader();
      for (;;) {
        const {done, value} = await reader.read();
        if (dead || video) return;
        clearTimeout(networkTimer);
        if (done) break;
        networkTimer = setTimeout(useNative, 8000);
        bytes.set(value, received);
        received += value.length;
        if (!decoder && received >= 4096) {
          const index = indexMovie(bytes);
          offsets = index.offsets;
          canvas = layer('canvas');
          canvas.width = 1920;
          canvas.height = 1080;
          ctx = canvas.getContext('2d', {alpha: false});
          if (!ctx) return useNative();
          decoder = new VideoDecoder({
            output(frame) {
              if (dead || video) return frame.close();
              const i = Math.round(frame.timestamp * FPS / 1e6);
              cache.get(i)?.close();
              cache.set(i, frame);
              if (i === Math.round(target)) {
                try { paint(); } catch { useNative(); }
              }
            },
            error: useNative
          });
          decoder.configure(index.config);
        }
        if (!busy && !cache.has(Math.round(target))) pump();
      }
      if (!decoder || received !== length) useNative();
      else pump();
    }

    if (!window.VideoDecoder || !window.EncodedVideoChunk || location.protocol === 'file:' ||
        navigator.deviceMemory <= 4 || navigator.connection?.saveData) {
      useNative();
    } else {
      networkTimer = setTimeout(useNative, 6500);
      stream().catch(useNative);
    }

    return {
      seek(fraction) {
        if (dead || !Number.isFinite(fraction)) return;
        const next = Math.round(Math.max(0, Math.min(1, fraction)) * LAST * 8) / 8;
        if (next === target) return;
        if (block(Math.round(next)) !== block(Math.round(target))) {
          clearTimeout(rangeTimer);
          rangeTimer = null;
        }
        const step = next - target;
        direction = step > 0 ? 1 : -1;
        target = next;
        if (video) return syncNative();
        moving = true;
        blend = Math.abs(step) < .75 &&
          (target < 100 || (target > 130 && target < 144) || target > 184);
        clearTimeout(idleTimer);
        clearTimeout(settleTimer);
        settleTimer = setTimeout(rest, 90);
        pump();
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
