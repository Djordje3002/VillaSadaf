(() => {
  'use strict';

  const sheet = document.querySelector('#architecture .sda-sheet');
  if (!sheet) return;
  const range = sheet.querySelector('.sda-slider');
  const photo = sheet.querySelector('.sda-photo');
  const divider = sheet.querySelector('.sda-divider');
  const choices = sheet.parentNode.querySelectorAll('[data-cut]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let current = range.valueAsNumber;
  let animation = 0, timer = 0;
  let observer;

  // Fine horizontal pen strokes break up the mirror image of the façade.
  let seed = 867;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  let lines = '';
  for (let i = 0; i < 425; i++) {
    const x = Math.floor(random() * 1672);
    const y = Math.floor(707 + random() * 122);
    const w = Math.floor(3 + random() ** 2 * 48);
    lines += `M${x} ${y}q${w >> 1} ${i % 2 ? 1 : -1} ${w} 0`;
  }
  sheet.querySelector('.sda-glints').setAttribute('d', lines);

  function paint(value) {
    // Updating only these two layers keeps the SVG out of the drag's style recalculation.
    current = value;
    photo.style.clipPath = `inset(0 0 0 ${value}%)`;
    divider.style.left = value + '%';
    if (value === 0 || value === 100) divider.dataset.edge = value;
    else if (divider.hasAttribute('data-edge')) divider.removeAttribute('data-edge');
  }

  function select(value, duration = 0, delay = 0) {
    clearTimeout(timer);
    cancelAnimationFrame(animation);
    range.value = value;
    const percent = Math.round(value);
    range.setAttribute('aria-valuetext', `${percent}% drawing, ${100 - percent}% photograph`);
    const active = value === 0 || value === 100 ? value : 54;
    choices.forEach(button => button.setAttribute('aria-pressed', +button.dataset.cut === active));

    if (!duration || reduced.matches) return paint(value);
    const from = current;
    const start = performance.now() + delay;
    function render(now) {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      if (t) paint(from + (value - from) * (1 - Math.pow(1 - t, 4)));
      if (t < 1) animation = requestAnimationFrame(render);
    }
    timer = setTimeout(() => { animation = requestAnimationFrame(render); }, delay);
  }

  function interact() {
    observer?.disconnect();
    sheet.classList.remove('sda-preparing', 'sda-draw');
  }
  choices.forEach(button => button.addEventListener('click', () => {
    interact();
    select(+button.dataset.cut, 850);
  }));
  // Fine movement under the pointer, larger deliberate steps under the keyboard.
  range.step = '0.1';
  range.addEventListener('keydown', event => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!step || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    event.stopPropagation();
    interact();
    select(Math.max(0, Math.min(100, Math.round(range.valueAsNumber) + step * (event.shiftKey ? 10 : 1))));
  });
  range.addEventListener('input', () => {
    interact();
    select(range.valueAsNumber);
  });

  if (reduced.matches || !('IntersectionObserver' in window)) {
    select(range.valueAsNumber);
    return;
  }

  paint(100);
  sheet.classList.add('sda-preparing');
  sheet.querySelectorAll('[pathLength]').forEach((path, i) => {
    path.style.setProperty('--delay', Math.min(.58, i * .04) + 's');
  });
  observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    sheet.classList.add('sda-draw');
    select(range.valueAsNumber, 1450, 910);
  }, { threshold: .08 });
  observer.observe(sheet);
})();
