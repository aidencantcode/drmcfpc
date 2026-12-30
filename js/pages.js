// Content pages, built from data.js on first visit. Camera language everywhere: frame counters,
// exposure readouts, focus brackets, sprocket holes and date imprints.
import { CLUB, FESTS, LEADERS, PANEL, GALLERY, FACTS } from './data.js';

const $ = (id) => document.getElementById(id);
const qa = (s, r = document) => [...r.querySelectorAll(s)];
// absolute: a relative url() inside a CSS variable resolves against the stylesheet, not the page
const abs = (u) => new URL(u, location.href).href;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ORDER = ['home', 'viewfinder', 'about', 'gallery', 'panel', 'contact'];
const EXPO = [['2.8', '125'], ['4', '250'], ['2', '60'], ['5.6', '500'], ['1.8', '30'], ['8', '1000'], ['2.8', '250'], ['4', '60'], ['11', '500']];
const ord = (n) => n + ([11, 12, 13].includes(n % 100) ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'));
/** Phones get the 1000 px copy of a gallery photo, big screens the full one. */
const mid = (g) => g.src.replace('/full/', '/mid/');
const roomy = () => !navigator.connection?.saveData && !(matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600) && (innerWidth - 168) * (devicePixelRatio || 1) > 1000;
const photoSrc = (g) => (roomy() ? g.src : mid(g));
const srcset = (g, sizes) => `srcset="${esc(g.thumb)} 480w, ${esc(mid(g))} 1000w, ${esc(g.src)} 1800w" sizes="${sizes}"`;
const portrait = (p, sizes, lazy = true) => `<img src="${esc(p.photo)}" srcset="${esc(p.photo.replace('.webp', '-400.webp'))} 400w, ${esc(p.photo)} 720w" sizes="${sizes}" width="720" height="900" alt="${esc(p.name)}, ${esc(p.role)}" ${lazy ? 'loading="lazy"' : ''} decoding="async"/>`;
const noPhoto = '<div class="empty"><i class="logo logo-mark"></i><span>Photo soon</span></div>';
const built = new Set();
let ctx = null;

const corners = '<i class="c c1"></i><i class="c c2"></i><i class="c c3"></i><i class="c c4"></i>';
const ICONS = {
  instagram: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r=".9" class="fill"/></svg>',
  facebook: '<svg viewBox="0 0 24 24"><path d="M14 8.5V7c0-.8.5-1.3 1.3-1.3H17V2.8h-2.6C11.9 2.8 11 4.4 11 6.6v1.9H8.5v3H11v9.7h3v-9.7h2.6l.4-3z"/></svg>',
  whatsapp: '<svg viewBox="0 0 24 24"><path d="M4 20l1.2-4A8 8 0 1 1 8 18.8z"/><path d="M9 8.6c.3 2.6 2.7 5 5.4 5.6l1.1-1.2 1.8.9c-.3 1.2-1.3 1.8-2.4 1.6-3.5-.6-6.4-3.4-7-6.9-.1-1.1.5-2.1 1.6-2.4l.9 1.8z" class="fill"/></svg>',
  email: '<svg viewBox="0 0 24 24"><rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10" r="2.3"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
};

function head(route, title, lede, extra = '') {
  const i = ORDER.indexOf(route) + 1;
  const [n, s] = EXPO[i % EXPO.length];
  return `<header class="pg-head">
    <div class="pg-meta"><span class="rec" aria-hidden="true"></span><span>Frame ${String(i).padStart(2, '0')} / ${String(ORDER.length).padStart(2, '0')}</span><span class="pg-expo">ƒ${n} · 1/${s} · ISO 400</span></div>
    <h1 tabindex="-1">${title}</h1>
    ${lede ? `<p class="lede">${lede}</p>` : ''}
    ${extra}
  </header>`;
}

function footer() {
  const s = CLUB.socials;
  return `<footer class="foot">
    <div class="foot-brand"><i class="logo logo-stacked" role="img" aria-label="${esc(CLUB.short)} logo"></i><p>${esc(CLUB.tagline)}.<br/>Since ${CLUB.founded}.</p></div>
    <nav class="foot-nav" aria-label="Footer">
      <a href="#/">Home</a><a href="#/viewfinder">Viewfinder</a><a href="#/about">About</a><a href="#/gallery">Gallery</a><a href="#/panel">Executive Panel</a><a href="#/contact">Contact</a>
    </nav>
    <div class="foot-contact">
      ${Object.entries(s).map(([k, v]) => `<a href="${esc(v.url)}" ${k !== 'email' ? 'target="_blank" rel="noopener"' : ''} class="foot-social">${ICONS[k]}<span>${esc(v.handle)}</span></a>`).join('')}
      <p class="foot-addr">${ICONS.pin}<span>${esc(CLUB.address)}</span></p>
    </div>
    <div class="foot-base">
      <span>© ${new Date().getFullYear()} ${esc(CLUB.name)}</span>
      <span class="credit">Canon AT-1 3D model by <a href="https://sketchfab.com/3d-models/canon-at-1-retro-camera-9de66868d0f240e985da00c9480bfc82" target="_blank" rel="noopener">AleixoAlonso</a> (CC BY 4.0)</span>
    </div>
  </footer>`;
}

/* ───────────────────────── fests (part of About) ───────────────────────── */
function festImprint(f) {
  const m = /(\d{1,2})[–\s-]*(?:\d{1,2}\s)?(January|February|March|April|May|June|July|August|September|October|November|December)/.exec(f.dates || '');
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const mm = m ? String(months.indexOf(m[2]) + 1).padStart(2, '0') : '··';
  const dd = m ? String(m[1]).padStart(2, '0') : '··';
  return `’${String(f.year).slice(2)} ${mm} ${dd}`;
}
/** Random gallery photos (landscape), never the same one twice on a page. */
const used = new Set();
function pickPhotos(n, cats) {
  const pool = GALLERY.filter((g) => g.w > g.h && !used.has(g) && (!cats || cats.includes(g.cat))).sort(() => Math.random() - 0.5).slice(0, n);
  pool.forEach((g) => used.add(g));
  return pool;
}
/** A fest without a poster borrows a photo from the gallery, and says so. */
const stand = new Map();
function standIn(f) {
  if (!stand.has(f.year)) stand.set(f.year, pickPhotos(1, ['Stage & Culture', 'Workshops', 'Screenings'])[0]);
  return stand.get(f.year);
}
function festFigure(f, i) {
  const [n, s] = EXPO[i % EXPO.length];
  const data = `<figcaption class="vf-data"><span>FRAME ${String(f.n).padStart(2, '0')}</span><span>ƒ${n} · 1/${s} · ISO 400</span><span class="imprint">${festImprint(f)}</span></figcaption>`;
  if (!f.poster) {
    const g = standIn(f);
    return `<figure class="vf-frame"><button class="poster-open" data-poster="${esc(photoSrc(g))}" data-title="${esc(g.title)}" aria-label="Open the photo ${esc(g.title)}">
      <img src="${esc(mid(g))}" ${srcset(g, '(max-width: 860px) 92vw, 600px')} width="${g.w}" height="${g.h}" alt="${esc(g.title)}" loading="lazy" decoding="async"/></button>${corners}<i class="af" aria-hidden="true"></i>
      <figcaption class="vf-data"><span>FRAME ${String(f.n).padStart(2, '0')}</span><span>From our gallery</span><span class="imprint">${esc(g.title)}</span></figcaption></figure>`;
  }
  return `<figure class="vf-frame"><button class="poster-open" data-poster="${esc(f.poster)}" data-title="${esc(f.title)}" aria-label="Open the ${esc(f.title)} poster">
      <img src="${esc(f.poster)}" alt="Poster: ${esc(f.title)}" loading="lazy" decoding="async"/></button>${corners}<i class="af" aria-hidden="true"></i>${data}</figure>`;
}
function fests() {
  const strip = FESTS.map((f) => `<a class="strip-frame" href="#fest-${f.year}" data-scroll="fest-${f.year}" style="--img:url('${esc(abs(f.poster || standIn(f).thumb))}')">
      <span class="strip-n">${String(f.n).padStart(2, '0')}A</span><span class="strip-y">${f.year}</span></a>`).join('');
  const items = FESTS.map((f, i) => `
    <article class="fest${i % 2 ? ' alt' : ''}" id="fest-${f.year}">
      ${festFigure(f, i)}
      <div class="fest-body">
        <p class="fest-no">${ord(f.n)} fest · ${f.year}</p>
        <h2>${esc(f.title)}</h2>
        <p class="fest-when">${esc(f.dates)} · ${esc(f.venue)}</p>
        ${f.highlight ? `<p class="badge">${esc(f.highlight)}</p>` : ''}
        <p class="fest-sum">${esc(f.summary || f.note)}</p>
        ${f.stats ? `<dl class="fest-stats">${f.stats.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>` : ''}
        ${(f.sections || []).map((s) => `<details class="fest-sec"><summary>${esc(s.h)}<span aria-hidden="true">+</span></summary>
          <ul>${s.items.map(([k, v]) => `<li><b>${esc(k)}.</b> ${esc(v)}</li>`).join('')}</ul></details>`).join('')}
      </div>
    </article>`).join('');
  return `<section class="fest-part" id="fests"><h2 class="sec-h">Our <em>fests</em></h2>
    <nav class="strip" aria-label="Jump to a fest"><div class="strip-track">${strip}</div></nav>
    <div class="fests">${items}</div></section>`;
}

/* ───────────────────────── gallery ───────────────────────── */
function gallery() {
  const cats = ['All', ...new Set(GALLERY.map((g) => g.cat))];
  const count = (c) => (c === 'All' ? GALLERY.length : GALLERY.filter((g) => g.cat === c).length);
  return head('gallery', 'The <em>gallery</em>.', `${GALLERY.length} frames by the club’s photographers: sports days, festivals, workshops, screenings and the campus from above.`) +
    `<div class="chips" role="tablist" aria-label="Filter">${cats.map((c, i) => `<button role="tab" aria-selected="${i === 0}" data-cat="${esc(c)}" class="${i === 0 ? 'on' : ''}">${esc(c)}<sup>${count(c)}</sup></button>`).join('')}</div>
    <div class="masonry">${GALLERY.map((g, i) => `<figure class="shot" data-cat="${esc(g.cat)}">
        <button class="shot-open" data-i="${i}" aria-label="Open ${esc(g.title)}"><img src="${esc(g.thumb || g.src)}" ${g.w ? `width="${g.w}" height="${g.h}"` : ''} alt="${esc(g.title)}" loading="lazy" decoding="async"/></button>
        ${corners}
        <figcaption><b>${esc(g.title)}</b><span>${esc(g.by)} · ${esc(g.exif)}</span></figcaption></figure>`).join('')}</div>`;
}

/* ───────────────────────── executive panel ───────────────────────── */
function panel() {
  const lead = LEADERS.filter((p) => p.name).map((p, i) => `<article class="leader">
      <div class="portrait">${p.photo ? portrait(p, '(max-width: 760px) 40vw, 260px', i > 0) : noPhoto}${corners}</div>
      <div class="leader-text"><p>${esc(p.role)}</p><h3>${esc(p.name)}</h3><span>${esc(CLUB.college)}</span></div></article>`).join('');
  const m = PANEL.current.members.map((p, i) => `<article class="member">
      <div class="portrait">
        ${p.photo ? portrait(p, '(max-width: 760px) 46vw, 260px') : noPhoto}
        ${corners}<span class="fno">${String(i + 1).padStart(2, '0')}</span>
      </div>
      <h3>${esc(p.name)}</h3><p>${esc(p.role)}</p></article>`).join('');
  const past = PANEL.past.map((y) => `<div class="year"><h3>${esc(y.session)}</h3>
      ${y.note ? `<p class="year-note">${esc(y.note)}</p>` : ''}
      ${y.highlights ? `<ul class="year-hi">${y.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}${y.names.length
      ? `<ul>${y.names.map((n) => typeof n === 'string' ? `<li>${esc(n)}</li>` : `<li>${esc(n.name)}<span>${esc(n.role || '')}</span></li>`).join('')}</ul>`
      : '<p class="muted">Names to be added.</p>'}</div>`).join('');
  return head('panel', 'The people <em>behind it</em>.', `Our college leadership, the executives running the club for the <span class="nowrap">${esc(PANEL.current.session)}</span> session, and the panels that came before them.`) +
    `${lead ? `<section class="leaders" aria-label="College leadership"><h2 class="sec-h">College <em>leadership</em></h2>${lead}</section>` : ''}
     <h2 class="sec-h" id="executives">Executive <em>panel</em></h2>
     <div class="tabs" role="tablist">
       <button role="tab" aria-selected="true" data-tab="current" class="on">${esc(PANEL.current.session)}</button>
       <button role="tab" aria-selected="false" data-tab="past">Past panels</button></div>
     <section class="tab-panel members" data-panel="current">${m}</section>
     <section class="tab-panel past" data-panel="past" hidden>${past}</section>`;
}

/* ───────────────────────── about ───────────────────────── */
function about() {
  const pillars = [
    ['Photography', 'DSLR, mirrorless and mobile: portraits, street, landscape, macro and astro. Walks, critiques and exhibitions with a jury.'],
    ['Film', 'Short films, documentaries, reels and stop motion, from storyboard to screening in the college auditorium.'],
    ['National fests', 'Since 2014 the club has run national fests at DRMC: exhibitions, competitions, quizzes, puzzles and photo hunts.'],
    ['Workshops', 'Sessions with working photographers and filmmakers, plus seminars, Olympiads and wall magazines.'],
  ];
  const story = [
    ['2014', 'Founded as the DRMC Art and Photography Club, and hosts its first fest the same year.'],
    ['2015', 'The 2nd DRMC–Universal Food National Art & Photo Fest: three days, six photo categories.'],
    ['2018', 'The Art & Music Fest with the Remians Music Club becomes a milestone for the club’s popularity.'],
    ['2019', 'The 5th fest: 32 events across four groups, from Junior to University.'],
    ['2020', 'Lockdown. Exhibitions and seminars move online, with a virtual mega fest.'],
    ['2021', 'The 6th National Fest: the first major offline comeback after Covid-19.'],
    ['2023', 'The 7th National Photography Fest, the biggest in club history. “Film” joins the name: DRMCFPC.'],
    ['2024', 'The 8th National Film & Photography Fest, “Home of Creatives”.'],
  ];
  const side = pickPhotos(4).map((g, i) => `<img src="${esc(mid(g))}" ${srcset(g, '(max-width: 860px) 100vw, 46vw')} alt="" style="--i:${i}" ${i ? 'loading="lazy"' : ''} decoding="async"/>`).join('');
  return `<a class="to-gallery" href="#/gallery" aria-label="View the gallery"><span class="tg-pics" aria-hidden="true">${side}</span><span class="tg-label">View gallery ${ICONS.arrow}</span></a>` + head('about', 'We draw <em>with light</em>.', `${esc(CLUB.name)} is the photography and filmmaking club of ${esc(CLUB.college)}, Dhaka. Since ${CLUB.founded} we have taught, exhibited and celebrated the craft, and turned a campus hobby into a launchpad for careers.`,
    `<dl class="stats">
      <div><dt>${CLUB.founded}</dt><dd>founded</dd></div>
      <div><dt>${FESTS.length}</dt><dd>national fests</dd></div>
      <div><dt>32</dt><dd>events in one fest (2019)</dd></div>
      <div><dt>1</dt><dd>fest that went fully online (2020)</dd></div>
    </dl>`) +
    `<section class="pillars">${pillars.map(([h, p], i) => `<article><span class="pn">${String(i + 1).padStart(2, '0')}</span><h2>${h}</h2><p>${p}</p></article>`).join('')}</section>
     <section class="story"><h2 class="sec-h">Our <em>story</em></h2><ol>${story.map(([y, t]) => `<li><span class="y">${y}</span><p>${t}</p></li>`).join('')}</ol></section>
     ${fests()}
     <section class="join"><div><h2 class="sec-h">Join the <em>club</em></h2>
       <p>Membership is open to students of Dhaka Residential Model College. Bring a camera or just a phone: what matters is the eye. Message us on Instagram, Facebook or WhatsApp and we will tell you when the next intake opens.</p></div>
       <div class="join-cta"><a class="btn" href="#/contact">Get in touch ${ICONS.arrow}</a><a class="btn ghost" href="#/viewfinder">Try the viewfinder</a></div></section>
     <aside class="didyou"><span>Did you know?</span><p>${esc(FACTS[11])}</p></aside>`;
}

/* ───────────────────────── contact ───────────────────────── */
function contact() {
  const s = CLUB.socials;
  return head('contact', 'Say <em>hello</em>.', 'Questions about joining, the next fest, sponsorship or a collaboration: reach us wherever suits you.') +
    `<section class="contact-grid">${Object.entries(s).map(([k, v]) => `<a class="ccard" href="${esc(v.url)}" ${k !== 'email' ? 'target="_blank" rel="noopener"' : ''}>
        ${corners}<span class="ci">${ICONS[k]}</span><span class="cl">${esc(v.label)}</span><span class="ch">${esc(v.handle)}</span><span class="go">${ICONS.arrow}</span></a>`).join('')}</section>
     <section class="visit">
       <div class="visit-text"><h2 class="sec-h">Find <em>us</em></h2><p class="addr">${ICONS.pin}<span>${esc(CLUB.address)}</span></p>
         <a class="btn ghost" href="${esc(CLUB.map.link)}" target="_blank" rel="noopener">Open in Google Maps ${ICONS.arrow}</a></div>
       <div class="map vf-frame">${corners}<iframe title="Map: ${esc(CLUB.college)}" src="${esc(CLUB.map.embed)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></div>
     </section>
     <section class="mail"><h2 class="sec-h">Write to <em>us</em></h2>
       <form class="mailform" id="mailform" novalidate>
         <label><span>Name</span><input name="name" required autocomplete="name"/></label>
         <label><span>Email</span><input name="email" type="email" required autocomplete="email"/></label>
         <label class="wide"><span>Subject</span><input name="subject" placeholder="Joining, fests, sponsorship…"/></label>
         <label class="wide"><span>Message</span><textarea name="message" rows="5" required></textarea></label>
         <button class="btn" type="submit">Open in your email app ${ICONS.arrow}</button>
         <p class="form-note" id="formNote">This opens your email app with the message ready to send to ${esc(s.email.handle)}.</p>
       </form></section>`;
}

function notFound() {
  return `<header class="pg-head center"><div class="pg-meta"><span class="rec"></span><span>Frame ?? / ${String(ORDER.length).padStart(2, '0')}</span></div>
    <h1 tabindex="-1">Out of <em>focus</em>.</h1><p class="lede">That frame doesn’t exist. Maybe it was never developed.</p>
    <p><a class="btn" href="#/">Back to the camera ${ICONS.arrow}</a></p></header>`;
}

/** Shown instead of the viewfinder where 3D can't run. */
function noLens() {
  return `<header class="pg-head center"><div class="pg-meta"><span class="rec"></span><span>Lens not attached</span></div>
    <h1 tabindex="-1">No <em>viewfinder</em> here.</h1><p class="lede">The 3D viewfinder couldn’t start on this phone or browser. Everything else works, and it may open after a reload or in an updated browser.</p>
    <p class="nolens-cta"><a class="btn" href="#/gallery">See the gallery ${ICONS.arrow}</a><button class="btn ghost" onclick="location.reload()">Try again</button></p></header>`;
}

const BUILDERS = { gallery, panel, about, contact, 404: notFound, nolens: noLens };

export function renderPage(route) {
  const el = document.querySelector(`.page[data-page="${route}"]`);
  if (!el || built.has(route)) return;
  el.innerHTML = `<div class="page-in">${BUILDERS[route]()}</div>${footer()}`;
  built.add(route);
  wire(route, el);
}

function wire(route, el) {
  // poster + gallery lightboxes
  for (const b of qa('.poster-open', el)) b.addEventListener('click', () => openBox([{ src: b.dataset.poster, title: b.dataset.title, sub: '' }], 0));
  if (route === 'gallery') {
    const list = GALLERY.map((g) => ({ src: g.src, thumb: g.thumb, w: g.w, h: g.h, title: g.title, sub: `${g.by} · ${g.exif}` }));
    for (const b of qa('.shot-open', el)) b.addEventListener('click', () => openBox(list, +b.dataset.i));
    for (const c of qa('.chips button', el)) c.addEventListener('click', () => {
      for (const o of qa('.chips button', el)) { o.classList.toggle('on', o === c); o.setAttribute('aria-selected', String(o === c)); }
      for (const f of qa('.shot', el)) f.hidden = !(c.dataset.cat === 'All' || f.dataset.cat === c.dataset.cat);
    });
  }
  if (route === 'about') {
    for (const a of qa('[data-scroll]', el)) a.addEventListener('click', (e) => {
      e.preventDefault();
      document.getElementById(a.dataset.scroll)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
  if (route === 'panel') {
    for (const t of qa('.tabs button', el)) t.addEventListener('click', () => {
      for (const o of qa('.tabs button', el)) { o.classList.toggle('on', o === t); o.setAttribute('aria-selected', String(o === t)); }
      for (const p of qa('.tab-panel', el)) p.hidden = p.dataset.panel !== t.dataset.tab;
    });
  }
  if (route === 'contact') {
    $('mailform').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      if (!f.get('name') || !f.get('message')) { $('formNote').textContent = 'Add your name and a message first.'; return; }
      const body = `${f.get('message')}\n\n${f.get('name')}${f.get('email') ? ` <${f.get('email')}>` : ''}`;
      location.href = `mailto:${CLUB.socials.email.handle}?subject=${encodeURIComponent(f.get('subject') || 'Hello from the website')}&body=${encodeURIComponent(body)}`;
      $('formNote').textContent = 'Your email app should open now. Thanks for writing!';
    });
  }
  // frames develop in as they scroll into view
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }, { root: $('pages'), threshold: 0.12 });
  for (const n of qa('.fest, .shot, .leader, .member, .pillars article, .story li, .ccard, .year', el)) io.observe(n);
  // the dissolving photos rest while they are scrolled out of sight
  const pics = el.querySelector('.tg-pics');
  if (pics) new IntersectionObserver((es) => pics.classList.toggle('rest', !es[es.length - 1].isIntersecting), { root: $('pages') }).observe(pics);
}

/* ───────────────────────── lightbox ───────────────────────── */
let box = { list: [], i: 0 };
/** `fromHome`: opened from the prints on the home table. Tapping the photo again (or "More photos") goes on to the gallery. */
export function openBox(list, i, fromHome = false) {
  box = { list, i, fromHome };
  $('lbox').classList.toggle('from-home', fromHome);
  drawBox();
  $('lbox').classList.add('show');
  $('lbox').setAttribute('aria-hidden', 'false');
  $('lboxClose').focus();
}
function drawBox() {
  const it = box.list[box.i];
  const img = $('lboxImg');
  const src = photoSrc(it);
  img.classList.remove('in');
  // the small copy is already here from the grid: show it at once, then swap the sharp one in
  img.onload = () => img.classList.add('in');
  img.alt = it.title;
  img.classList.toggle('sized', !!it.w);
  if (it.w) img.style.setProperty('--ar', it.w / it.h);
  if (it.thumb) {
    img.src = it.thumb;
    const sharp = new Image();
    sharp.onload = () => { if (box.list[box.i] === it) img.src = src; };
    sharp.src = src;
  } else img.src = src;
  const next = box.list[(box.i + 1) % box.list.length];
  if (next !== it && next.thumb) new Image().src = next.thumb;
  $('lboxCap').innerHTML = `<b>${esc(it.title)}</b>${it.sub ? `<span>${esc(it.sub)}</span>` : ''}<em>${String(box.i + 1).padStart(2, '0')} / ${String(box.list.length).padStart(2, '0')}</em>`;
  $('lbox').classList.toggle('single', box.list.length < 2);
}
export function closeBox() { $('lbox').classList.remove('show'); $('lbox').setAttribute('aria-hidden', 'true'); }
function step(d) { if (box.list.length < 2) return; box.i = (box.i + d + box.list.length) % box.list.length; drawBox(); }

export function bindPageUI(c) {
  ctx = c;
  $('lboxClose').addEventListener('click', closeBox);
  $('lboxImg').addEventListener('click', () => { if (box.fromHome) ctx.navigate('gallery'); });
  $('lboxPrev').addEventListener('click', () => step(-1));
  $('lboxNext').addEventListener('click', () => step(1));
  $('lbox').addEventListener('click', (e) => { if (e.target.id === 'lbox') closeBox(); });
  addEventListener('keydown', (e) => {
    if (!$('lbox').classList.contains('show')) return;
    if (e.key === 'Escape') closeBox();
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
  });
  let sx = 0;
  $('lbox').addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
  $('lbox').addEventListener('touchend', (e) => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); });
}
