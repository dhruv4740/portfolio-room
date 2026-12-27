// Build-time crawlable HTML. A crawler or AI agent that does not run JavaScript
// gets the real content in the served HTML instead of an empty root div or a
// bare PDF <object>. Everything is generated from src/v3/content/index.js, the
// single source of truth; nothing here holds hand-copied text.
//
//   /         static semantic block inside <div id="root">; React's createRoot
//             clears the container on mount, so visitors with JS get the React
//             page exactly as before (see docs/HANDOFF.md, "Crawlable HTML").
//   /resume/  résumé text as a normal visible section below the PDF embed.
//   /llms.txt emitted into dist/.
//   Person JSON-LD knowsAbout comes from the skills list.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createServer } from 'vite';
import { projectEntries, projectPage, homeJsonLd, roomJsonLd, resumeJsonLd, PAGE_CSS, THEME_HEAD, THEME_JS, topBar, sitemap, robots, llmsTxt, llmsFull } from './seo-pages.mjs';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const link = (href, label) => `<a href="${esc(href)}">${esc(label)}</a>`;
const list = (items) => (items.length ? `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>` : '');
const para = (s) => (s ? `<p>${esc(s)}</p>` : '');
const dates = (e) => `${e.from} to ${e.to}`;

function caseStudy(c) {
  if (!c) return '';
  const t = (v) => esc(Array.isArray(v) ? v.join(' ') : v);
  return `<p><b>Problem.</b> ${t(c.problem)}</p><p><b>Decisions and trade-offs.</b> ${t(c.decisions)}</p>${c.broke ? `<p><b>What broke.</b> ${t(c.broke)}</p>` : ''}${c.result ? `<p><b>Result.</b> ${t(c.result)}</p>` : ''}`;
}

function projectBlock(p, c, site) {
  const links = [];
  if (p.links?.live) links.push(link(p.links.live.startsWith('/') ? site + p.links.live : p.links.live, 'Live'));
  if (p.links?.github) links.push(link(p.links.github, 'Source'));
  const slug = c.projectSlugs[p.id];
  return `<article id="p-${esc(p.id)}"><h3>${slug ? `<a href="/projects/${slug}/">${esc(p.name)}</a>` : esc(p.name)} (${esc(p.year)})</h3>`
    + para(p.tagline)
    + (p.summary || p.description ? para(p.summary || p.description) : '')
    + (c.whatIDid[p.id] ? `<p><b>What I did.</b> ${esc(c.whatIDid[p.id])}</p>` : '')
    + (p.note ? para(p.note) : '')
    + (p.badge || p.label ? para(p.badge || p.label) : '')
    + (p.tech?.length ? `<p>Tech: ${esc(p.tech.join(', '))}</p>` : '')
    + caseStudy(p.caseStudy)
    + (links.length ? `<p>${links.join(' · ')}</p>` : '')
    + '</article>';
}

function experienceBlock(c) {
  return c.experience.map((e) => `<article><h3>${esc(e.role)}, ${esc(e.org)}</h3><p>${esc(dates(e))}${e.note ? ` · ${esc(e.note)}` : ''}</p>`
    + para(e.detail)
    + (e.bullets ? list(e.bullets.map(esc)) : '')
    + (e.metrics ? list(e.metrics.map((m) => `<b>${esc(m.value)}</b> ${esc(m.label)}`)) : '')
    + caseStudy(e.caseStudy)
    + '</article>').join('');
}

// Same questions and answers as the visible FAQ in Work.jsx and the FAQPage JSON-LD (all read c.faq).
const faqHtml = (c) => `<h2>Questions</h2>${c.faq.map((f) => `<h3>${esc(f.q)}</h3><p><!--email_off-->${esc(f.a)}<!--/email_off--></p>`).join('')}`;

function workHtml(c, site, root) {
  const { identity, contact, education } = c;
  const listed = c.projects.filter((p) => p.description || p.tagline);
  const pick = (ids) => ids.map((id) => listed.find((p) => p.id === id)).filter(Boolean);
  const group = (title, ids) => `<h2>${title}</h2>${pick(ids).map((p) => projectBlock(p, c, site)).join('')}`;
  const blink = c.experience[0];
  return `<div id="ssr-seo" class="ssr-work" hidden>`
    + `<main><h2>${esc(identity.name)}</h2><p>${esc(identity.headline)}</p><p>${esc(identity.now)}</p><p>${esc(identity.role)} · ${esc(identity.location)}</p>`
    + `<p>${[link('/resume/', 'Résumé'), link(contact.resume, 'Résumé (PDF)'), link(contact.github, contact.githubLabel), link(contact.linkedin, 'LinkedIn'), link('/room/', '3D room (laptop)')].join(' · ')}</p>`
    + `<h2>Proof</h2>${list(c.proofPoints.map((p) => `<b>${esc(p.value)}</b> ${esc(p.text)}`))}`
    + group('Featured', c.featuredProjectIds)
    + `<h2>At ${esc(blink.org)} (internship)</h2>${para(blink.detail)}<p>${link('/projects/' + c.projectSlugs.blink + '/', 'Blink.new growth tools, full write-up')}</p>${list(c.blinkTools.map((t) => `<b>${esc(t.name)}.</b> ${esc(t.detail)}`))}`
    + list((blink.metrics || []).map((m) => `<b>${esc(m.value)}</b> ${esc(m.label)}`))
    + group('Personal projects', c.personalProjectIds)
    + group('Hackathon projects', c.hackathonProjectIds)
    + `<h2>Achievements</h2>${list(c.achievements.map((a) => `${esc(a.label)}: ${esc(a.result)} (${esc(a.year)})`))}`
    + `<h2>Experience</h2>${experienceBlock(c)}`
    + `<h2>Education</h2><p>${esc(education.degree)}, ${esc(education.school)} (${esc(education.year)})</p>`
    + `<h2>Skills</h2>${list(c.skills.map((s) => esc(s.label + (s.note ? ` (${s.note})` : ''))))}`
    + `<h2>Project write-ups</h2>${list(projectEntries(c, root).map((e) => link('/projects/' + e.slug + '/', e.name)))}`
    + `${faqHtml(c)}<h2>Contact</h2><p>${esc(identity.now)} <!--email_off-->Email ${link('mailto:' + contact.email, contact.email)}<!--/email_off-->. ${link(contact.github, contact.githubLabel)} · ${link(contact.linkedin, 'LinkedIn')}</p>`
    + `</main></div>`;
}

function resumeHtml(c, site) {
  const { identity, contact, education } = c;
  const all = c.projects.filter((p) => p.description || p.tagline);
  const ids = [...c.featuredProjectIds, 'portfolio3d', ...c.personalProjectIds, ...c.hackathonProjectIds];
  const projects = ids.map((id) => all.find((p) => p.id === id)).filter(Boolean);
  return `<section id="resume-text" aria-label="Résumé text"><h2>Résumé (text version)</h2>`
    + `<p>${esc(identity.name)}, ${esc(identity.role)}, ${esc(identity.location)}. ${esc(identity.now)}</p>`
    + `<h3>Experience</h3>${experienceBlock(c)}`
    + `<h3>Education</h3><p>${esc(education.degree)}, ${esc(education.school)} (${esc(education.year)})</p>`
    + `<h3>Skills</h3>${list(c.skills.map((s) => esc(s.label + (s.note ? ` (${s.note})` : ''))))}`
    + `<h3>Achievements</h3>${list(c.achievements.map((a) => `${esc(a.label)}: ${esc(a.result)} (${esc(a.year)})`))}`
    + `<h3>Projects</h3>${list(projects.map((p) => `<b>${esc(p.name)}</b> (${esc(p.year)}): ${esc(p.tagline || p.description)}${p.tech?.length ? ` Tech: ${esc(p.tech.join(', '))}.` : ''}`))}`
    + `<p><!--email_off-->${link('mailto:' + contact.email, contact.email)}<!--/email_off--> · ${link(contact.github, contact.githubLabel)} · ${link(contact.linkedin, 'LinkedIn')}</p></section>`;
}

// lastmod: the day the content source last changed (git), not the build day. Falls back to today if git is unavailable.
function contentDate(root) {
  try {
    const d = execFileSync('git', ['log', '-1', '--format=%cs', '--', 'src/v3/content/index.js'], { cwd: root, encoding: 'utf8' }).trim();
    if (/^\d{4}-\d\d-\d\d$/.test(d)) return d;
  } catch { /* not a git checkout */ }
  return new Date().toISOString().slice(0, 10);
}

// Renders the real <Work /> page to HTML (build only) so the first screen paints before any script runs; the entry
// hydrates it. Loaded through a throwaway Vite server so JSX and CSS imports resolve exactly as in the bundle.
async function prerenderWork(root) {
  const server = await createServer({ root, configFile: false, esbuild: { jsx: 'automatic' }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'silent', optimizeDeps: { noDiscovery: true, include: [] } });
  try {
    const Work = (await server.ssrLoadModule('/src/v3/work/Work.jsx')).default;
    const { createElement } = await import('react');
    const { renderToString } = await import('react-dom/server');
    return renderToString(createElement(Work));
  } finally { await server.close(); }
}

export default function crawlableHtml() {
  let site = 'https://dhruvkothari.com';
  let content;
  let building = false;
  let prerendered;
  const root = resolve(import.meta.dirname, '..');
  const load = async () => (content ??= await import(pathToFileURL(resolve(import.meta.dirname, '../src/v3/content/index.js')).href));
  return {
    name: 'crawlable-html',
    configResolved(config) { building = config.command === 'build'; site = (config.env.VITE_SITE_URL || site).replace(/\/$/, ''); },
    async transformIndexHtml(html, ctx) {
      const c = await load();
      const skills = JSON.stringify(c.skills.map((s) => s.label));
      let out = html.replace('<!--HOME_JSONLD-->', () => `<script type="application/ld+json">${homeJsonLd(c, site, projectEntries(c, root))}</script>`);
      const path = ctx.path || '';
      if (path === '/index.html' || path === '/') {
        prerendered ??= building ? await prerenderWork(root) : '';
        out = out.replace('<div id="root"></div>', () => `<div id="root"${prerendered ? ' data-prerendered' : ''}>${prerendered}</div>${workHtml(c, site, root)}`);
      }
      else if (path === '/room/index.html') out = out.replace('<!--ROOM_JSONLD-->', () => `<script type="application/ld+json">${roomJsonLd(c, site, projectEntries(c, root))}</script>`);
      else if (path === '/resume/index.html') out = out.replace('<!--THEME_HEAD-->', () => THEME_HEAD).replace('/*PAGE_CSS*/', () => PAGE_CSS).replace('<!--PAGE_TOP-->', () => topBar(c, '<a href="/">Home</a> / Résumé', false)).replace('<!--THEME_JS-->', () => THEME_JS).replace('<!--RESUME_TEXT-->', () => resumeHtml(c, site)).replace('</head>', () => `<script type="application/ld+json">${resumeJsonLd(c, site)}</script></head>`);
      return out;
    },
    async generateBundle() {
      const c = await load();
      const entries = projectEntries(c, root);
      const emit = (fileName, source) => this.emitFile({ type: 'asset', fileName, source });
      entries.forEach((e) => emit(`projects/${e.slug}/index.html`, projectPage(e, entries, c, site)));
      emit('sitemap.xml', sitemap(c, site, entries, contentDate(root)));
      emit('robots.txt', robots(site));
      emit('llms.txt', llmsTxt(c, site, entries));
      emit('llms-full.txt', llmsFull(c, site, entries));
    },
  };
}
