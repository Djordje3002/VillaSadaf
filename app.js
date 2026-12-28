(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const all = s => Array.from(document.querySelectorAll(s));
  const clamp = x => Math.min(1, Math.max(0, x));
  const smooth = x => (x = clamp(x), x*x*(3-2*x));
  const pad = n => String(n).padStart(2,'0');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const menu = $('#menu'), cinema = $('#cinema'), feature = $('#cinema video');
  const journey = $('.journey'), cover = $('.cover'), stage = $('.stage');
  const flight = $('.flight'), frame = $('.screen'), ui = $('.film-ui');
  const arch = $('#arch-path'), track = $('.track i'), caption = $('#chapter-name');
  const interiors = $('.interiors'), rooms = $('.rooms'), left = $('.inward img'), right = $('.outward img');
  const outward = $('.outward'), choices = all('.view-picker button'), roomPhoto = $('.rooms .expand');
  const footer = $('footer'), coast = $('footer img'), shortcut = $('.shortcut');
  const film = window.SadafFilm?.(frame);

  // Spread the quick move through the portal over more of the scroll range.
  // Each pair is [relative scroll distance, seconds into the supplied shot].
  const knots = [[0,0],[.15,2.55],[.29,3.98],[.41,4.57],[.52,5.06],[.65,6.38],[.73,6.99],[.86,8.53],[1,10]];
  function filmTime(p) {
    const i = knots.findIndex(([x]) => x >= p);
    if (i <= 0) return p;
    const [a,t] = knots[i-1], [b,u] = knots[i];
    return (t + (u-t)*(p-a)/(b-a))/10;
  }
  const stops = [0,.29,.59,.78,1];
  const chapters = all('.chapters button');
  const opening = .165;
  const toScroll = p => (opening + p*(1-opening)) * distance;
  let chapter = -1, camera = -1, roomPos = -1, angle = -1, inside = false;
  let distance, roomStart, roomLength, footStart, height, raf, previous;
  let position = scrollY, settle;
  function moveTo(y) {
    window.scrollTo({top:Math.max(0,y), behavior:reduced.matches?'instant':'smooth'});
  }
  chapters.forEach((button,i) => {
    button.style.setProperty('--point',stops[i]*100 + '%');
    button.onclick = () => moveTo(toScroll(stops[i]));
  });

  // One expanding arch, in viewport-relative coordinates. The curve passes
  // beyond both top corners before the clip is switched off.
  function aperture(p) {
    const half = .68 * p, peak = .58 - 1.24*p;
    const x = .5 - half, y = .58 - .15*p, edge = .58 + .85*p;
    arch.setAttribute('d', 'M'+x+' '+edge+' V'+y+' Q'+x+' '+(peak+.4*p)+' .5 '+peak+
      ' Q'+(1-x)+' '+(peak+.4*p)+' '+(1-x)+' '+y+' V'+edge+' Z');
  }
  function tour(s) {
    if (Math.abs(s-camera)<.000001) return;
    camera = s;
    const reveal = reduced.matches ? +(s>opening*.5) : smooth(s/opening);
    const progress = clamp((s-opening)/(1-opening));
    if (inside !== (reveal>.88)) {
      inside = !inside;
      flight.inert = !inside;
    }
    cover.inert = reveal > .35;
    flight.style.visibility = reveal ? 'visible' : 'hidden';
    flight.style.clipPath = reveal===1 || reduced.matches ? 'none' : 'url(#arch-mask)';
    if (reveal<1) {
      aperture(reveal);
      cover.style.setProperty('--scale',1+reveal*.19);
      cover.style.setProperty('--lift',reveal*100+'px');
      cover.style.setProperty('--opacity',1-smooth(reveal/.36));
      cover.style.setProperty('--chrome',1-smooth(reveal/.48));
    }
    cover.style.visibility = reveal===1 ? 'hidden' : 'visible';
    ui.style.opacity = smooth((reveal-.81)/.19);
    const current = [0,.22,.47,.705,.897].filter(k=>k<=progress).length-1;
    const target = filmTime(reduced.matches ? stops[current] : progress);
    // Keep the skyline in frame on a portrait screen, then center the front door.
    const pan = reduced.matches ? 0 : 15 * (smooth(progress/.25)-1) + 7 * smooth((progress-.84)/.16);
    frame.style.setProperty('--focal',50+pan+'%');
    film?.seek(target);
    // Blend adjacent frames only while the camera moves. Leave a single
    // source frame on screen whenever someone stops to inspect a detail.
    clearTimeout(settle);
    settle = setTimeout(()=>film?.seek(Math.round(target*240)/240),90);
    track.style.transform = 'scaleX('+progress+')';
    if (chapter!==current) {
      chapter = current;
      const button = chapters[current];
      $('#chapter-count').textContent = pad(chapter+1);
      caption.textContent = button.getAttribute('aria-label');
      chapters.forEach(b=>b===button ? b.setAttribute('aria-current','step') : b.removeAttribute('aria-current'));
      if (!reduced.matches && s>0) caption.animate([{opacity:.15,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:410,easing:'ease-out'});
    }
  }
  function salon(p) {
    if (p===roomPos) return;
    roomPos = p;
    const mix = reduced.matches ? +(p>=.5) : smooth((p-.14)/.72);
    outward.style.clipPath = 'inset(0 '+(100-100*mix)+'% 0 0)';
    if (!reduced.matches) {
      left.style.transform = 'scale('+(1+p*.095)+') translateX('+(p*3)+'%)';
      right.style.transform = 'scale('+(1+(1-p)*.095)+') translateX('+((p-1)*3)+'%)';
    }
    if (angle!==+(mix>=.5)) {
      angle = +(mix>=.5);
      choices.forEach((btn,i) => {
        btn.classList.toggle('picked',i===angle);
        btn.setAttribute('aria-pressed',String(i===angle));
      });
      roomPhoto.dataset.photo = angle+1;
    }
  }
  choices.forEach((btn,i)=>btn.onclick = () => moveTo(roomStart+i*roomLength));
  function tick(time) {
    raf=0;
    const delta = scrollY-position;
    const elapsed = Math.min(50,Math.max(1,time-previous||16));
    // Damping the camera alone preserves native scroll, keyboard and touch.
    if (reduced.matches || Math.abs(delta)<.25 || Math.abs(delta)>height*.9) position=scrollY;
    else position += delta * (1-Math.exp(-elapsed/83));
    previous=time;
    shortcut.classList.toggle('shown',scrollY > distance+height*.95 && scrollY < footStart-height*.15);
    tour(clamp(position/distance));
    salon(clamp((position-roomStart)/roomLength));
    if (!reduced.matches && position>footStart-height*1.2) {
      coast.style.transform='translateY('+clamp((position+height-footStart)/height)*15+'%)';
    }
    if (position!==scrollY) render();
  }
  function render(){ if(!raf) raf=requestAnimationFrame(tick); }
  function measure() {
    height=stage.offsetHeight;
    distance=journey.offsetHeight-height;
    roomStart=interiors.offsetTop;
    roomLength=interiors.offsetHeight-rooms.offsetHeight;
    footStart=footer.offsetTop;
    camera=roomPos=-1;
    position=scrollY;
    railMeter();
    render();
  }
  // Cover carousel, with deliberate horizontal swipes only.
  const slides=all('.scene'), names=['At sunset','Poolside','The salon','From above'];
  let slide=0, start;
  function changeSlide(delta) {
    slide=(slide+delta+slides.length)%slides.length;
    slides.forEach((el,i)=>el.classList.toggle('visible',i===slide));
    $('#slide-no').textContent=pad(slide+1);
    $('#slide-alt').textContent=names[slide];
    $('.counter').style.setProperty('--place',slide*100+'%');
  }
  $('.slide-tools .prev').onclick=()=>changeSlide(-1);
  $('.slide-tools .next').onclick=()=>changeSlide(1);
  cover.addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null},{passive:true});
  cover.addEventListener('touchend',e=>{
    if(!start)return;
    const end=e.changedTouches[0],dx=end.clientX-start.clientX;
    if(Math.abs(dx)>55 && Math.abs(dx)>2*Math.abs(end.clientY-start.clientY)) changeSlide(dx<0?1:-1);
    start=null;
  },{passive:true});
  document.addEventListener('keydown',e=>{
    if ($('dialog[open]') || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    const d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
    if(!d)return;
    if(scrollY<height*.22)changeSlide(d);
    else if(inside && scrollY<=distance+4)moveTo(toScroll(stops[Math.min(4,Math.max(0,chapter+d))]));
  });
  $('.burger').onclick=shortcut.onclick=()=>menu.showModal();
  all('[data-watch]').forEach(b=>b.onclick=()=>{
    if(!feature.src) feature.src='media/tour.mp4';
    cinema.showModal();
    feature.currentTime=0;
    feature.play().catch(()=>{});
  });
  all('.dismiss').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  cinema.addEventListener('close',()=>feature.pause());
  all('a[href^="#"]').forEach(a=>a.addEventListener('click',e=>{
    e.preventDefault();
    if(menu.open)menu.close();
    const target=a.getAttribute('href');
    const section=$(target);
    if(target==='#tour' && !film){ $('[data-watch]').click();return; }
    if (target!=='#tour') {
      section.tabIndex=-1;
      section.focus({preventScroll:true});
    }
    moveTo(target==='#tour'? toScroll(0) : section.offsetTop);
  }));
  const sections=all('.detail'), pins=all('.pin'), model=$('.model');
  function focusDetail(index) {
    const open=sections[index].classList.contains('open');
    sections.forEach((item,i)=>{
      const on=i===index&&!open;
      item.classList.toggle('open',on);
      item.querySelector('button').setAttribute('aria-expanded',String(on));
      item.querySelector('div').setAttribute('aria-hidden',String(!on));
      pins[i].classList.toggle('active',on);
      pins[i].setAttribute('aria-pressed',String(on));
    });
    model.style.transform=open||reduced.matches?'none':['scale(1.07) translateY(2%)','scale(1.11) translateX(-4%)','scale(1.08) translateY(-3%)'][index];
  }
  sections.forEach((item,i)=>{
    item.querySelector('button').onclick=pins[i].onclick=()=>focusDetail(i);
    item.querySelector('div').setAttribute('aria-hidden',String(i!==0));
    pins[i].setAttribute('aria-pressed',String(i===0));
  });
  const rail=$('.rail'), indicator=$('.rail-track i'), photos=all('.rail button');
  function railMeter(){
    indicator.style.width=(rail.clientWidth/rail.scrollWidth*100)+'%';
    indicator.style.transform='translateX('+(rail.scrollLeft/rail.clientWidth*100)+'%)';
  }
  function step(n) {
    const end=rail.scrollWidth-rail.clientWidth;
    const positions=photos.map(b=>Math.min(end,b.offsetLeft-photos[0].offsetLeft));
    const x=rail.scrollLeft;
    const next=n>0?positions.find(v=>v>x+3)??0:positions.reverse().find(v=>v<x-3)??end;
    rail.scrollTo({left:next,behavior:reduced.matches?'instant':'smooth'});
  }
  $('.gallery-tools .prev').onclick=()=>step(-1);
  $('.gallery-tools .next').onclick=()=>step(1);
  rail.addEventListener('scroll',railMeter,{passive:true});
  all('[data-photo]').forEach(b=>b.onclick=()=>window.SadafGallery.open(+b.dataset.photo));

  if ('IntersectionObserver' in window && !reduced.matches) {
    document.documentElement.classList.add('motion');
    const reveal = new IntersectionObserver(entries=>entries.forEach(entry=>{
      if (entry.isIntersecting) {
        entry.target.classList.add('seen');
        reveal.unobserve(entry.target);
      }
    }),{threshold:.09});
    all('.reveal').forEach(el=>reveal.observe(el));
  }
  window.addEventListener('scroll',render,{passive:true});
  window.addEventListener('resize',measure);
  window.addEventListener('pageshow',measure);
  reduced.addEventListener('change',measure);
  document.fonts?.ready.then(measure);
  if ('ResizeObserver' in window) {
    const resize = new ResizeObserver(measure);
    resize.observe($('.architecture'));
    resize.observe(stage);
    resize.observe(rail);
  }
  measure();
})();
