(() => {
  'use strict';

  const photos = [
    ['facade', 'Poolside', 'The bronze arch of Villa Sadaf reflected in the pool'],
    ['salon', 'The salon', 'Sunlit lounge beneath suspended amber glass pendants'],
    ['terrace', 'The terrace', 'View from the salon through the open doors to the lagoon'],
    ['sunset', 'At sunset', 'The villa and distant Dubai skyline seen from water level'],
    ['aerial', 'From above', 'Overhead view of the villa, central courtyard and pool'],
    ['shore', 'The shoreline', 'Private garden and palms along the edge of the beach'],
    ['dubai', 'Dubai skyline', 'The waterfront below the Burj Khalifa at golden hour'],
    ['suite', 'The suite', 'A sea-facing bedroom behind the walnut screen'],
    ['bath', 'The bath', 'Stone bath beside a private courtyard'],
    ['blue', 'Blue hour', 'The glow of the villa after sunset']
  ];
  window.SadafPhotos = photos;
  const count = photos.length;
  const num = value => String(value).padStart(2, '0');
  const source = index => `assets/${photos[index][0]}.webp`;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const arrow = '<svg viewBox="0 0 32 20" aria-hidden="true"><path d="M1 10h29M21 1l9 9-9 9"/></svg>';
  let dialog, view, stage, strip, thumbs, opener, drag;
  let index = -1, revision = 0;

  function show(value, direction) {
    const next = ((value % count) + count) % count;
    if (next === index) return;
    const motion = index < 0 ? 0 : direction || Math.sign(next - index);
    const token = ++revision;
    index = next;

    const [, title, alt] = photos[index];
    const followFocus = strip.contains(document.activeElement);
    thumbs.forEach((thumb, i) => {
      thumb.tabIndex = i === index ? 0 : -1;
      if (i === index) thumb.setAttribute('aria-current', 'true');
      else thumb.removeAttribute('aria-current');
    });
    if (followFocus) thumbs[index].focus({ preventScroll: true });
    view.querySelector('.sdg-title').textContent = title;
    view.querySelector('.sdg-number').textContent = num(index + 1);
    view.querySelector('.sdg-line').style.transform = `scaleX(${(index + 1) / count})`;
    view.querySelector('.sdg-announcement').textContent = `${index + 1} of ${count}, ${title}`;

    // Keep the previous frame until the requested image is ready, even on rapid key repeats.
    stage.setAttribute('aria-busy', 'true');
    const image = new Image();
    image.alt = alt;
    image.draggable = false;
    image.decoding = 'async';
    image.fetchPriority = 'high';
    image.onload = async () => {
      if (image.decode) await image.decode().catch(() => {});
      if (token !== revision) return;
      stage.setAttribute('aria-busy', 'false');
      const previous = stage.lastElementChild;
      if (!previous || !previous.matches('img') || !motion || reduced.matches || !image.animate) {
        stage.replaceChildren(image);
        return;
      }

      // Bound the number of composited layers to two during fast navigation.
      stage.replaceChildren(previous, image);
      previous.getAnimations().forEach(animation => animation.cancel());
      previous.setAttribute('aria-hidden', 'true');
      const timing = { duration: 550, easing: 'cubic-bezier(.23,.68,.23,1)', fill: 'forwards' };
      const out = previous.animate([
        { opacity: 1, transform: 'none' },
        { opacity: 0, transform: `translateX(${-2.5 * motion}%)` }
      ], timing);
      out.onfinish = () => previous.remove();
      image.animate([
        { opacity: 0, transform: `translateX(${3 * motion}%)` },
        { opacity: 1, transform: 'none' }
      ], timing);
    };
    image.onerror = () => {
      if (token !== revision) return;
      stage.setAttribute('aria-busy', 'false');
      stage.textContent = 'This photograph could not be loaded.';
    };
    image.src = source(index);
  }

  function endDrag() {
    drag = null;
    stage.classList.remove('sdg-dragging');
    stage.style.removeProperty('transform');
  }

  function create() {
    dialog = document.createElement('dialog');
    dialog.className = 'sdg-dialog';
    dialog.setAttribute('aria-label', 'Villa Sadaf photography gallery');
    dialog.innerHTML = `
      <div class="sdg-header">
        <span class="sdg-label">Villa Sadaf <i></i> Gallery</span>
        <button class="sdg-close" aria-label="Close gallery" type="button" autofocus>
          Close <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M3 21L21 3"/></svg>
        </button>
      </div>
      <div class="sdg-view">
        <div class="sdg-stage"></div>
        <button class="sdg-prev" type="button" aria-label="Previous photograph">${arrow}</button>
        <button class="sdg-next" type="button" aria-label="Next photograph">${arrow}</button>
        <span class="sdg-title" aria-hidden="true"></span>
        <span class="sdg-announcement" role="status" aria-atomic="true"></span>
        <div class="sdg-strip" role="group" aria-label="Choose a photograph">
          ${photos.map(([, title], i) => `
            <button type="button" aria-label="${i + 1} of ${count}, ${title}">
              <img alt="" draggable="false" fetchpriority="low" src="${source(i)}">
            </button>`).join('')}
        </div>
        <div class="sdg-count" aria-hidden="true">
          <span class="sdg-number"></span><span class="sdg-track"><i class="sdg-line"></i></span>${num(count)}
        </div>
      </div>`;
    document.body.appendChild(dialog);
    view = dialog.querySelector('.sdg-view');
    stage = view.querySelector('.sdg-stage');
    strip = view.querySelector('.sdg-strip');
    thumbs = [...strip.children];
    thumbs.forEach((thumb, i) => thumb.addEventListener('click', () => show(i)));
    dialog.querySelector('.sdg-close').addEventListener('click', close);
    view.querySelector('.sdg-prev').addEventListener('click', () => show(index - 1, -1));
    view.querySelector('.sdg-next').addEventListener('click', () => show(index + 1, 1));

    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      close();
    });
    dialog.addEventListener('keydown', event => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      switch (event.key) {
        case 'ArrowLeft': show(index - 1, -1); break;
        case 'ArrowRight': show(index + 1, 1); break;
        case 'Home': show(0); break;
        case 'End': show(count - 1); break;
        default: return;
      }
      event.preventDefault();
      event.stopPropagation();
    });

    view.addEventListener('pointerdown', event => {
      if (!event.isPrimary) return endDrag();
      if (event.button !== 0 || event.target.closest('button')) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      view.setPointerCapture(drag.id);
    });
    view.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId || reduced.matches) return;
      const delta = event.clientX - drag.x;
      if (Math.abs(delta) < 6) return;
      stage.classList.add('sdg-dragging');
      stage.style.transform = `translateX(${Math.max(-40, Math.min(40, delta / 4))}px)`;
    });
    view.addEventListener('pointerup', event => {
      if (drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      endDrag();
      if (Math.abs(dx) > Math.max(38, 1.25 * Math.abs(dy))) show(index - Math.sign(dx), -Math.sign(dx));
    });
    view.addEventListener('lostpointercapture', endDrag);
    view.addEventListener('pointercancel', endDrag);
  }

  function open(start = 0) {
    if (!dialog) create();
    if (!dialog.open) {
      opener = document.activeElement;
      stage.replaceChildren();
      dialog.showModal();
      document.documentElement.classList.add('sdg-gallery-open');
    }
    show(Number.isInteger(start) ? start : 0);
  }

  function close() {
    if (!dialog?.open) return;
    ++revision;
    index = -1;
    endDrag();
    document.documentElement.classList.remove('sdg-gallery-open');
    dialog.close();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  }

  window.SadafGallery = { open, close };
})();
