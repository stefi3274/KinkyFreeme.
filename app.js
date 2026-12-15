/* ============================================================
   KINKY, FREE ME — Shared JavaScript (Supabase backend)
   Created by SteFi Services · stefiservices.com
   ============================================================ */

// ── Supabase client ──────────────────────────────────────
const _sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON);

// ── Helpers ──────────────────────────────────────────────
const KFM = {
  isSubscribed() { return localStorage.getItem('kfm_member') === 'true'; },
  setSubscribed(){ localStorage.setItem('kfm_member', 'true'); },
  ageVerified()  { return sessionStorage.getItem('kfm_age') === 'ok'; },
  setAge()       { sessionStorage.setItem('kfm_age', 'ok'); },

  // Single source of truth for categories. Key 'bdsm' is kept internally (existing posts) but shown as "Kink".
  CATS: [
    { key:'self-discovery', label:'Self-Discovery', color:'#3f7d6e', desc:'Understanding who you are beyond what you were told to be.' },
    { key:'self-led',       label:'Self-led',       color:'#c2557a', desc:'Leading your own desire, pace and boundaries.' },
    { key:'submission',     label:'Submission',     color:'#7a5aa6', desc:'The radical freedom found in conscious surrender.' },
    { key:'bdsm',           label:'Kink',           color:'#a63a4a', desc:'Exploring power, pleasure, and consent with intention.' }
  ],
  // Photo entrance styles. Neighbouring articles always get a different one.
  REVEALS: ['curtain','iris','focus','rise','diagonal','tilt','pan','develop'],
  revealStyle(id) { const n = parseInt(id, 10) || 0; return this.REVEALS[((n * 3) + 1) % this.REVEALS.length]; },
  cat(tag)      { return this.CATS.find(c => c.key === tag); },
  tagLabel(tag) { const c = this.cat(tag); return c ? c.label : tag; },
  tagColor(tag) { const c = this.cat(tag); return c ? c.color : '#b05470'; },
  // Small thumbnail (created at upload) for cards; saves Supabase bandwidth. Falls back to the original.
  thumb(url) { return (url && /\/uploads\/[^/]+\.jpg$/i.test(url)) ? url.replace(/\.jpg$/i, '_t.jpg') : url; },
  catImg(tag)   { return `<img class="cat-img" src="cat-${tag}.jpg" alt="">`; },
  slugify(text) {
    return (text || '')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .substring(0, 60);
  },
  formatDate(iso) {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString('en-US', { year:'numeric', month:'long', day:'numeric' });
  },

  // Turn any raw URL in a line of text into a clickable pill-style link.
  // Recognizes YouTube, Instagram, TikTok and X/Twitter for a friendlier label.
  linkify(text) {
    const urlRegex = /(https?:\/\/[^\s<]+)/gi;
    return (text || '').replace(urlRegex, (raw) => {
      const url = raw.replace(/[)\]'".,!?]+$/, ''); // strip trailing punctuation
      let icon = '🔗', label, cls = 'post-link';
      if (/(?:youtube\.com|youtu\.be)/i.test(url))      { icon = '▶'; label = 'Watch on YouTube';   cls += ' post-link-youtube'; }
      else if (/instagram\.com/i.test(url))             { icon = '📷'; label = 'View on Instagram'; cls += ' post-link-instagram'; }
      else if (/tiktok\.com/i.test(url))                { icon = '🎵'; label = 'Watch on TikTok';   cls += ' post-link-tiktok'; }
      else if (/(?:twitter\.com|x\.com)/i.test(url))    { icon = '𝕏'; label = 'View on X';          cls += ' post-link-x'; }
      else {
        label = url.replace(/^https?:\/\//,'').replace(/\/$/,'');
        if (label.length > 46) label = label.slice(0,46) + '…';
      }
      return `<a href="${url}" target="_blank" rel="noopener noreferrer" class="${cls}">${icon} ${label}</a>`;
    });
  }
};

// ── Toast ────────────────────────────────────────────────
function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3000);
}

// ── Age gate ─────────────────────────────────────────────
function initAgeGate() {
  const gate = document.getElementById('age-gate');
  if (!gate) return;
  if (KFM.ageVerified()) { gate.style.display = 'none'; return; }
  gate.style.display = 'flex';
}
function ageConfirm() {
  KFM.setAge();
  const gate = document.getElementById('age-gate');
  if (gate) { gate.style.opacity='0'; gate.style.transition='opacity 0.4s'; setTimeout(()=>gate.style.display='none',400); }
}
function ageLeave() { window.location.href = 'https://www.google.com'; }

// ── Newsletter subscribe ─────────────────────────────────
async function subscribe(inputId, successId) {
  const el    = document.getElementById(inputId);
  const email = el ? el.value.trim() : '';
  if (!email || !email.includes('@')) { showToast('Please enter a valid email.'); return; }

  const { error } = await _sb.from('subscribers').insert({ email, source: 'site' });
  if (error) {
    if (error.code === '23505') { showToast("You're already in the circle ✦"); return; }
    showToast('Something went wrong. Try again.'); return;
  }
  KFM.setSubscribed();
  const form = el.closest('.newsletter-row');
  if (form) form.style.display = 'none';
  const ok = document.getElementById(successId);
  if (ok) ok.style.display = 'block';
  showToast('Welcome to the Inner Circle ✦');
}

// ── Build blog card HTML ─────────────────────────────────
function readingTime(body) {
  const words = (body || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}
function buildCard(post) {
  const label = KFM.tagLabel(post.tag);
  const img   = post.photo_url
    ? `<img src="${KFM.thumb(post.photo_url)}" alt="${post.title}" loading="lazy" onerror="this.onerror=null;this.src='${post.photo_url}'">`
    : `<div class="card-img-placeholder">${label[0]}</div>`;
  const excerpt = (post.body || '').replace(/\n/g,' ').substring(0,160) + '…';
  return `
    <article class="blog-card anim-reveal" data-reveal="${KFM.revealStyle(post.id)}" style="--cat:${KFM.tagColor(post.tag)}" onclick="openPost(${post.id}, '${KFM.slugify(post.title)}')">
      <div class="blog-card-img">${img}</div>
      <div class="blog-card-body">
        <div class="card-tag">${label}</div>
        <h2 class="card-title">${post.title}</h2>
        <p class="card-excerpt">${excerpt}</p>
        <div class="card-meta">
          <span>${KFM.formatDate(post.created_at)} · ${readingTime(post.body)} min read</span>
          ${post.premium === 'yes' ? '<span class="premium-badge">Members</span>' : ''}
        </div>
      </div>
    </article>`;
}

// ── Scroll reveal for cards (dynamism) ────────────────────
function initScrollReveal() {
  const els = document.querySelectorAll('.anim-reveal:not(.revealed)');
  if (!els.length) return;
  const io = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add('revealed');
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.1 });
  els.forEach(el => io.observe(el));
}

// ── Open post ────────────────────────────────────────────
function openPost(id, slug) {
  window.location.href = 'post.html?id=' + id + (slug ? '&slug=' + slug : '');
}

// ── Active nav link ──────────────────────────────────────
function markActiveNav() {
  const page = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-link').forEach(a => {
    if (a.getAttribute('href') === page) a.classList.add('active');
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  initAgeGate();
  markActiveNav();
  KFM_Season.apply(KFM_Season.cached());   // instant, from cache (no flash)
  await loadPublicDesign();
});

// ── Load design from Supabase for public pages ───────────
const PUB_THEMES = {
  d1: {'--bg':'#0e0a0f','--bg2':'#160f18','--bg3':'#1e1422','--surface':'#1a1020','--accent':'#c4748a','--accent2':'#e0a0b4','--accent-lt':'#2a1428','--text':'#f0e8ec','--text-mid':'#c0a0b0','--text-muted':'#806070','--border':'rgba(196,116,138,0.18)','--shadow':'rgba(196,116,138,0.10)','--glow':'rgba(196,116,138,0.12)'},
  d2: {'--bg':'#0d0d0d','--bg2':'#141414','--bg3':'#1a1a1a','--surface':'#1f1f1f','--accent':'#d4af6e','--accent2':'#e8cfa0','--accent-lt':'#2a2318','--text':'#f0ead8','--text-mid':'#b8a880','--text-muted':'#7a6a50','--border':'rgba(212,175,110,0.18)','--shadow':'rgba(212,175,110,0.10)','--glow':'rgba(212,175,110,0.12)'},
  d3: {'--bg':'#0a0810','--bg2':'#100c18','--bg3':'#181020','--surface':'#140e1c','--accent':'#9b7fd4','--accent2':'#c0a8e8','--accent-lt':'#1e1430','--text':'#ede8f8','--text-mid':'#b0a0d8','--text-muted':'#706090','--border':'rgba(155,127,212,0.18)','--shadow':'rgba(155,127,212,0.10)','--glow':'rgba(155,127,212,0.12)'},
  d4: {'--bg':'#0f0808','--bg2':'#180e0e','--bg3':'#201414','--surface':'#1c1010','--accent':'#c45050','--accent2':'#e08080','--accent-lt':'#2a1010','--text':'#f5eaea','--text-mid':'#c09090','--text-muted':'#806060','--border':'rgba(196,80,80,0.18)','--shadow':'rgba(196,80,80,0.10)','--glow':'rgba(196,80,80,0.12)'},
  d5: {'--bg':'#080c10','--bg2':'#0e1418','--bg3':'#141c22','--surface':'#101820','--accent':'#5090c0','--accent2':'#80b8e0','--accent-lt':'#101e2a','--text':'#e8f0f8','--text-mid':'#90b0d0','--text-muted':'#507090','--border':'rgba(80,144,192,0.18)','--shadow':'rgba(80,144,192,0.10)','--glow':'rgba(80,144,192,0.12)'},
  d6: {'--bg':'#080f0a','--bg2':'#0e180f','--bg3':'#142016','--surface':'#101c12','--accent':'#50a870','--accent2':'#80c898','--accent-lt':'#101e14','--text':'#e8f5ec','--text-mid':'#90c0a0','--text-muted':'#507860','--border':'rgba(80,168,112,0.18)','--shadow':'rgba(80,168,112,0.10)','--glow':'rgba(80,168,112,0.12)'},
  d7: {'--bg':'#0f0a06','--bg2':'#18120a','--bg3':'#201a10','--surface':'#1c140c','--accent':'#c87840','--accent2':'#e0a870','--accent-lt':'#2a180a','--text':'#f5ede0','--text-mid':'#c0a070','--text-muted':'#806040','--border':'rgba(200,120,64,0.18)','--shadow':'rgba(200,120,64,0.10)','--glow':'rgba(200,120,64,0.12)'},
  l1: {'--bg':'#fdf8f5','--bg2':'#f7f0ea','--bg3':'#f0e6dd','--surface':'#ffffff','--accent':'#b05470','--accent2':'#d4849a','--accent-lt':'#f4dde4','--text':'#2a1a22','--text-mid':'#6a4a56','--text-muted':'#a07888','--border':'rgba(176,84,112,0.14)','--shadow':'rgba(176,84,112,0.08)','--glow':'rgba(176,84,112,0.10)'},
  l2: {'--bg':'#fdf8ee','--bg2':'#f7f0e0','--bg3':'#efe5cc','--surface':'#ffffff','--accent':'#b08040','--accent2':'#d0a870','--accent-lt':'#f5e8cc','--text':'#2a2010','--text-mid':'#6a5030','--text-muted':'#a08050','--border':'rgba(176,128,64,0.14)','--shadow':'rgba(176,128,64,0.08)','--glow':'rgba(176,128,64,0.10)'},
  l3: {'--bg':'#fff3f5','--bg2':'#ffe8ed','--bg3':'#ffd8e0','--surface':'#ffffff','--accent':'#d45070','--accent2':'#e890a8','--accent-lt':'#fde0e8','--text':'#3a1020','--text-mid':'#7a3048','--text-muted':'#b07088','--border':'rgba(212,80,112,0.15)','--shadow':'rgba(212,80,112,0.08)','--glow':'rgba(212,80,112,0.10)'},
  l4: {'--bg':'#f8f5ff','--bg2':'#f0ebff','--bg3':'#e4dcff','--surface':'#ffffff','--accent':'#8060c0','--accent2':'#a888e0','--accent-lt':'#ede0ff','--text':'#180a30','--text-mid':'#503880','--text-muted':'#8870b0','--border':'rgba(128,96,192,0.15)','--shadow':'rgba(128,96,192,0.08)','--glow':'rgba(128,96,192,0.10)'},
  l5: {'--bg':'#f0f5fa','--bg2':'#e4eef6','--bg3':'#d4e4f0','--surface':'#ffffff','--accent':'#3070a0','--accent2':'#6098c8','--accent-lt':'#d8eaf8','--text':'#081828','--text-mid':'#305070','--text-muted':'#6088a8','--border':'rgba(48,112,160,0.14)','--shadow':'rgba(48,112,160,0.08)','--glow':'rgba(48,112,160,0.10)'},
  l6: {'--bg':'#f4f7f4','--bg2':'#eaf0ea','--bg3':'#dde8dd','--surface':'#ffffff','--accent':'#4a7a5a','--accent2':'#78a888','--accent-lt':'#ddeedd','--text':'#101e12','--text-mid':'#2e5038','--text-muted':'#608070','--border':'rgba(74,122,90,0.15)','--shadow':'rgba(74,122,90,0.08)','--glow':'rgba(74,122,90,0.10)'},
  l7: {'--bg':'#faf4ee','--bg2':'#f3e8dc','--bg3':'#ead8c4','--surface':'#ffffff','--accent':'#a05a3a','--accent2':'#c88860','--accent-lt':'#f5e0cc','--text':'#281408','--text-mid':'#603820','--text-muted':'#a07050','--border':'rgba(160,90,58,0.14)','--shadow':'rgba(160,90,58,0.08)','--glow':'rgba(160,90,58,0.10)'},
};
const PUB_FONTS = {
  cormorant:   "'Cormorant Garamond', serif",
  playfair:    "'Playfair Display', serif",
  bodoni:      "'Bodoni Moda', serif",
  lora:        "'Lora', serif",
  baskerville: "'Libre Baskerville', serif",
  dm_serif:    "'DM Serif Display', serif",
  jost:        "'Jost', sans-serif",
  raleway:     "'Raleway', sans-serif"
};

async function loadPublicDesign() {
  try {
    const { data } = await _sb.from('settings').select('*').eq('id',1).single();
    if (!data) return;
    const vars = {};
    if (data.theme && PUB_THEMES[data.theme]) Object.assign(vars, PUB_THEMES[data.theme]);
    if (data.font && PUB_FONTS[data.font]) vars['--font-display'] = PUB_FONTS[data.font];
    if (data.font_size) vars['--font-size-base'] = data.font_size + 'px';
    Object.entries(vars).forEach(([k,v]) => document.documentElement.style.setProperty(k,v));
    try { localStorage.setItem('kfm_theme_cache', JSON.stringify(vars)); } catch(e) {}
    KFM_Season.save({ mode: data.season_mode || 'auto', fx: data.season_fx !== false });
    KFM_Season.apply(KFM_Season.cached());
  } catch(e) { /* fail silently */ }
}


// ══ SEASONS ═════════════════════════════════════════════════
// Detects the season (or a special occasion) from today's date and adds a small
// glyph next to the logo, a soft halo and a few gently drifting particles.
// Admin can set: auto | off | spring | summer | autumn | winter | valentine | halloween | christmas
const KFM_Season = {
  LIST: {
    spring:    { label:'Spring',        glyph:'✿', color:'#e58fb0', fx:'petal'  },
    summer:    { label:'Summer',        glyph:'☀', color:'#f0b429', fx:'sun'    },
    autumn:    { label:'Autumn',        glyph:'❦', color:'#d9792b', fx:'leaf'   },
    winter:    { label:'Winter',        glyph:'❄', color:'#7fb6e6', fx:'snow'   },
    valentine: { label:'Valentine',     glyph:'♥', color:'#e0426b', fx:'heart'  },
    halloween: { label:'Halloween',     glyph:'☾', color:'#f07b1d', fx:'ember'  },
    christmas: { label:'Christmas',     glyph:'✦', color:'#d4af6e', fx:'snow'   }
  },
  // Northern hemisphere calendar. Occasions win over seasons.
  auto(d) {
    d = d || new Date();
    const m = d.getMonth() + 1, day = d.getDate(), md = m * 100 + day;
    if (md >= 201 && md <= 214)  return 'valentine';
    if (md >= 1020 && md <= 1031) return 'halloween';
    if (md >= 1210 && md <= 1226) return 'christmas';
    if (md >= 320 && md <= 620)  return 'spring';
    if (md >= 621 && md <= 922)  return 'summer';
    if (md >= 923 && md <= 1220) return 'autumn';
    return 'winter';
  },
  cached() {
    try { return JSON.parse(localStorage.getItem('kfm_season') || 'null') || { mode:'auto', fx:true }; }
    catch(e) { return { mode:'auto', fx:true }; }
  },
  save(cfg) { try { localStorage.setItem('kfm_season', JSON.stringify(cfg)); } catch(e) {} },
  resolve(cfg) {
    cfg = cfg || this.cached();
    if (cfg.mode === 'off') return null;
    return this.LIST[cfg.mode] ? cfg.mode : this.auto();
  },
  clear() {
    document.querySelectorAll('.season-badge, #season-particles').forEach(n => n.remove());
    document.documentElement.removeAttribute('data-season');
    document.documentElement.style.removeProperty('--season');
  },
  apply(cfg) {
    this.clear();
    const key = this.resolve(cfg);
    if (!key) return;
    const S = this.LIST[key];
    const root = document.documentElement;
    root.setAttribute('data-season', key);
    root.style.setProperty('--season', S.color);

    // badge next to the logo
    const logo = document.querySelector('.nav-logo');
    if (logo) {
      const b = document.createElement('span');
      b.className = 'season-badge';
      b.title = S.label;
      b.setAttribute('aria-label', S.label);
      b.textContent = S.glyph;
      logo.appendChild(b);
    }

    // drifting particles (skipped for reduced motion, admin, or when switched off)
    const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isAdmin = /admin/i.test(location.pathname);
    if (calm || isAdmin || (cfg && cfg.fx === false)) return;
    const reading = /post/i.test(location.pathname);
    const small = window.innerWidth < 700;
    const n = reading ? 6 : (small ? 9 : 16);
    const box = document.createElement('div');
    box.id = 'season-particles';
    box.setAttribute('aria-hidden', 'true');
    box.dataset.fx = S.fx;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i');
      const r = Math.random;
      p.style.setProperty('--x',  (r() * 100).toFixed(1) + 'vw');
      p.style.setProperty('--s',  (0.6 + r() * 0.9).toFixed(2));
      p.style.setProperty('--d',  (11 + r() * 12).toFixed(1) + 's');
      p.style.setProperty('--dl', (-r() * 20).toFixed(1) + 's');
      p.style.setProperty('--dr', ((r() - 0.5) * 140).toFixed(0) + 'px');
      p.style.setProperty('--rt', (180 + r() * 360).toFixed(0) + 'deg');
      if (S.fx === 'heart') p.textContent = '♥';
      box.appendChild(p);
    }
    document.body.appendChild(box);
  }
};


// ══ CARD HALO ══════════════════════════════════════════════
// The light on a card follows the pointer (or the finger).
(function () {
  let raf = 0, card = null, x = 0, y = 0;
  function paint() {
    raf = 0;
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', (x - r.left) + 'px');
    card.style.setProperty('--my', (y - r.top) + 'px');
  }
  function track(e) {
    const el = e.target.closest && e.target.closest('.blog-card, .category-card');
    if (!el) return;
    card = el; x = e.clientX; y = e.clientY;
    if (!raf) raf = requestAnimationFrame(paint);
  }
  document.addEventListener('pointermove', track, { passive: true });
  document.addEventListener('pointerdown', track, { passive: true });
})();


// ══ PHOTO PARALLAX ═════════════════════════════════════════
// Photos drift slightly against the scroll, which gives depth. Only cards on screen are updated.
(function () {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let raf = 0;
  function update() {
    raf = 0;
    const vh = window.innerHeight;
    document.querySelectorAll('.blog-card.revealed .blog-card-img').forEach(box => {
      const r = box.getBoundingClientRect();
      if (r.bottom < -50 || r.top > vh + 50) return;
      const p = (r.top + r.height / 2 - vh / 2) / vh;          // -1 .. 1
      box.style.setProperty('--py', (p * -14).toFixed(1) + 'px');
    });
  }
  function tick() { if (!raf) raf = requestAnimationFrame(update); }
  window.addEventListener('scroll', tick, { passive: true });
  window.addEventListener('resize', tick, { passive: true });
  setInterval(tick, 700);   // picks up cards revealed after a category change
})();
