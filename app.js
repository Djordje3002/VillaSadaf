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
  const interiors = $('.interiors'), rooms = $('.rooms');
  const layers = all('.room-layer'), choices = all('.room-tabs button'), titles = all('.room-title');
  const roomPhoto = $('.rooms .expand'), meter = $('.room-meter'), indices = [1,7,8,2];
  const footer = $('footer'), coast = $('footer img'), shortcut = $('.shortcut');
  const film = window.SadafFilm(frame);
  const {time:filmTime, stops, chapter:chapterAt} = window.SadafDirector;
  const chapters = all('.chapters button'), range = $('#seek'), cruise = $('#cruise');
  const opening = .145;
  const toScroll = p => (opening + p*(1-opening)) * distance;
  let chapter = -1, camera = -1, roomPos = -1, angle = -1, inside = false;
  let distance, roomStart, roomLength, footStart, galleryStart, height, width, raf, previous;
  let position = scrollY, playing = false, elapsedTour = 0, scrubbing = false;
  function moveTo(y) {
    playback(false);
    window.scrollTo({top:Math.max(0,Math.round(y)), behavior:reduced.matches?'instant':'smooth'});
  }

  // The reflecting pool. Anchor each glint in the image so the pool can be cropped freely.
  const glints = $('.glints'), ctx = glints.getContext('2d'), slides = $('.slides');
  const sun = $('#light-level'), label = $('.sundial output');
  const ripples = Array.from({length:138},(_,i) => ({
    x: [.616,.658,.49,.155,.89][i%5] + (Math.random()-.5)*.066,
    y: .784 + .21*Math.random(), rate: .0015 + Math.random()*.002,
    length: .0007 + Math.random()*.0035, phase: Math.random()*6.28
  }));
  let shimmer=0, lastGlint=0, lightFrame=0, photoWidth, photoHeight, ox, oy;
  function water(t) {
    shimmer = 0;
    if (!ctx || reduced.matches || document.hidden || position>height*.8 || $('dialog[open]')) return;
    if(t-lastGlint>42){
      lastGlint=t;
      ctx.clearRect(0,0,width,height*.34);
      ctx.fillStyle='#ffe5ad';
      for(const spot of ripples){
        const phase=spot.phase+t*spot.rate;
        const brightness=Math.max(0,Math.sin(phase))**5;
        if(brightness<.03) continue;
        const x=ox+spot.x*photoWidth+Math.cos(phase)*4;
        const y=oy+spot.y*photoHeight-height*.67+Math.sin(phase*.5)*3;
        ctx.globalAlpha=brightness*.55;
        ctx.fillRect(x,y,spot.length*photoWidth*(.65+brightness),1.3);
      }
    }
    shimmer=requestAnimationFrame(water);
  }
  function shimmerIfVisible(){
    if(!shimmer && position<height*.8 && !reduced.matches) shimmer=requestAnimationFrame(water);
  }
  function light(n) {
    sun.value=Math.round(n);
    const text=n<26?'Golden hour':n<71?'Dusk':'Blue hour';
    if (label.textContent!==text) label.textContent=text;
    sun.setAttribute('aria-valuetext',text+', '+Math.round(n)+'%');
    slides.style.setProperty('--dusk',n/100);
    sun.parentElement.style.setProperty('--at',n+'%');
  }
  sun.oninput=()=>{cancelAnimationFrame(lightFrame);light(+sun.value)};
  all('.sundial button').forEach((button,i)=>button.onclick=()=>{
    cancelAnimationFrame(lightFrame);
    const origin=performance.now(), start=+sun.value;
    const change=t=>{
      const p=reduced.matches?1:clamp((t-origin)/1260);
      light(start+(i*100-start)*smooth(p));
      if(p<1)lightFrame=requestAnimationFrame(change);
    };
    lightFrame=requestAnimationFrame(change);
  });

  // The arch springs from the same door at desktop and portrait crops.
  function aperture(p) {
    const cx=.5+((ox+.59*photoWidth)/width-.5)*(1-p);
    const cy=.57+((oy+.46*photoHeight)/height-.57)*(1-p);
    const half=.72*p, peak=cy-1.32*p, edge=cy+.93*p, shoulder=cy-.16*p;
    arch.setAttribute('d',`M${cx-half} ${edge} V${shoulder} Q${cx-half} ${peak+.39*p} ${cx} ${peak} Q${cx+half} ${peak+.39*p} ${cx+half} ${shoulder} V${edge} Z`);
  }
  function playback(on) {
    if(on===playing) return;
    playing=on;
    cruise.querySelector('use').setAttribute('href',on?'#pause':'#play');
    cruise.querySelector('span').textContent=on?'Pause':scrollY>=distance-2?'Replay':'Auto tour';
    if(on){
      elapsedTour=scrollY>=distance-2?0:clamp((scrollY/distance-opening)/(1-opening));
      previous=performance.now();
      render();
    }
  }
  cruise.onclick=()=>playback(!playing);
  function interrupt() {playback(false)}
  window.addEventListener('wheel',interrupt,{passive:true});
  window.addEventListener('pointerdown',e=>{if(!cruise.contains(e.target))interrupt()},{passive:true});
  document.addEventListener('visibilitychange',()=>document.hidden?interrupt():shimmerIfVisible());
  range.oninput=()=>{
    interrupt();
    position=toScroll(+range.value/1000);
    scrollTo({top:position,behavior:'instant'});
    render();
  };
  range.onpointerdown=()=>{scrubbing=true};
  window.addEventListener('pointerup',()=>{scrubbing=false;render()});
  window.addEventListener('pointercancel',()=>{scrubbing=false;render()});
  chapters.forEach((button,i)=>{
    button.style.setProperty('--point',stops[i]*100 + '%');
    button.onclick=()=>moveTo(toScroll(stops[i]));
  });
  function tour(s) {
    if (Math.abs(s-camera)<.000001) return;
    camera=s;
    const reveal=reduced.matches?+(s>opening*.5):smooth(s/opening);
    const progress=clamp((s-opening)/(1-opening));
    inside=reveal>.65;
    if(flight.inert===inside) flight.inert=!inside;
    if(cover.inert!==inside) cover.inert=inside;
    flight.style.visibility=reveal?'visible':'hidden';
    flight.style.clipPath=reveal===1 || reduced.matches?'none':'url(#arch-mask)';
    if (reveal<1) {
      aperture(reveal);
      cover.style.setProperty('--scale',1+reveal*.27);
      cover.style.setProperty('--lift',reveal*110+'px');
      cover.style.setProperty('--opacity',1-smooth(reveal/.45));
      cover.style.setProperty('--chrome',1-smooth(reveal/.66));
      frame.style.transform='scale('+(1+(1-reveal)*.12)+')';
    } else frame.style.transform='none';
    cover.style.visibility=reveal===1?'hidden':'visible';
    ui.style.opacity=smooth((reveal-.66)/.34);
    ui.style.pointerEvents=inside?'auto':'none';
    const current=chapterAt(progress);
    const pan=15*(smooth(progress/.25)-1)+7*smooth((progress-.84)/.16);
    frame.style.setProperty('--focal',50+pan+'%');
    film.seek(filmTime(reduced.matches?stops[current]:progress));
    track.style.transform='scaleX('+progress+')';
    if(!scrubbing)range.value=Math.round(progress*1000);
    if(!playing){
      const label=cruise.querySelector('span'), action=progress>.999?'Replay':'Auto tour';
      if(label.textContent!==action)label.textContent=action;
    }
    if (chapter!==current) {
      chapter=current;
      const button=chapters[current];
      $('#chapter-count').textContent=pad(chapter+1);
      caption.textContent=button.getAttribute('aria-label');
      chapters.forEach(b=>b===button?b.setAttribute('aria-current','step'):b.removeAttribute('aria-current'));
      if (!reduced.matches && s>0) caption.animate([{opacity:.1,transform:'translateY(15px)'},{opacity:1,transform:'none'}],{duration:440,easing:'ease-out'});
    }
  }

  // Each room overlaps the next as a panel slides back.
  function salon(p) {
    if(p===roomPos)return;
    roomPos=p;
    const step=p*(layers.length-1), active=Math.round(step);
    layers.forEach((layer,i)=>{
      const t=reduced.matches?+(i<=active):smooth((step-i+.85)/.7);
      if(i)layer.style.clipPath=t===1?'none':'inset(0 0 0 '+(100-100*t)+'%)';
      const img=layer.firstElementChild, local=clamp((step-i+1)/2);
      img.style.transform=reduced.matches?'none':'scale(1.09) translateX('+(4-8*local)+'%)';
    });
    meter.style.setProperty('--read',.25+.75*p);
    if(active===angle)return;
    angle=active;
    $('#room-number').textContent=pad(active+1);
    choices.forEach((btn,i)=>{
      btn.setAttribute('aria-pressed',i===active);
      layers[i].setAttribute('aria-hidden',i!==active);
      titles[i].classList.toggle('active',i===active);
      titles[i].setAttribute('aria-hidden',i!==active);
    });
    roomPhoto.dataset.photo=indices[active];
  }
  choices.forEach((btn,i)=>btn.onclick=()=>moveTo(roomStart+roomLength*i/(layers.length-1)));

  // The aerial plan and the numbered markers move together.
  const markers=all('.location'), map=all('.grounds-photo,.map-buttons');
  const grounds=[
    [4,'At the heart of the upper floor, a garden brings daylight into the private rooms.'],
    [0,'A long pool runs parallel to the house. From the terrace, the arch appears a second time in the water.'],
    [5,'A strip of sand separates the palms from the lagoon. The garden runs right down to the water.']
  ];
  let stop=0;
  function showStop(i){
    stop=(i+markers.length)%markers.length;
    markers.forEach((marker,n)=>marker.setAttribute('aria-pressed',n===stop));
    const text=$('.site-caption');
    text.querySelector('h3').textContent=pad(stop+1)+'  —  '+markers[stop].getAttribute('aria-label');
    text.querySelector('p').textContent=grounds[stop][1];
    $('.detail-photo').dataset.photo=grounds[stop][0];
    const shift=['none','translate(-1%,0) scale(1.09)','translate(-3%,-4%) scale(1.1)'][stop];
    map.forEach(el=>el.style.transform=reduced.matches?'none':shift);
    if (!reduced.matches)text.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:480,easing:'ease-out'});
  }
  markers.forEach((b,i)=>b.onclick=()=>showStop(i));
  $('.site-controls .prev').onclick=()=>showStop(stop-1);
  $('.site-controls .next').onclick=()=>showStop(stop+1);
  all('[data-photo]').forEach(b=>b.onclick=()=>window.SadafGallery.open(+b.dataset.photo));

  // A circular carousel. Distant plates never cross the active photograph.
  const collection=$('.collection'), exhibit=$('.exhibit'), mode=$('.layout-mode');
  const photos=window.SadafPhotos, count=photos.length, plateName=$('.plate-name');
  let focus=0, grid=false, drag=null, moved=false;
  const plates=photos.map(([path,name,alt],i)=>{
    const button=document.createElement('button');
    button.className='plate';
    button.style.setProperty('--i',i);
    const img=new Image(), title=document.createElement('span');
    img.loading='lazy';
    img.draggable=false;
    img.alt=alt;
    img.src='assets/'+path+'.webp';
    title.textContent=pad(i+1)+' / '+name;
    button.append(img,title);
    button.onclick=e=>{
      if(moved && e.detail)return;
      if(grid||focus===i)window.SadafGallery.open(i);
      else select(i);
    };
    exhibit.append(button);
    return button;
  });
  function select(i){
    focus=(i+count)%count;
    plates.forEach((btn,j)=>{
      const d=(j-focus+count*1.5)%count-count*.5;
      const off=!grid && Math.abs(d)>1;
      btn.tabIndex=off?-1:0;
      btn.setAttribute('aria-hidden',off);
      if(!d&&!grid)btn.setAttribute('aria-current','true');
      else btn.removeAttribute('aria-current');
      btn.setAttribute('aria-label',(grid||!d?'Open ':'Show ')+photos[j][1]);
      btn.style.setProperty('--d',d);
      btn.style.setProperty('--abs',Math.abs(d));
      btn.style.setProperty('--zoom',d ? .91 : 1);
      btn.style.zIndex=String(6-Math.abs(d));
    });
    plateName.querySelector('span').textContent=pad(focus+1)+' / '+pad(count);
    plateName.querySelector('h3').textContent=photos[focus][1];
    if(!reduced.matches&&!grid)plateName.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:460,easing:'ease-out'});
  }
  select(0);
  mode.onclick=()=>{
    grid=collection.classList.toggle('grid');
    mode.querySelector('span').textContent=grid?'Carousel':'Grid view';
    mode.querySelector('path').setAttribute('d',grid?'M4 2h10v14H4zM1 3v12m16 0V3':'M1 1h6v6H1zM11 1h6v6h-6zM1 11h6v6H1zM11 11h6v6h-6z');
    moved=false;
    select(focus);
    measure();
  };
  $('.collection-foot .prev').onclick=()=>select(focus-1);
  $('.collection-foot .next').onclick=()=>select(focus+1);
  exhibit.onpointerdown=e=>{
    moved=false;
    if(grid||!e.isPrimary||e.button!==0)return;
    drag={x:e.clientX,y:e.clientY,id:e.pointerId};
  };
  exhibit.onpointermove=e=>{
    if(!drag || drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x;
    if(!moved && (Math.abs(dx)<8 || Math.abs(dx)<Math.abs(e.clientY-drag.y)))return;
    if(!moved){
      moved=true;
      exhibit.setPointerCapture(drag.id);
      exhibit.classList.add('dragging');
    }
    if(!reduced.matches)exhibit.style.setProperty('--dx',dx*.5+'px');
  };
  function finishDrag(e){
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x;
    drag=null;
    exhibit.classList.remove('dragging');
    exhibit.style.removeProperty('--dx');
    if(moved && e.type==='pointerup' && Math.abs(dx)>35)select(focus-Math.sign(dx));
  }
  window.addEventListener('pointerup',finishDrag);
  window.addEventListener('pointercancel',finishDrag);
  document.addEventListener('keydown',e=>{
    if ($('dialog[open]') || e.target.matches('input') || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    if(e.target===cruise && [' ','Enter'].includes(e.key))return;
    interrupt();
    const d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
    if(!d)return;
    if(inside && scrollY<=distance+4)moveTo(toScroll(stops[Math.min(4,Math.max(0,chapter+d))]));
    else if(scrollY>=roomStart-4&&scrollY<=roomStart+roomLength+4)choices[Math.max(0,Math.min(3,angle+d))].click();
    else if(scrollY+height*.5>=galleryStart && scrollY+height*.5<footStart && !grid){
      select(focus+d);
      if(exhibit.contains(e.target))plates[focus].focus({preventScroll:true});
    }else if(scrollY+height*.5>=$('#grounds').offsetTop && scrollY+height*.5<galleryStart)showStop(stop+d);
    else return;
    e.preventDefault();
  });
  const previews=all('.menu-preview img'), links=all('#menu nav a');
  function preview(i){previews.forEach((pic,j)=>pic.classList.toggle('current',i===j))}
  links.forEach((link,i)=>{
    link.onpointerenter=link.onfocus=()=>preview(i);
  });
  $('.burger').onclick=shortcut.onclick=()=>{
    const current=[0,toScroll(0),journey.offsetHeight,roomStart,$('#grounds').offsetTop,galleryStart]
      .filter(offset=>scrollY+height*.24>=offset).length-1;
    preview(current);
    menu.showModal();
  };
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
    if (target!=='#tour') {
      section.tabIndex=-1;
      section.focus({preventScroll:true});
    }
    moveTo(target==='#tour'? toScroll(0) : section.offsetTop);
  }));

  document.addEventListener('close',shimmerIfVisible,true);
  function tick(time) {
    raf=0;
    const elapsed=Math.min(60,Math.max(1,time-previous||16));
    previous=time;
    if(playing){
      elapsedTour=clamp(elapsedTour+elapsed/20500);
      position=toScroll(elapsedTour);
      scrollTo({top:position,behavior:'instant'});
      if(elapsedTour>=1)playback(false);
    }else{
      const delta=scrollY-position;
      if (scrubbing || reduced.matches || Math.abs(delta)<.3 || Math.abs(delta)>height*.93)position=scrollY;
      else position+=delta*(1-Math.exp(-elapsed/78));
    }
    shortcut.classList.toggle('shown',scrollY>distance+height*.95 && scrollY<footStart-height*.15);
    tour(clamp(position/distance));
    salon(clamp((position-roomStart)/roomLength));
    shimmerIfVisible();
    if (!reduced.matches && position>footStart-height*1.2) {
      coast.style.transform='translateY('+clamp((position+height-footStart)/height)*15+'%)';
    }
    if(playing||position!==scrollY)render();
  }
  function render(){if(!raf)raf=requestAnimationFrame(tick)}
  let landmarks;
  function measure() {
    const changed=height!==stage.offsetHeight || width!==stage.offsetWidth;
    height=stage.offsetHeight;
    width=stage.offsetWidth;
    distance=journey.offsetHeight-height;
    roomStart=interiors.offsetTop;
    roomLength=interiors.offsetHeight-rooms.offsetHeight;
    footStart=footer.offsetTop;
    galleryStart=collection.offsetTop;
    // Preserve the fraction of the active shot when rotating or resizing the viewport.
    const next=[0,distance,journey.offsetHeight,roomStart,roomStart+roomLength,
      $('#grounds').offsetTop,galleryStart,footStart,footer.offsetTop+footer.offsetHeight];
    if(landmarks && changed && !playing && !document.querySelector('dialog[open]')){
      let i=0;
      while(i<landmarks.length-2 && position>=landmarks[i+1])i++;
      const t=clamp((position-landmarks[i])/(landmarks[i+1]-landmarks[i]));
      scrollTo({top:next[i]+t*(next[i+1]-next[i]),behavior:'instant'});
    }
    landmarks=next;
    camera=roomPos=-1;
    position=scrollY;
    photoWidth=Math.max(width,1.777*height);
    photoHeight=photoWidth/1.777;
    ox=(width-photoWidth)*(width<=600 ? .68 : .57);
    oy=(height-photoHeight)*(width<=600 ? .5 : .54);
    glints.width=width;
    glints.height=Math.round(height*.33);
    render();
  }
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
    resize.observe($('.sda'));
    resize.observe(stage);
    resize.observe(collection);
  }
  measure();
})();
