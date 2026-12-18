(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const sections = [...$('transcript').querySelectorAll('section')];
  const chapters = sections.map(s => ({
    id: s.dataset.id, name: s.querySelector('h3').textContent,
    book: Number(s.dataset.book), shadow: s.hasAttribute('data-shadow'),
    art: s.querySelector('img'), paragraphs: [...s.querySelectorAll('p')]
  }));
  const firstGuardian = chapters.findIndex(c => c.book === 1);
  const last = chapters.length - 1;
  const roman = ['I','II','III','IV','V','VI','VII','VIII','IX'];
  const nav = [...document.querySelectorAll('[data-volume]')];
  const buttons = [];
  const sizes = [1,1.14,1.28];
  const getSize = () => {
    try { return Number(localStorage.getItem('fate:font')) || 0; } catch { return 0; }
  };
  let size = sizes[getSize()] ? getSize() : 0;
  let index = 0, part = 0, starts = [0];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const meter = $('position');
  const isMobile = () => matchMedia('(max-width:760px)').matches;
  const romanAt = i => roman[i < firstGuardian ? i : i - firstGuardian];
  function make(tag,text,parent) {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.appendChild(node);
    return node;
  }
  function current(button,yes) {
    if (yes) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  }
  function heading(ch,continued) {
    $('spread').classList.toggle('more',continued);
    $('chapterTitle').textContent = ch.name;
    $('chapterNo').textContent = (ch.book ? 'Albion' : 'Fate') + '  ·  Chapter ' + romanAt(index);
  }
  // Measure actual type after font loading, zoom and viewport changes. A single
  // long paragraph can grow the paper instead of becoming a nested scroll box.
  function paginate(ch) {
    const page = $('page'), print = $('print'), copy = $('copy');
    const css = getComputedStyle(page);
    const reserve = parseFloat(css.paddingTop) + parseFloat(css.paddingBottom)
      + $('forward').parentNode.offsetHeight + 17;
    const room = parseFloat(css.minHeight) - reserve;
    print.style.flex = 'none';
    copy.replaceChildren();
    heading(ch,false);
    const breaks = [0];
    ch.paragraphs.forEach((para,i) => {
      const node = para.cloneNode(true);
      copy.append(node);
      if (print.offsetHeight <= room || copy.childElementCount < 2) return;
      // Keep adjacent lines of a closing couplet on the same page.
      const prev = node.previousElementSibling;
      if (prev.matches('.verse') && node.matches('.verse') && copy.childElementCount > 2) {
        copy.replaceChildren(prev,node);
        breaks.push(i-1);
      } else {
        copy.replaceChildren(node);
        breaks.push(i);
      }
      heading(ch,true);
    });
    print.style.flex = '';
    return breaks;
  }
  function locationInBook() {
    const [key,offset] = location.hash.slice(1).split('/');
    const n = key === 'guardian' ? firstGuardian : chapters.findIndex(ch => ch.id === key);
    return [Math.max(n,0),Math.max(0,parseInt(offset,10)||0)];
  }
  function redraw(i,paragraph=0,action='resize') {
    const prev = index;
    index = i;
    const ch = chapters[i];
    const reflow = prev !== i || action === 'resize' || action === 'init';
    if (reflow) starts = paginate(ch);
    part = starts.reduce((n,first,j) => first<=paragraph ? j : n,0);
    heading(ch,part>0);
    $('copy').replaceChildren(...ch.paragraphs.slice(starts[part],starts[part+1]).map(p=>p.cloneNode(true)));
    const moon = ch.id === 'ancient-magic' && part > 0 && starts[part] >= 9;
    const art = moon ? '/class-reveal/art/moon.webp' : ch.art.getAttribute('src');
    const plate = $('plate');
    if (plate.getAttribute('src') !== art) {
      plate.src = art;
      plate.alt = moon ? 'The moon reflected in a forest pool.' : ch.art.alt;
      plate.dataset.chapter = ch.id;
    }
    $('illustration').setAttribute('aria-label','Enlarge illustration. ' + plate.alt);
    $('illustration').querySelector('.shadow-label').hidden = !ch.shadow;
    const end = part === starts.length-1;
    const closes = end && i===firstGuardian-1;
    const done = end && i===last;
    $('back').disabled = !i && !part;
    $('forward').querySelector('span').textContent = done ? 'Contents' : closes ? 'Classes' : 'Next';
    $('forward').setAttribute('aria-label',done ? 'Open contents' : closes ? 'View class installments' : 'Next page');
    meter.textContent = (part+1) + ' / ' + starts.length;
    meter.setAttribute('aria-label','Page ' + (part+1) + ' of ' + starts.length + ' in this chapter');
    $('status').textContent = ch.name + ', page ' + (part+1) + ' of ' + starts.length;
    $('notice').textContent = done ? 'The Midgard and Hibernia installments are still to come.' : '';
    nav.forEach(el=>current(el,Number(el.dataset.volume)===ch.book));
    buttons.forEach((el,j)=>current(el,i===j));
    if (action === 'init' || action === 'resize') return;
    const hash = '#' + ch.id + (starts[part] ? '/'+starts[part] : '');
    if (location.hash !== hash && action!=='history') {
      try {
        if (action === 'select' || (action==='turn' && prev!==i)) history.pushState(null,'',hash);
        else history.replaceState(null,'',hash);
      } catch { /* File readers can disable history. */ }
    }
    if (!reduce.matches && $('print').animate) {
        $('print').animate([{opacity:.1,transform:'translateX(5px)'},{opacity:1,transform:'none'}],{duration:240});
        if (prev!==i) plate.animate([{opacity:.3},{opacity:1}],{duration:340});
    }
    if (isMobile()) {
        const top = part ? $('page') : $('binding');
        top.scrollIntoView({block:'start'});
    } else if ($('binding').getBoundingClientRect().top < document.querySelector('.nav').offsetHeight) {
      window.scrollTo(0,0);
    }
  }
  function openList() {
    $('contents').showModal();
    buttons[index].scrollIntoView({block:'nearest'});
  }
  function turn(delta) {
    const n=part+delta;
    if (n<0) {
      if (index>0) redraw(index-1,Infinity,'turn');
    } else if (n<starts.length) redraw(index,starts[n],'turn');
    else if(index===firstGuardian-1) $('inheritances').showModal();
    else if(index<last) redraw(index+1,0,'turn');
    else openList();
  }
  function choice(i) {
    if ($('contents').open) $('contents').close();
    redraw(i,0,'select');
  }
  chapters.forEach((ch,i) => {
    const list=$('list');
    if (i===0) make('h3','I · Fate and Chaos',list);
    if (i===firstGuardian) {
      const lock=make('div','',list);
      lock.className='sealed';
      make('b','IX',lock);
      make('em','The Nature of Chaos',lock);
      make('span','Unreleased',lock);
      make('h3','II · Guardian',list);
      make('p','Albion · The crown passes. The oath endures.',list).className='motto';
    }
    const b=make('button','',list);
    make('b',romanAt(i),b);
    b.append(ch.name);
    if (ch.shadow) make('span','In shadow',b);
    b.onclick=()=>choice(i);
    buttons.push(b);
  });
  nav.forEach(b=>b.onclick=()=>choice(Number(b.dataset.volume) ? firstGuardian : 0));
  $('browse').setAttribute('aria-label','Contents');
  $('browse').onclick=openList;
  $('readGuardian').onclick=()=>{
    $('inheritances').close();
    choice(firstGuardian);
  };
  $('back').onclick=()=>turn(-1);
  $('forward').onclick=()=>turn(1);
  $('size').onclick=()=>$('typeMenu').showModal();
  $('illustration').onclick=()=>{
    const dialog=$('artView'), img=dialog.querySelector('img');
    img.src=$('plate').src;
    img.alt=$('plate').alt;
    dialog.querySelector('p').textContent=chapters[index].name + (chapters[index].shadow?' · In shadow':'');
    dialog.showModal();
  };
  function font(n) {
    size=n;
    document.documentElement.style.setProperty('--size',sizes[n]);
    document.querySelectorAll('[data-size]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.size)===size));
  }
  function resize() { redraw(index,starts[part]); }
  document.querySelectorAll('[data-size]').forEach(b=>b.onclick=()=>{
    $('typeMenu').close();
    font(Number(b.dataset.size));
    try { localStorage.setItem('fate:font',String(size)); } catch {}
    resize();
  });
  document.querySelectorAll('dialog').forEach(d=>{
    d.querySelector('.close').onclick=()=>d.close();
    d.onclick=e=>{
      const r=d.getBoundingClientRect();
      if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) d.close();
    };
  });
  $('focus').onclick=()=>{
    const mode=document.body.classList.toggle('focus');
    $('focus').setAttribute('aria-pressed',mode);
    $('focus').setAttribute('aria-label',mode?'Exit focus mode':'Focus mode');
    window.scrollTo(0,0);
    resize();
  };
  document.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||document.querySelector('dialog[open]')) return;
    if(e.key==='Escape' && document.body.classList.contains('focus')) $('focus').click();
    if(e.key==='ArrowRight'||e.key==='ArrowLeft') {
      e.preventDefault();
      turn(e.key==='ArrowRight'?1:-1);
    }
  });
  let start=null;
  $('spread').addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null;},{passive:true});
  $('spread').addEventListener('touchend',e=>{
    if(!start || getSelection()?.toString()) return;
    const dx=e.changedTouches[0].clientX-start.clientX;
    const dy=e.changedTouches[0].clientY-start.clientY;
    if(Math.abs(dx)>65 && Math.abs(dx)>Math.abs(dy)*2) turn(dx<0?1:-1);
    start=null;
  },{passive:true});
  font(size);
  $('reader').hidden=false;
  try { redraw(...locationInBook(),'init'); }
  catch(error) { $('reader').hidden=true; throw error; }
  $('transcript').hidden=true;
  window.addEventListener('hashchange',()=>redraw(...locationInBook(),'history'));
  let timer;
  window.addEventListener('resize',()=>{clearTimeout(timer); timer=setTimeout(resize,120);});
  document.fonts?.ready.then(resize);
})();
