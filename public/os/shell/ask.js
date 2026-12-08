// ask.js — "Ask about Dhruv" chat body, mounted inside the glass card (ask-pill.js) and dhruvOS's notepad.
// POSTs to /api/ask (see docs/ASK.md). No keys here: the server holds them.
// mountAsk(el) fills `el` with a thread, suggested chips and an input; returns { input, ask(q), reset(), started() }.
// Suggestions rotate through a pool and skip what was already asked.
export const PROMPTS = ['Why should we hire Dhruv?', 'Strongest project for backend work?', 'Summarise his experience', 'Compare FocusLock and Blackout',
  'What did he build at Blink?', 'Has he won any hackathons?', 'What is he looking for next?', 'How was this website built?', 'Which project shows his AI work best?', 'What are his strongest skills?'];
const INK = '#f6f4ee', MUTE = 'rgba(246,244,238,.82)', LINE = 'rgba(255,255,255,.22)';
let config = null, tsLoad = null;

function getConfig() {
  return (config ||= fetch('/api/ask').then((r) => r.json()).catch(() => ({ llm: false, turnstileSiteKey: null })));
}
function loadTurnstile() {
  return (tsLoad ||= new Promise((resolve) => {
    if (window.turnstile) return resolve(window.turnstile);
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true; s.onload = () => resolve(window.turnstile); s.onerror = () => resolve(null);
    document.head.appendChild(s);
  }));
}
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const CSS = `.ask-box{font:400 15px/1.55 system-ui,-apple-system,sans-serif;color:${INK};display:flex;flex-direction:column;gap:12px;height:100%;min-height:0}
.ask-thread{position:relative;flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:10px;padding:2px 2px 6px;scrollbar-width:thin;overscroll-behavior:contain}
.ask-note{margin:0;color:${MUTE};font-size:12px}.ask-note[hidden]{display:none}
.ask-intro{margin:0;color:${MUTE};font-size:14px}
.ask-q{align-self:flex-end;max-width:88%;padding:9px 14px;border-radius:18px 18px 4px 18px;background:rgba(246,244,238,.92);color:#26251f}
.ask-a{align-self:flex-start;max-width:96%;line-height:1.5;padding:10px 14px;border-radius:18px 18px 18px 4px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.16)}
.ask-a p{margin:0}.ask-a p+p,.ask-a p+ul,.ask-a ul+p,.ask-a p+ol,.ask-a ol+p{margin-top:12px}
.ask-a ul,.ask-a ol{margin:10px 0 0;padding-left:22px}.ask-a ul{list-style:disc outside}.ask-a ol{list-style:decimal outside}.ask-a li{margin:0;padding-left:2px}.ask-a li+li{margin-top:7px}.ask-a li::marker{color:currentColor}.ask-a strong{font-weight:650}
.ask-meta{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;margin-top:8px;color:${MUTE};font-size:12px}
.ask-meta a{color:${INK};text-decoration:underline;text-decoration-color:rgba(246,244,238,.4);text-underline-offset:3px}
.ask-meta button{border:0;background:none;color:${INK};font:inherit;text-decoration:underline;text-decoration-color:rgba(246,244,238,.4);text-underline-offset:3px;padding:4px 0;cursor:pointer}
.ask-meta .ask-ico{display:inline-flex;align-items:center;justify-content:center;min-width:32px;min-height:32px;padding:0;margin:-4px 0;border-radius:8px;text-decoration:none}.ask-meta .ask-ico:hover{background:rgba(255,255,255,.1)}.ask-meta button:focus-visible,.ask-meta a:focus-visible{outline:2px solid ${INK};outline-offset:2px}
.ask-chips{display:flex;flex-wrap:wrap;gap:8px}
.ask-chips button{padding:7px 13px;border:1px solid ${LINE};border-radius:99px;background:rgba(255,255,255,.08);color:${INK};font:13px system-ui,sans-serif;cursor:pointer}
.ask-row{display:flex;gap:8px}
.ask-row input{flex:1;min-width:0;padding:12px 16px;border:1px solid ${LINE};background:rgba(255,255,255,.12);color:${INK};font:inherit;border-radius:99px;outline-offset:2px}
.ask-row input::placeholder{color:rgba(246,244,238,.85)}
.ask-row button{padding:0 20px;border:0;border-radius:99px;background:rgba(246,244,238,.92);color:#26251f;font:600 14px system-ui,sans-serif;cursor:pointer;min-height:44px}
@media (pointer:coarse){.ask-row input{font-size:16px}}
.ask-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@keyframes ask-shim{from{background-position:200% 0}to{background-position:-200% 0}}
.ask-shim{background:linear-gradient(90deg,rgba(246,244,238,.4) 0%,rgba(255,255,255,.95) 20%,rgba(246,244,238,.4) 40%,rgba(246,244,238,.4) 100%);background-size:250% 100%;-webkit-background-clip:text;background-clip:text;color:transparent!important;animation:ask-shim 2.2s cubic-bezier(.4,0,.2,1) infinite}
.ask-dots{display:inline-flex;gap:5px;padding:6px 0}.ask-dots i{width:7px;height:7px;border-radius:50%;background:currentColor;opacity:.25;animation:ask-dot 1s ease-in-out infinite}.ask-dots i:nth-child(2){animation-delay:.15s}.ask-dots i:nth-child(3){animation-delay:.3s}
@keyframes ask-dot{0%,100%{opacity:.25}50%{opacity:1}}
@media (prefers-reduced-motion:reduce){.ask-shim{animation:none}.ask-dots i{animation:none;opacity:.6}}`;

// Light formatting from model text, built as DOM nodes (never innerHTML): blank-line paragraphs, "- " lists, **bold**.
function inline(parent, text) {
  text.split(/(\*\*[^*\n]+\*\*)/).forEach((part) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) parent.appendChild(document.createElement('strong')).textContent = part.slice(2, -2);
    else if (part) parent.appendChild(document.createTextNode(part));
  });
}
function blocks(text) {
  const out = []; let list = null, kind = '';
  text = String(text).trim();
  // A long answer with no line breaks at all (a model that ignored the format): break it every two sentences.
  if (text.length > 260 && !text.includes('\n')) { const s = text.split(/(?<=[.!?])\s+(?=[A-Z0-9(])/), o = []; for (let i = 0; i < s.length; i += 2) o.push(s.slice(i, i + 2).join(' ')); text = o.join('\n\n'); }
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (!t) { list = null; continue; }
    const li = t.match(/^(?:([-*•])|\d+[.)])\s+(.*)$/);
    if (li) { const k = li[1] ? 'ul' : 'ol'; if (!list || kind !== k) { list = document.createElement(k); kind = k; out.push(list); } inline(list.appendChild(document.createElement('li')), li[2]); continue; }
    list = null; const p = document.createElement('p'); inline(p, t); out.push(p);
  }
  return out;
}

export function mountAsk(el) {
  const doc = el.ownerDocument;
  if (!doc.getElementById('ask-chat-css')) doc.head.appendChild(Object.assign(doc.createElement('style'), { id: 'ask-chat-css', textContent: CSS }));
  el.innerHTML = '';
  const box = Object.assign(document.createElement('div'), { className: 'ask-box' });
  const thread = Object.assign(document.createElement('div'), { className: 'ask-thread' });
  const live = Object.assign(document.createElement('div'), { className: 'ask-sr' });
  live.setAttribute('aria-live', 'polite');
  const chips = Object.assign(document.createElement('div'), { className: 'ask-chips' });
  const row = Object.assign(document.createElement('div'), { className: 'ask-row' });
  const input = Object.assign(document.createElement('input'), { type: 'text', maxLength: 300, placeholder: 'Ask about Dhruv…', spellcheck: false });
  input.setAttribute('aria-label', 'Question about Dhruv');
  const go = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Ask' });
  row.append(input, go);
  const ts = document.createElement('div');
  // Shown only when Turnstile turns interactive (a checkbox appears): the question and the thinking dots are already in the thread by then.
  const note = Object.assign(document.createElement('p'), { className: 'ask-note', textContent: 'Cloudflare wants a quick check first.', hidden: true });
  box.append(thread, chips, row, note, ts, live); el.appendChild(box);

  const asked = new Set();
  let shown = 0;
  const showChips = (n) => {
    const fresh = PROMPTS.filter((p) => !asked.has(p.toLowerCase()));
    const pool = fresh.length ? fresh : PROMPTS;
    const pick = []; for (let i = 0; i < Math.min(n, pool.length); i++) pick.push(pool[(shown + i) % pool.length]);
    shown += n;
    chips.replaceChildren(...pick.map((p) => { const c = Object.assign(document.createElement('button'), { type: 'button', textContent: p }); c.onclick = () => ask(p); return c; }));
    chips.style.display = 'flex';
  };
  const intro = () => {
    const p = Object.assign(document.createElement('p'), { className: 'ask-intro', textContent: 'Ask anything about his projects, internships, skills or what he is looking for. Answers come from his résumé and case studies.' });
    thread.replaceChildren(p);
  };
  intro(); showChips(4); shown = 0;

  let widget = null, busy = false, seq = 0;
  // Resolves once the widget is rendered (or there is none to render), so no question can go out before it exists.
  const ready = getConfig().then(async (c) => {
    if (!c.turnstileSiteKey) return;
    const t = await loadTurnstile(); if (!t) return;
    widget = t.render(ts, { sitekey: c.turnstileSiteKey, appearance: 'interaction-only', theme: 'dark', 'before-interactive-callback': () => { note.hidden = false; }, 'after-interactive-callback': () => { note.hidden = true; }, callback: () => { note.hidden = true; } });
  }).catch(() => {});
  // A fresh token for each question: wait for the widget, wait up to 15 s for a solved challenge, then reset it because tokens are single-use.
  const token = async (onWait) => {
    const slow = setTimeout(() => onWait && onWait(), 400);
    try {
      await ready;
      if (widget == null) return '';
      for (let i = 0; i < 75; i++) {
        const v = window.turnstile.getResponse(widget);
        if (v) { window.turnstile.reset(widget); return v; }
        await new Promise((r) => setTimeout(r, 200));
      }
      return '';
    } finally { clearTimeout(slow); }
  };
  const state = (d) => el.dispatchEvent(new CustomEvent('ask-state', { detail: d, bubbles: true }));
  const appear = (node, delay = 0) => { if (!reduced()) node.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 340, delay, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }); };
  const add = (cls) => { const b = Object.assign(document.createElement('div'), { className: cls }); thread.appendChild(b); return b; };

  // The thread follows the conversation only until the reader scrolls it themselves.
  let ours = false, readerMoved = false;
  thread.addEventListener('scroll', () => { if (!ours) readerMoved = true; }, { passive: true });
  const scrollTo = (top) => {
    ours = true; thread.scrollTo({ top, behavior: reduced() ? 'auto' : 'smooth' });
    clearTimeout(scrollTo.t); scrollTo.t = setTimeout(() => { ours = false; }, 600);
  };

  // A source on / (the work page) scrolls the page there (closing the card); anywhere else it opens / in a new tab.
  const sourceLink = (label, href) => {
    const a = Object.assign(document.createElement('a'), { textContent: label, href });
    if (location.pathname === '/') {
      a.onclick = (e) => {
        e.preventDefault(); el.dispatchEvent(new CustomEvent('ask-close', { bubbles: true }));
        const id = href.split('#')[1];
        setTimeout(() => { history.replaceState(null, '', '#' + id); document.getElementById(id)?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); }, 260);
      };
    } else Object.assign(a, { target: '_blank', rel: 'noopener' });
    return a;
  };
  const metaBtn = (label, fn) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label }); b.onclick = () => fn(b); return b; };

  const ICON_COPY = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>';
  const ICON_OK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  // Copies the answer text only, never the source line.
  const copyBtn = (text) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'ask-ico', title: 'Copy', innerHTML: ICON_COPY });
    b.setAttribute('aria-label', 'Copy answer');
    const done = () => {
      b.innerHTML = ICON_OK; b.setAttribute('aria-label', 'Copied'); b.title = 'Copied';
      clearTimeout(b.t); b.t = setTimeout(() => { b.innerHTML = ICON_COPY; b.setAttribute('aria-label', 'Copy answer'); b.title = 'Copy'; }, 1500);
    };
    // Older or locked-down browsers: a hidden textarea and execCommand. The check shows only if one of the two worked.
    const legacy = () => {
      const t = Object.assign(document.createElement('textarea'), { value: text });
      t.setAttribute('readonly', ''); t.setAttribute('aria-hidden', 'true');
      t.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none';
      document.body.appendChild(t); t.select(); t.setSelectionRange(0, text.length);
      let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; }
      t.remove(); b.focus({ preventScroll: true });
      if (ok) done();
    };
    b.onclick = () => {
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, legacy); else legacy();
    };
    return b;
  };

  async function ask(q) {
    q = String(q ?? input.value).trim();
    if (busy || q.length < 2) return;
    busy = true; go.disabled = true; input.value = ''; chips.style.display = 'none'; asked.add(q.toLowerCase());
    const mine = seq;
    if (thread.firstChild?.classList?.contains('ask-intro')) thread.replaceChildren();
    const qb = add('ask-q'); qb.textContent = q; appear(qb);
    // Opened from the hero card (data-variant="hero" on the panel root): three pulsing dots, held for at least 250 ms (inside the panel's 480 ms open, so the answer bends the same motion) so a saved answer still reads as deliberate.
    const isHero = !!el.closest('[data-variant="hero"]'), t0 = performance.now();
    const a = add('ask-a'); a.innerHTML = isHero ? '<span class="ask-dots" role="status" aria-label="Thinking"><i></i><i></i><i></i></span>' : '<span class="ask-shim">Thinking</span>'; appear(a, 60);
    readerMoved = false; scrollTo(qb.offsetTop - 4);
    state('thinking');
    let d;
    try {
      const r = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q, token: await token(() => { if (mine === seq) a.innerHTML = '<span class="ask-shim">One moment</span>'; }) }) });
      d = await r.json();
    } catch { d = { failed: true }; }
    if (isHero && !reduced()) { const wait = 250 - (performance.now() - t0); if (wait > 0) await new Promise((r) => setTimeout(r, wait)); }
    if (mine !== seq) return; // the chat was reset while this was in flight
    a.replaceChildren();
    const meta = Object.assign(document.createElement('div'), { className: 'ask-meta' });
    if (d.failed || d.error || typeof d.answer !== 'string') {
      a.appendChild(Object.assign(document.createElement('p'), { textContent: d.error || 'Could not reach the server. Email hello@dhruvkothari.com instead.' }));
      meta.appendChild(metaBtn('Retry', () => { qb.remove(); a.remove(); busy = false; ask(q); }));
      live.textContent = a.textContent;
    } else {
      state('typing');
      const parts = blocks(d.answer);
      a.append(...parts);
      // Hero panel: the lead line, then each bullet 40 ms apart (180 ms each, 6 px rise). Other surfaces keep the block stagger.
      const units = isHero ? parts.flatMap((n) => (n.tagName === 'UL' || n.tagName === 'OL' ? [...n.children] : [n])) : parts;
      units.forEach((n, i) => { if (!isHero) appear(n, i * 60); else if (!reduced()) n.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 180, delay: i * 40, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }); });
      meta.appendChild(Object.assign(document.createElement('span'), { textContent: d.provider === 'canned' || d.provider === 'gate' ? 'Saved answer' : 'Live AI answer' }));
      if (d.source && d.href) meta.appendChild(sourceLink(d.source, d.href));
      if (d.note) meta.appendChild(Object.assign(document.createElement('span'), { textContent: 'Quick answer' }));
      meta.appendChild(copyBtn(d.answer));
      live.textContent = d.answer;
      if (isHero) { if (!reduced()) meta.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, delay: units.length * 40, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }); }
      else appear(meta, parts.length * 60);
      setTimeout(() => state('idle'), 300 + units.length * (isHero ? 40 : 60));
    }
    a.appendChild(meta);
    if (!readerMoved) scrollTo(qb.offsetTop - 4);
    if (d.failed || d.error) state('idle');
    busy = false; go.disabled = false;
    // Hero panel on a phone: the answer gets the room, so the suggestions stay hidden once there is an answer.
    if (isHero && matchMedia('(max-width:959px)').matches && !d.failed && !d.error) chips.style.display = 'none'; else showChips(3);
  }
  // Back to the empty state; an answer still in flight is dropped when it lands.
  const reset = () => { seq++; busy = false; go.disabled = false; asked.clear(); shown = 0; intro(); showChips(4); shown = 0; input.value = ''; state('idle'); };
  go.onclick = () => ask();
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ask(); } });
  return { input, ask, reset, started: () => !thread.firstChild?.classList?.contains('ask-intro') };
}
