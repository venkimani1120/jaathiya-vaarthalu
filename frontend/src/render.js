// Page templates. src/server.js renders createSite() routes on request; src/build.js writes renderSite() to dist/.
// The data comes from the backend API (src/api.js).
// Every page is built in English (at /) and Telugu (under /te/); the toggle links to the same page in the other language.
// Reading works without JS; /js/site.js drives the hero carousel and the WhatsApp enquiry form, /js/search.js runs search.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { LANGS, STR, pick } = require('./i18n');

const PAGE = 20;

const isUrl = (p) => /^https?:\/\//.test(p);

// A short fingerprint of a file in public/ (CSS, JS), added to its link as ?v=, so a changed file gets a new address and
// browsers don't keep using their cached copy (they may keep these files for an hour). Read once per file.
const PUBLIC = path.join(__dirname, '..', 'public');
const versions = new Map();
const version = (p) => {
  if (!versions.has(p)) {
    try { versions.set(p, crypto.createHash('sha1').update(fs.readFileSync(path.join(PUBLIC, p))).digest('hex').slice(0, 8)); } catch { versions.set(p, ''); }
  }
  return versions.get(p);
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plain = (html, n = 160) => Array.from(String(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, n).join('');
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
// Section (category) names follow the UI language. English is the main name, so either language falls back to the other.
const secName = (o, f, L) => (o && (L === 'te' ? o[`${f}_te`] || o[`${f}_en`] : o[`${f}_en`] || o[`${f}_te`])) || '';
const istDay = (d) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); // "YYYY-MM-DD"
// A real calendar day as "YYYY-MM-DD" (rejects 2026-02-31 and the like)
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(`${s}T12:00:00+05:30`)) && istDay(new Date(`${s}T12:00:00+05:30`)) === s;

// Line icons (stroke = currentColor), used in the value rows and buttons
const ICON = {
  paper: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 8h3v9a2 2 0 0 1-2 2"/><path d="M7 9h7M7 12h7M7 15h4"/>',
  news: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  ad: '<path d="M3 10v4h3l7 4V6L6 10z"/><path d="M17 9a4 4 0 0 1 0 6"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/>',
  chat: '<path d="M4 20l1.5-4A8 8 0 1 1 8 18.5z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  play: '<path d="M8 5v14l11-7z" fill="currentColor"/>',
  prev: '<path d="M6 5v14M18 5 9 12l9 7z"/>',
  next: '<path d="M18 5v14M6 5l9 7-9 7z"/>',
  cc: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 10.5a2 2 0 1 0 0 3M17 10.5a2 2 0 1 0 0 3"/>',
};
const icon = (n, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;
const values = (l) => `<ul class="values">${l.map(([i, t, d]) => `<li>${icon(i, 'ic ic-lg')}<b>${t}</b><span>${d}</span></li>`).join('')}</ul>`;

// Site path ("/advertise/") → output file ("advertise/index.html")
const fileOf = (p) => decodeURIComponent(p).replace(/^\//, '') + (p.endsWith('/') ? 'index.html' : '');

// Every output file → a function that renders it. The server (src/server.js) calls only the page asked for;
// renderSite() below renders them all for the static build. article() renders a story that is not in the list
// (an older desk-app story the server looked up by its id).
function createSite({ site, cats, articles, editions, ads, siteUrl, now = new Date() }) {
  // SITE_URL may include a sub-path (GitHub Pages project sites live at https://<user>.github.io/<repo>)
  const BASE = new URL(siteUrl.replace(/\/?$/, '/'));
  const BP = BASE.pathname.replace(/\/$/, ''); // '' or '/repo'
  const ORIGIN = BASE.origin;
  const asset = (p) => (isUrl(p) ? p : `${BP}/${p.replace(/^\//, '')}`);
  const absAsset = (p) => (isUrl(p) ? p : ORIGIN + asset(p));
  const code = (p) => (version(p) ? `${asset(p)}?v=${version(p)}` : asset(p)); // CSS and JS, with their fingerprint
  const url = (L, p) => BP + (L === 'te' ? '/te' : '') + p;
  const absUrl = (L, p) => ORIGIN + url(L, p);
  const artPath = (a) => `/article/${encodeURIComponent(a.slug)}/`;
  const catPath = (c) => `/category/${encodeURIComponent(c.slug)}/`;
  const inSec = (l, slug) => l.filter((a) => a.cat && a.cat.slug === slug);
  const latestIn = (slug) => inSec(articles, slug);
  const lastEdition = editions[0];
  const today = istDay(now);
  // The home and section pages show one day's news: today's, or until something is published today, the latest day
  // that has news. Every other day is under /old-news/<day>/, and e-paper editions under /epaper/<day>/.
  const byDay = new Map();
  for (const a of articles) { const d = istDay(a.date); byDay.set(d, [...(byDay.get(d) || []), a]); }
  const newsDays = [...byDay.keys()].sort().reverse();
  const curDay = newsDays[0] || today;
  const current = byDay.get(curDay) || [];
  const currentIn = (slug) => inSec(current, slug);
  const edDays = [...new Set(editions.map((x) => x.date))].sort().reverse();
  const brk = current.filter((a) => a.breaking).slice(0, 8);
  // A day's news bulletin: up to 10 stories, breaking news first, then newest first (backend/src/bulletin.js pick()
  // voices the same stories; keep the two in step)
  const BULLETIN_MAX = 10;
  const bulletinOf = (d) => { const l = byDay.get(d) || []; return [...l.filter((a) => a.breaking), ...l.filter((a) => !a.breaking)].slice(0, BULLETIN_MAX); };
  // WhatsApp needs the number with its country code; a 10-digit Indian mobile gets 91 in front
  const waNum = ((d) => (d.length === 10 ? '91' + d : d))(String(site.whatsapp || site.phone).replace(/\D/g, ''));

  // Per-language helpers
  const ctx = (L) => {
    const T = STR[L];
    const u = (p) => url(L, p);
    const fmt = (d) => (d ? d.toLocaleDateString(T.locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '');
    const fmtDay = (s) => (s ? fmt(new Date(`${s}T12:00:00+05:30`)) : '');
    const pic = (a, cls = '', eager) => (a.image ? `<img class="${cls}" src="${esc(asset(a.image))}" alt="" ${eager ? '' : 'loading="lazy" '}width="640" height="360">` : '');
    const card = (a, h = 'h3', eager) => { const cat = secName(a.cat, 'name', L); return `<article class="card"><a href="${esc(u(artPath(a)))}">${a.image ? pic(a, '', eager) : '<div class="ph" aria-hidden="true"></div>'}
<div class="card-body">${cat ? `<span class="cat">${esc(cat)}</span>` : ''}<${h}>${esc(a.title)}</${h}><span class="date">${fmt(a.date)}</span></div></a></article>`; };
    const grid = (l, h) => `<div class="grid">${l.map((a) => card(a, h)).join('')}</div>`;
    const secHead = (title, more, moreText = T.seeAll) => `<div class="sec-head"><h2>${esc(title)}</h2>${more ? `<a class="more" href="${esc(u(more))}">${moreText}</a>` : ''}</div>`;
    const dayTitle = curDay === today ? T.todaysNews : T.newsOn(fmtDay(curDay));
    // Date filter: a GET form, so without JS the server turns ?date= into the day's page; site.js goes there directly
    const dateForm = (base, days, value = '') => `<form class="date-form" action="${esc(u(base))}" method="get" data-base="${esc(u(base))}">
<label for="date-pick">${T.pickDate}</label><div class="date-row"><input id="date-pick" type="date" name="date" required min="${days.length ? days[days.length - 1] : today}" max="${today}" value="${esc(value)}"><button>${icon('search')}${T.show}</button></div></form>`;
    // Earlier / later day among `days` (newest first) on a /<base>/<day>/ page
    const dayPager = (base, days, d) => {
      const older = days.find((x) => x < d), newer = [...days].reverse().find((x) => x > d);
      return `<nav class="pager">${older ? `<a class="btn ghost" href="${esc(u(`${base}${older}/`))}">${T.olderDay}</a>` : '<span></span>'}${newer ? `<a class="btn ghost" href="${esc(u(`${base}${newer}/`))}">${T.newerDay}</a>` : ''}</nav>`;
    };
    return { L, T, u, NAME: pick(site, 'name', L), fmt, fmtDay, pic, grid, secHead, dayTitle, dateForm, dayPager, price: (p) => (p ? esc(p) : `<span class="ask">${T.askPrice}</span>`) };
  };

  // o.path is the page's site path without the language prefix, e.g. "/advertise/"
  function page(L, o) {
    const { T, u, NAME } = ctx(L);
    const tag = pick(site, 'tagline', L);
    const title = o.title ? `${o.title} | ${NAME}` : `${NAME}: ${tag}`;
    const desc = o.desc || T.defaultDesc(NAME, tag);
    // Marks the link for the current page (or, on an article, its section) for the active nav style
    const cur = (p) => (p === o.path || p === o.nav || (o.section && p === catPath(o.section)) ? ' aria-current="page"' : '');
    const catLinks = cats.map((c) => `<a href="${esc(u(catPath(c)))}"${cur(catPath(c))}>${esc(secName(c, 'name', L))}</a>`).join('');
    const primary = [['/epaper/', T.epaper], ['/advertise/', T.advertise], ['/subscribe/', T.subscribe], ['/old-news/', T.oldNews], ['/bulletin/', T.bulletin]].map(([p, t]) => `<a href="${u(p)}"${cur(p)}>${t}</a>`).join('');
    const toggle = `<a class="lang" href="${esc(url(T.switchTo, o.path))}" hreflang="${T.switchTo}" lang="${T.switchTo}" aria-label="${esc(T.switchAria)}">${icon('globe')}${T.switchLabel}</a>`;
    const search = (id) => `<form class="search" action="${u('/search/')}" role="search"><label class="sr" for="${id}">${T.search}</label><input id="${id}" name="q" type="search" minlength="3" placeholder="${T.searchPh}"><button aria-label="${T.search}">${icon('search')}</button></form>`;
    const alt = o.noindex ? '' : LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${esc(absUrl(l, o.path))}">`).join('') + `<link rel="alternate" hreflang="x-default" href="${esc(absUrl('en', o.path))}">`;
    return `<!doctype html>
<html lang="${L}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(absUrl(L, o.path))}">${alt}
${o.noindex ? '<meta name="robots" content="noindex,follow">' : ''}
<meta property="og:site_name" content="${esc(NAME)}"><meta property="og:locale" content="${T.ogLocale}">
<meta property="og:type" content="${o.type || 'website'}"><meta property="og:title" content="${esc(o.title || NAME)}">
<meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(absUrl(L, o.path))}">
<meta property="og:image" content="${esc(absAsset(o.image || 'logo.png'))}"><meta name="twitter:card" content="summary_large_image">
<link rel="alternate" type="application/rss+xml" title="${esc(NAME)}" href="${asset('rss.xml')}">
<link rel="icon" href="${asset('logo.png')}">
<link rel="stylesheet" href="${code('css/tokens.css')}"><link rel="stylesheet" href="${code('css/site.css')}">
<script src="${code('js/site.js')}" defer></script>${(o.scripts || []).map((s) => `<script src="${code(s)}" defer></script>`).join('')}
${o.ld ? jsonLd(o.ld) : ''}</head><body>
<a class="skip" href="#app">${T.skip}</a>
<div class="util"><div class="wrap"><span>${T.editorPub}: ${esc(pick(site, 'editor_publisher', L))}</span><span>RNI No. ${esc(site.rni_number)} · ${T.phone}: <a href="tel:${esc(site.phone)}">${esc(site.phone)}</a> ${toggle}</span></div></div>
<header class="hdr"><div class="wrap hdr-in">
<a class="brand" href="${u('/')}"><img class="logo" src="${asset('logo.png')}" alt="${esc(NAME)}" width="160" height="80"></a>
<nav class="primary" aria-label="${T.mainMenu}">${primary}</nav>
${search('q1')}
<a class="btn cta" href="${u('/epaper/')}">${icon('paper')}${T.todaysPaper}</a>
${toggle.replace('class="lang"', 'class="lang lang-m"')}
<details class="menu"><summary aria-label="${T.menu}"><span></span><span></span><span></span></summary>
<div class="menu-panel">${search('q2')}<nav aria-label="${T.mobileMenu}">${primary}${catLinks}</nav></div></details>
</div>
<nav class="catnav" aria-label="${T.sections}"><div class="wrap">${catLinks}</div></nav></header>
${brk.length ? `<div class="ticker"><div class="wrap"><b>${T.breaking}</b>${brk.map((b) => `<a href="${esc(u(artPath(b)))}">${esc(b.title)}</a>`).join('')}</div></div>` : ''}
<main id="app">${o.body}</main>
<footer class="foot"><div class="wrap foot-grid">
<div><img class="logo" src="${asset('logo.png')}" alt="${esc(NAME)}" width="120" height="60" loading="lazy"><p><b>${esc(NAME)}</b><br>${esc(tag)}, ${T.established} ${site.established}</p><p>RNI No. ${esc(site.rni_number)}</p></div>
<div><h3>${T.sections}</h3>${catLinks}</div>
<div><h3>${T.services}</h3><a href="${u('/epaper/')}">${T.epaper}</a><a href="${u('/advertise/')}">${T.advertiseWithUs}</a><a href="${u('/subscribe/')}">${T.printSub}</a><a href="${u('/old-news/')}">${T.oldNews}</a><a href="${u('/bulletin/')}">${T.bulletin}</a><a href="${asset('rss.xml')}">RSS</a></div>
<div><h3>${T.contact}</h3><p>${T.editorPub}: ${esc(pick(site, 'editor_publisher', L))}</p><p>${esc(pick(site, 'address', L))}</p><p>${T.phone}: <a href="tel:${esc(site.phone)}">${esc(site.phone)}</a></p></div>
</div><div class="wrap foot-bottom">© ${now.getFullYear()} ${esc(NAME)}. ${T.rights}</div></footer>
</body></html>`;
  }

  // Ads are chosen when the site is built; the hourly rebuild starts and ends them on their dates
  const liveAds = (slot) => ads.filter((a) => a.slot === slot && a.active !== false && (!a.start || a.start <= today) && (!a.end || a.end >= today));
  const adSlot = (T, slot) => {
    const l = liveAds(slot);
    if (!l.length) return '';
    const ad = l[Math.floor(Math.random() * l.length)];
    const img = `<img src="${esc(asset(ad.image))}" alt="${T.adLabel}" loading="lazy">`;
    return `<div class="ad"><small>${T.adLabel}</small>${ad.link ? `<a href="${esc(ad.link)}" rel="sponsored noopener">${img}</a>` : img}</div>`;
  };

  // Hero carousel: the top stories, then an e-paper slide. Without JS it is a swipeable scroll-snap strip.
  const hero = (c, stories, e) => {
    const { L, T, u, pic, fmtDay } = c;
    const slides = stories.map((a, i) => { const cat = secName(a.cat, 'name', L), H = i === 0 ? 'h1' : 'h2', h = esc(u(artPath(a))); return `<article class="slide">
<div class="slide-text">${cat ? `<span class="kicker">${esc(cat)}</span>` : ''}<${H}><a href="${h}">${esc(a.title)}</a></${H}>
${a.summary ? `<p>${esc(a.summary)}</p>` : ''}<a class="btn light" href="${h}" tabindex="-1">${T.readFull}</a></div>
<div class="slide-media">${a.image ? pic(a, '', i === 0) : `<div class="ph" aria-hidden="true">${icon('news', 'ic ic-xl')}</div>`}</div></article>`; });
    slides.push(`<article class="slide slide-promo">
<div class="slide-text"><span class="kicker">${T.epaper}</span><h2><a href="${u('/epaper/')}">${T.epSlideH}</a></h2>
<p>${esc(T.epSlideP(e && fmtDay(e.date)))}</p><a class="btn light" href="${u('/epaper/')}" tabindex="-1">${T.openEpaper}</a></div>
<div class="slide-media">${e && e.thumb ? `<img class="paper-thumb" src="${esc(asset(e.thumb))}" alt="" loading="lazy" width="400">` : `<div class="ph" aria-hidden="true">${icon('paper', 'ic ic-xl')}</div>`}</div></article>`);
    const n = slides.length;
    return `<section class="hero" aria-roledescription="carousel" aria-label="${T.carousel}"><div class="wrap">
<div class="hero-track" tabindex="0">${slides.map((s, i) => s.replace('<article class="slide', `<article aria-roledescription="slide" aria-label="${T.slide(i + 1, n)}" class="slide`)).join('')}</div>
<div class="hero-ctl" hidden><button class="round prev" aria-label="${T.prevSlide}">‹</button><div class="dots">${slides.map((_, i) => `<button aria-label="${T.goSlide(i + 1)}"></button>`).join('')}</div><button class="round next" aria-label="${T.nextSlide}">›</button><button class="round pause" aria-label="${T.pause}" data-pause="${T.pause}" data-play="${T.play}">❚❚</button></div>
</div></section>`;
  };

  const home = (L) => {
    const c = ctx(L), { T, u, NAME, grid, secHead, fmtDay, dayTitle } = c;
    const top = current.slice(0, 15);
    if (!top.length) return page(L, { path: '/', body: `<div class="wrap pad"><p>${T.noNewsYet}</p></div>` });
    const note = curDay === today ? '' : `<div class="wrap"><p class="note">${esc(T.notToday(fmtDay(curDay)))} <a href="${u('/old-news/')}">${T.oldNews}</a></p></div>`;
    // Lead story plus the next two stories that have photos go into the carousel
    const slides = [top[0], ...top.slice(1).filter((a) => a.image).slice(0, 2)];
    const rest = top.filter((a) => !slides.includes(a)).slice(0, 8);
    const e = lastEdition;
    const blocks = cats.map((cat) => ({ cat, items: currentIn(cat.slug).slice(0, 4) })).filter((b) => b.items.length);
    return page(L, { path: '/', image: top[0].image, body: `${note}${hero(c, slides, e)}
<section class="wrap pad">${values(T.homeValues)}</section>
<section class="wrap pad">${secHead(dayTitle, '/old-news/', T.oldNewsLink)}${rest.length ? grid(rest) : ''}</section>
${e ? `<section class="band band-alt"><div class="wrap feature">${e.thumb ? `<img class="paper-thumb" src="${esc(asset(e.thumb))}" alt="" loading="lazy" width="220">` : icon('paper', 'ic ic-xl')}
<div><span class="kicker">${T.epKicker}</span><h2>${esc(T.epH(fmtDay(e.date)))}</h2><p>${T.epP}</p><a class="btn" href="${u('/epaper/')}">${T.readEpaper}</a></div></div></section>` : ''}
${blocks.map((b) => `<section class="wrap pad">${secHead(secName(b.cat, 'name', L), catPath(b.cat))}${grid(b.items)}</section>`).join('')}
<section class="wrap pad"><div class="duo">
<a class="promo promo-brand" href="${u('/advertise/')}">${icon('ad', 'ic ic-lg')}<h2>${T.promoAdH}</h2><p>${T.promoAdP}</p><span class="btn light">${T.promoAdBtn}</span></a>
<a class="promo promo-gold" href="${u('/subscribe/')}">${icon('home', 'ic ic-lg')}<h2>${esc(T.promoSubH(NAME))}</h2><p>${T.promoSubP}</p><span class="btn">${T.promoSubBtn}</span></a>
</div></section>`,
      ld: { '@context': 'https://schema.org', '@type': 'NewsMediaOrganization', name: site.name_en, alternateName: site.name_te, url: absUrl('en', '/'), logo: absAsset('logo.png') } });
  };

  const article = (L, a) => {
    const { T, u, fmt, pic, grid, secHead } = ctx(L);
    const related = a.cat ? latestIn(a.cat.slug).filter((x) => x !== a).slice(0, 4) : [];
    const p = artPath(a), cat = secName(a.cat, 'name', L);
    return page(L, { title: a.title, desc: a.summary || plain(a.body), path: p, image: a.image, type: 'article', section: a.cat,
      body: `<article class="wrap pad article">${cat ? `<a class="kicker" href="${esc(u(catPath(a.cat)))}">${esc(cat)}</a>` : ''}<h1>${esc(a.title)}</h1>
${a.summary ? `<p class="standfirst">${esc(a.summary)}</p>` : ''}<p class="meta">${a.author ? `${esc(a.author)} · ` : ''}${fmt(a.date)}</p>${pic(a, 'cover', true)}<div class="article-body">${a.body}</div>${adSlot(T, 'inline')}</article>
${related.length ? `<section class="wrap pad">${secHead(T.moreNews, catPath(a.cat))}${grid(related)}</section>` : ''}`,
      ld: { '@context': 'https://schema.org', '@type': 'NewsArticle', headline: a.title, mainEntityOfPage: absUrl(L, p), datePublished: a.date.toISOString(),
        dateModified: a.updated.toISOString(), inLanguage: 'te', ...(a.image && { image: [absAsset(a.image)] }),
        author: { '@type': 'Person', name: a.author || site.editor_publisher_en },
        publisher: { '@type': 'Organization', name: site.name_en, logo: { '@type': 'ImageObject', url: absAsset('logo.png') } } } });
  };

  // A section's stories of the current day, 20 per page: /category/x/, /category/x/page/2/, ...
  const category = (L, c) => {
    const { T, u, grid, dayTitle } = ctx(L);
    const all = currentIn(c.slug), pages = Math.max(1, Math.ceil(all.length / PAGE)), h1 = secName(c, 'name', L);
    const at = (n) => catPath(c) + (n > 1 ? `page/${n}/` : '');
    return Array.from({ length: pages }, (_, i) => {
      const n = i + 1, items = all.slice(i * PAGE, n * PAGE);
      const pager = `<nav class="pager">${n > 1 ? `<a class="btn ghost" rel="prev" href="${esc(u(at(n - 1)))}">${T.prev}</a>` : '<span></span>'}${n < pages ? `<a class="btn ghost" rel="next" href="${esc(u(at(n + 1)))}">${T.next}</a>` : ''}</nav>`;
      return [at(n), page(L, { title: h1, path: at(n),
        body: `<div class="pagehead"><div class="wrap"><h1>${esc(h1)}</h1><p>${esc(dayTitle)}</p></div></div><div class="wrap pad">${items.length ? grid(items, 'h2') : `<p>${T.emptySection}</p>`}${pager}<p class="note"><a href="${u('/old-news/')}">${T.oldNewsLink}</a></p></div>` })];
    });
  };

  // Results come from /search-index.json in the browser (public/js/search.js); the strings it needs ride on data- attributes
  const searchPage = (L) => {
    const { T, u } = ctx(L);
    const names = Object.fromEntries(cats.map((c) => [c.slug, secName(c, 'name', L)]));
    return page(L, { title: T.search, path: '/search/', noindex: true, scripts: ['js/search.js'],
      body: `<div class="pagehead"><div class="wrap"><h1 id="search-h">${T.search}</h1></div></div>
<div class="wrap pad" id="search-results" data-index="${asset('search-index.json')}" data-article="${esc(u('/article/'))}" data-locale="${T.locale}" data-sections="${esc(JSON.stringify(names))}"
 data-min="${esc(T.searchMin)}" data-busy="${esc(T.searching)}" data-none="${esc(T.noResults)}" data-heading="${esc(T.searchH('%s'))}" data-title="${esc(`${T.searchH('%s')} | ${pick(site, 'name', L)}`)}">
<p class="search-msg">${T.searchMin}</p><noscript><p>${T.searchNoJs}</p></noscript><div class="grid"></div></div>` });
  };

  // An edition is a PDF (epaper.json) or a link to the desk app's e-paper reader (src/remote.js)
  const paperCards = (c, list) => { const { T, fmtDay } = c; return `<div class="grid">${list.map((x) => `<a class="card paper-card" href="${esc(asset(x.pdf || x.link))}" target="_blank" rel="noopener">${x.thumb ? `<img src="${esc(asset(x.thumb))}" alt="" loading="lazy" width="400">` : `<div class="ph" aria-hidden="true">${icon('paper', 'ic ic-xl')}</div>`}<div class="card-body"><span class="cat">${esc(fmtDay(x.date))}</span><h2>${esc(x.name || T.epaper)}</h2><span class="btn">${x.pdf ? T.readPdf : T.readEpaper}</span></div></a>`).join('')}</div>`; };
  const epaper = (L) => {
    const c = ctx(L), { T, u, fmtDay, dateForm } = c;
    const latest = editions.filter((x) => x.date === (lastEdition && lastEdition.date));
    const older = editions.slice(latest.length);
    return page(L, { title: T.epaper, path: '/epaper/',
      body: `<div class="pagehead"><div class="wrap"><h1>${T.epaper}</h1><p>${T.epIntro}</p></div></div>
<div class="wrap pad">${latest.length ? paperCards(c, latest) : `<p>${T.noEdition}</p>`}
${edDays.length ? `<h2>${T.epFind}</h2>${dateForm('/epaper/', edDays)}` : ''}
${older.length ? `<h2>${T.epArchive}</h2><ul class="archive">${older.map((x) => `<li><a href="${esc(u(`/epaper/${x.date}/`))}">${esc(fmtDay(x.date))}${x.name ? ` · ${esc(x.name)}` : ''}</a></li>`).join('')}</ul>` : ''}
</div>` });
  };
  // The bulletin's AI news reader (site.json "presenter"): studio pictures of one staff member at the news desk that differ
  // only in the mouth; they fill the player, stacked, and bulletin.js fades the half- and open-mouth ones in and out with
  // the voice (and now and then shows the eyes-shut one). Labelled as an AI news reader, because the voice and the movement are
  // made by the computer. Without a presenter the player shows the paper's logo.
  const presenter = (L) => {
    const pr = site.presenter;
    if (!pr || !pr.closed || !pr.open) return `<div class="bl-stage"><img src="${asset('logo.png')}" alt="" width="160" height="80"></div>`;
    const T = STR[L];
    const frames = ['closed', 'half', 'open', 'blink'].filter((k) => pr[k]);
    return `<figure class="bl-anchor" data-frames="${frames.join(' ')}"><span class="an-face">${frames.map((k) => `<img class="f-${k}" src="${esc(asset(pr[k]))}" alt="" width="1280" height="720">`).join('')}</span>
<figcaption><b>${T.aiReader}</b> ${esc(pick(pr, 'name', L))}</figcaption></figure>`;
  };

  // News bulletin: the day's stories in a video-style player (public/js/bulletin.js). The screen is the AI news reader at
  // the desk; each story is a headline strip over its lower edge (section, headline, link), and the caption under the
  // player is what the reader says. No story photos and no list below: the page is the player and the date filter.
  // Without JS the headline strips can be swiped. A story with an `audio` URL is played by the player; until the voice
  // reader exists, the player moves on after a reading time worked out from the caption.
  const bulletinPage = (L, d, path) => {
    const c = ctx(L), { T, u, fmtDay, dateForm, dayPager } = c;
    const items = bulletinOf(d), n = items.length, title = d === curDay && path === '/bulletin/' ? T.bulletin : T.bulletinOf(fmtDay(d));
    // The backend's script (what the voice reads, see backend/src/bulletin.js); before that, the summary or opening text
    const say = (a) => a.script || a.summary || plain(a.body, 280);
    const player = `<div class="player" role="region" aria-roledescription="${esc(T.blPlayer)}" aria-label="${esc(title)}">
<div class="screen">${presenter(L)}
<span class="bl-bug">${esc(T.bulletin)} · ${esc(fmtDay(d))}</span>
<div class="bl-track" tabindex="0">${items.map((a, i) => { const cat = secName(a.cat, 'name', L); return `<div class="bl-slide" id="bl-${i + 1}" data-say="${esc(say(a))}"${a.audio ? ` data-audio="${esc(a.audio)}"` : ''} role="group" aria-label="${esc(T.storyOf(i + 1, n))}">
${cat ? `<span class="kicker">${esc(cat)}</span>` : ''}<h2>${esc(a.title)}</h2><a href="${esc(u(artPath(a)))}">${T.readFull}</a></div>`; }).join('')}</div>
<span class="bl-big-at"><button class="bl-big" hidden aria-label="${esc(T.playBulletin)}">${icon('play', 'ic ic-lg')}</button></span>
</div>
<div class="bl-ctl" hidden>
<div class="bl-bar" role="progressbar" aria-label="${esc(T.blProgress)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div>
<button class="round bl-prev" aria-label="${esc(T.prevStory)}">${icon('prev')}</button>
<button class="round bl-play" aria-label="${esc(T.play)}" data-play="${esc(T.play)}" data-pause="${esc(T.pause)}">${icon('play')}</button>
<button class="round bl-next" aria-label="${esc(T.nextStory)}">${icon('next')}</button>
<button class="btn ghost bl-speed" aria-label="${esc(T.speed)}">1×</button>
<button class="btn ghost bl-cc" aria-pressed="true">${icon('cc')}${T.captions}</button>
<span class="bl-count" aria-live="polite" data-of="${esc(T.storyOf('%i', '%n'))}">${esc(T.storyOf(1, n))}</span>
</div>
<p class="bl-say" aria-live="polite" hidden></p>
</div>`;
    return page(L, { title, path, nav: '/bulletin/', noindex: !n, scripts: n ? ['js/bulletin.js'] : [],
      body: `<div class="pagehead"><div class="wrap"><h1>${esc(title)}</h1></div></div>
<div class="wrap pad">${n ? `<div class="bulletin" data-replay="${esc(T.replay)}">${player}
${items.some((a) => a.audio) ? '' : `<p class="note">${T.voiceSoon}</p>`}<noscript><p class="note">${T.bulletinNoJs}</p></noscript></div>` : `<p>${T.noBulletin}</p>`}
${dayPager('/bulletin/', newsDays, d)}<h2>${T.pickDate}</h2>${dateForm('/bulletin/', newsDays, d)}</div>` });
  };

  // One date's editions: /epaper/2026-11-27/
  const epaperDay = (L, d) => {
    const c = ctx(L), { T, fmtDay, dateForm, dayPager } = c;
    const list = editions.filter((x) => x.date === d), h1 = T.epH(fmtDay(d));
    return page(L, { title: h1, path: `/epaper/${d}/`, nav: '/epaper/', noindex: !list.length,
      body: `<div class="pagehead"><div class="wrap"><h1>${esc(h1)}</h1></div></div>
<div class="wrap pad">${list.length ? paperCards(c, list) : `<p>${T.noEditionOn}</p>`}${dayPager('/epaper/', edDays, d)}<h2>${T.epFind}</h2>${dateForm('/epaper/', edDays, d)}</div>` });
  };

  // Old news: a date filter and the earlier days that have news
  const oldNews = (L) => {
    const { T, u, fmtDay, dateForm } = ctx(L);
    const days = newsDays.filter((d) => d !== curDay);
    return page(L, { title: T.oldNews, path: '/old-news/',
      body: `<div class="pagehead"><div class="wrap"><h1>${T.oldNews}</h1><p>${T.oldIntro}</p></div></div>
<div class="wrap pad">${dateForm('/old-news/', newsDays)}
<h2>${T.earlierDays}</h2>${days.length ? `<ul class="archive">${days.map((d) => `<li><a href="${esc(u(`/old-news/${d}/`))}">${esc(fmtDay(d))} · ${T.stories(byDay.get(d).length)}</a></li>`).join('')}</ul>` : `<p>${T.noOldNews}</p>`}</div>` });
  };
  // One day's news, every section: /old-news/2026-11-15/
  const oldNewsDay = (L, d) => {
    const { T, fmtDay, grid, dateForm, dayPager } = ctx(L);
    const list = byDay.get(d) || [], h1 = T.newsOn(fmtDay(d));
    return page(L, { title: h1, path: `/old-news/${d}/`, nav: '/old-news/', noindex: !list.length,
      body: `<div class="pagehead"><div class="wrap"><h1>${esc(h1)}</h1></div></div>
<div class="wrap pad">${list.length ? grid(list, 'h2') : `<p>${T.noNewsOn}</p>`}${dayPager('/old-news/', newsDays, d)}<h2>${T.pickDate}</h2>${dateForm('/old-news/', newsDays, d)}</div>` });
  };

  // Enquiry form → WhatsApp. site.js writes every filled-in field into the hidden "text" field before the form opens
  // wa.me; without JS the chat still opens with the form's title. The fields have no name, so only "text" is sent.
  const enquiryForm = (c, kind, options, param, title) => {
    const { L, T } = c;
    return `<section class="band band-alt" id="enquiry"><div class="wrap enq">
<div><h2>${title}</h2><p>${T.enqP}</p>
<p class="callout">${icon('phone')}${T.callDirect} <a href="tel:${esc(site.phone)}">${esc(site.phone)}</a></p></div>
<form class="card-form wa-form" method="get" action="https://wa.me/${waNum}" target="_blank" rel="noopener"><input type="hidden" name="text" value="${esc(title)}">
<label for="f-name">${T.name}</label><input id="f-name" required maxlength="100" autocomplete="name">
<label for="f-opt">${kind === 'advertise' ? T.adSize : T.plan}</label><select id="f-opt" data-param="${param}">${options.map((x) => `<option value="${esc(x.key)}">${esc(pick(x, 'name', L))}</option>`).join('')}</select>
<label for="f-place">${kind === 'advertise' ? T.business : T.place}</label><input id="f-place" maxlength="200" ${kind === 'subscription' ? 'required' : ''}>
<label for="f-msg">${T.message}</label><textarea id="f-msg" rows="3" maxlength="2000"></textarea>
<div class="actions"><button>${icon('chat')}${T.sendWa}</button></div></form></div></section>`;
  };

  const advertise = (L) => {
    const c = ctx(L), { T, u, NAME, secHead, price } = c;
    const sizes = site.advertise.sizes;
    return page(L, { title: T.adTitle, path: '/advertise/', desc: T.adDesc(NAME),
      body: `<section class="pagehead big"><div class="wrap"><span class="kicker">${T.adKicker}</span><h1>${esc(T.adH(NAME))}</h1>
<p>${T.adP}</p>
<div class="actions"><a class="btn" href="#enquiry">${T.send}</a><a class="btn ghost" href="tel:${esc(site.phone)}">${icon('phone')}${T.callUs}</a></div></div></section>
<section class="wrap pad">${values(T.adValues)}</section>
<section class="wrap pad">${secHead(T.chooseSize)}<div class="grid">${sizes.map((s) => `<article class="card size-card">
<div class="mock${s.key === 'web' ? ' mock-web' : ''}" aria-hidden="true"><span style="width:${+s.w}%;height:${+s.h}%"></span></div>
<div class="card-body"><h3>${esc(pick(s, 'name', L))}</h3><p>${esc(pick(s, 'desc', L))}</p><p class="price">${price(s.price)}</p><a class="btn" href="${esc(u('/advertise/'))}?size=${esc(s.key)}#enquiry">${T.pickSize}</a></div></article>`).join('')}</div></section>
${enquiryForm(c, 'advertise', sizes, 'size', T.adEnqH)}` });
  };

  const subscribe = (L) => {
    const c = ctx(L), { T, u, NAME, secHead, price } = c;
    const plans = site.subscription.plans;
    return page(L, { title: T.subTitle, path: '/subscribe/', desc: T.subDesc(NAME),
      body: `<section class="pagehead big"><div class="wrap"><span class="kicker">${T.subKicker}</span><h1>${esc(T.subH(NAME))}</h1>
<p>${T.subP}</p>
<div class="actions"><a class="btn" href="#enquiry">${T.askSub}</a><a class="btn ghost" href="${u('/epaper/')}">${T.seeEpaper}</a></div></div></section>
<section class="wrap pad">${values(T.subValues)}</section>
<section class="wrap pad">${secHead(T.choosePlan)}<div class="grid grid-3">${plans.map((p) => `<article class="card plan-card"><div class="card-body">
<h3>${esc(pick(p, 'name', L))}</h3><p class="price">${price(p.price)}</p><p>${esc(pick(p, 'desc', L))}</p><a class="btn" href="${esc(u('/subscribe/'))}?plan=${esc(p.key)}#enquiry">${T.pickPlan}</a></div></article>`).join('')}</div></section>
${enquiryForm(c, 'subscription', plans, 'plan', T.subEnqH)}` });
  };

  // GitHub Pages serves 404.html for any missing address. It can't tell the language, so it is English.
  const notFound = () => {
    const { T, u } = ctx('en');
    return page('en', { title: T.notFoundT, noindex: true, path: '/', body: `<div class="wrap pad"><h1>${T.notFoundT}</h1><p>${T.notFoundP} <a href="${u('/')}">${T.goHome}</a>.</p></div>` });
  };

  // ---- every page, rendered when asked for ----
  const out = new Map();
  const put = (L, p, fn) => out.set(fileOf((L === 'te' ? '/te' : '') + p), fn);
  for (const L of LANGS) {
    put(L, '/', () => home(L));
    for (const a of articles) put(L, artPath(a), () => article(L, a));
    for (const c of cats) {
      // A section's pages are rendered together; the first request renders and keeps them
      let pages;
      const all = () => (pages = pages || new Map(category(L, c)));
      const n = Math.max(1, Math.ceil(currentIn(c.slug).length / PAGE));
      for (let i = 1; i <= n; i++) { const at = catPath(c) + (i > 1 ? `page/${i}/` : ''); put(L, at, () => all().get(at)); }
    }
    put(L, '/search/', () => searchPage(L));
    put(L, '/epaper/', () => epaper(L));
    for (const d of edDays) put(L, `/epaper/${d}/`, () => epaperDay(L, d));
    put(L, '/old-news/', () => oldNews(L));
    for (const d of newsDays) put(L, `/old-news/${d}/`, () => oldNewsDay(L, d));
    put(L, '/bulletin/', () => bulletinPage(L, curDay, '/bulletin/'));
    for (const d of newsDays) put(L, `/bulletin/${d}/`, () => bulletinPage(L, d, `/bulletin/${d}/`));
    put(L, '/advertise/', () => advertise(L));
    put(L, '/subscribe/', () => subscribe(L));
  }
  out.set('404.html', () => notFound());

  // Search index: newest first, the text to match is lower-cased once here
  out.set('search-index.json', () => JSON.stringify(articles.slice(0, 2000).map((a) => ({
    u: encodeURIComponent(a.slug) + '/', t: a.title, c: a.cat ? a.cat.slug : '', d: a.date.toISOString(), i: a.image ? asset(a.image) : '',
    x: `${a.title} ${a.summary} ${plain(a.body, 5000)}`.toLowerCase(),
  }))));

  // ---- SEO feeds (language independent) ----
  const xml = (body) => '<?xml version="1.0" encoding="UTF-8"?>\n' + body;
  out.set('robots.txt', () => `User-agent: *\nAllow: /\nSitemap: ${absAsset('sitemap.xml')}\nSitemap: ${absAsset('news-sitemap.xml')}\n`);
  const pages = ['/', '/old-news/', '/bulletin/', '/epaper/', '/advertise/', '/subscribe/', ...cats.map(catPath), ...newsDays.map((d) => `/old-news/${d}/`), ...edDays.map((d) => `/epaper/${d}/`)];
  const urls = LANGS.flatMap((L) => [...pages.map((p) => ({ p: absUrl(L, p) })), ...articles.slice(0, 5000).map((a) => ({ p: absUrl(L, artPath(a)), m: a.updated }))]);
  out.set('sitemap.xml', () => xml(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((x) => `<url><loc>${esc(x.p)}</loc>${x.m ? `<lastmod>${x.m.toISOString()}</lastmod>` : ''}</url>`).join('')}</urlset>`));
  const recent = articles.filter((a) => now - a.date <= 2 * 864e5).slice(0, 1000);
  out.set('news-sitemap.xml', () => xml(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${recent.map((a) => `<url><loc>${esc(absUrl('en', artPath(a)))}</loc><news:news><news:publication><news:name>${esc(site.name_en)}</news:name><news:language>te</news:language></news:publication><news:publication_date>${a.date.toISOString()}</news:publication_date><news:title>${esc(a.title)}</news:title></news:news></url>`).join('')}</urlset>`));
  out.set('rss.xml', () => xml(`<rss version="2.0"><channel><title>${esc(site.name_te)}</title><link>${esc(absUrl('en', '/'))}</link><description>${esc(site.tagline_te)}</description><language>te</language>${articles.slice(0, 30).map((a) => `<item><title>${esc(a.title)}</title><link>${esc(absUrl('en', artPath(a)))}</link><guid>${esc(absUrl('en', artPath(a)))}</guid><pubDate>${a.date.toUTCString()}</pubDate><description>${esc(a.summary)}</description></item>`).join('')}</channel></rss>`));
  // A day page for a date with no news or edition (the server renders these on request; the static build has none)
  const dayPage = (L, kind, d) => (!isDay(d) ? null : kind === 'epaper' ? epaperDay(L, d) : kind === 'bulletin' ? bulletinPage(L, d, `/bulletin/${d}/`) : oldNewsDay(L, d));
  return { routes: out, article: (L, a) => article(L, a), dayPage, artFile: (L, a) => fileOf((L === 'te' ? '/te' : '') + artPath(a)) };
}

// Static build: every page as text
const renderSite = (data) => new Map([...createSite(data).routes].map(([f, fn]) => [f, fn()]));

module.exports = { createSite, renderSite };
