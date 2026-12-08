// Builds one page per pattern from the data files in content/patterns/*.json.
//
// Each JSON file becomes src/free-patterns/<slug>/index.html (generated, git-ignored),
// which then goes through the normal site plugin (meta tags, header, footer…).
// A future admin panel only has to write these JSON files.
//
// Also checks stitch counts: a round chart of type "inc" must double the round
// below, "even" must keep it the same. Problems are printed as warnings.

import fs from 'node:fs';
import path from 'node:path';
import { roundChart, legend, sunflowerArt, symbol, miniChart } from './drawings.js';
import { checkCounts, normalizePattern } from '../public/admin/pattern-check.js';
import { SITE_URL } from '../site.config.js';

const CONTENT_DIR = path.resolve('content/patterns');
const OUT_DIR = path.resolve('src/free-patterns');
const STITCH_DIR = path.resolve('src/stitches');

// Abbreviations a pattern can list. `page` is linked only if that stitch page exists.
const ABBR = {
  mr: ['MR', 'magic ring', 'magic-ring'],
  ch: ['ch', 'chain', 'chain'],
  'sl st': ['sl st', 'slip stitch', 'slip-stitch'],
  sc: ['sc', 'single crochet', 'single-crochet'],
  hdc: ['hdc', 'half double crochet', 'half-double-crochet'],
  dc: ['dc', 'double crochet', 'double-crochet'],
  tr: ['tr', 'treble crochet (yarn over twice)', 'treble-crochet'],
  inc: ['inc', 'increase: 2 sc in the same stitch', 'increase'],
  dec: ['dec', 'decrease: 2 sc together', 'decrease'],
  blo: ['BLO', 'back loop only', 'front-and-back-loop'],
  flo: ['FLO', 'front loop only', 'front-and-back-loop'],
  puff: ['puff', 'puff stitch', 'puff-stitch'],
  pc: ['pc', 'popcorn stitch', 'popcorn-stitch'],
  bob: ['bob', 'bobble stitch', 'bobble-stitch'],
  cl: ['cl', 'cluster', 'cluster-stitch'],
  st: ['st / sts', 'stitch / stitches'],
  fo: ['FO', 'fasten off: cut the yarn and pull it through the last loop'],
};

const esc = (s) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// International readers: a hook written in mm also shows its US and old UK names, and a
// size in cm also shows inches. Only the page shows these; the JSON keeps "3 mm".
const HOOK_NAMES = {
  2: 'UK 14', 2.25: 'US B-1 · UK 13', 2.5: 'UK 12', 2.75: 'US C-2', 3: 'US C-2/D-3 · UK 11',
  3.25: 'US D-3 · UK 10', 3.5: 'US E-4 · UK 9', 3.75: 'US F-5', 4: 'US G-6 · UK 8', 4.5: 'US 7 · UK 7',
  5: 'US H-8 · UK 6', 5.5: 'US I-9 · UK 5', 6: 'US J-10 · UK 4', 6.5: 'US K-10½ · UK 3', 8: 'US L-11 · UK 0',
};
export function hookNames(hook) {
  const m = String(hook || '').match(/^\s*(\d+(?:\.\d+)?)\s*mm\s*$/i);
  return m ? HOOK_NAMES[Number(m[1])] || '' : '';
}
export function sizeInches(size) {
  const m = String(size || '').match(/(\d+(?:\.\d+)?)\s*cm\b/i);
  if (!m || /\d\s*(in|inch|inches)\b|"/.test(size)) return '';
  const inches = Math.round((Number(m[1]) / 2.54) * 4) / 4; // nearest quarter inch
  const whole = Math.floor(inches), frac = { 0: '', 0.25: '¼', 0.5: '½', 0.75: '¾' }[inches - whole];
  return `${whole || ''}${frac || (whole ? '' : '0')} in`;
}

export function loadPatterns(dir = CONTENT_DIR) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => normalizePattern({ file: f, ...JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }));
}

// The stitch-count check lives in public/admin/ so the admin panel can use it too.
export { checkCounts };

// The steps that "Open in Tracker" saves. Uses p.tracker if given, otherwise every round.
export function trackerSteps(p) {
  if (Array.isArray(p.tracker) && p.tracker.length) return p.tracker;
  const steps = [];
  for (const s of p.sections || []) {
    const times = s.make || 1;
    for (let k = 1; k <= times; k++) {
      for (const r of s.rounds) {
        const prefix = [times > 1 ? `${s.title} ${k}` : s.title, r.r].filter(Boolean).join(', ');
        steps.push({ text: `${prefix}: ${r.text}`, stitches: /^\d+$/.test(r.count) ? `${r.count} sts` : r.count || '' });
      }
    }
  }
  return steps;
}

function chartSymbols(p) {
  const used = new Set();
  for (const s of p.sections) {
    for (const r of s.rounds) {
      const c = r.chart;
      if (!c) continue;
      if (c.type === 'ring') used.add('mr');
      if (c.sym) used.add(c.sym);
      if (c.type === 'petals') {
        used.add('slst').add('ch');
        (c.fan || []).forEach((x) => used.add(x));
        if (c.picot) used.add('picot');
      }
    }
  }
  return [...used];
}

// Stitch words in the pattern (sc, inc, MR…) are links. Tapping one opens a small
// popup (src/js/lib/stitch-pop.js) with the name, one line on how it's made, a small
// drawing and a "Full lesson" button, so the reader doesn't lose their place.
// Without JavaScript the link simply opens the lesson. A word is only linked when its
// stitch page exists; otherwise it just gets the soft highlight.
const STITCH_INFO = {
  ch: { name: 'Chain', uk: 'UK: chain (ch)', line: 'Yarn over and pull the yarn through the loop on your hook. Most projects start with chains.', page: 'chain', fig: 'chain' },
  slst: { name: 'Slip stitch', uk: 'UK: slip stitch (ss)', line: 'Insert the hook, yarn over and pull straight through the stitch and the loop on your hook. Used to join rounds.', page: 'slip-stitch', sym: 'slst' },
  sc: { name: 'Single crochet', uk: 'UK: double crochet (dc)', line: 'Insert the hook, pull up a loop (2 loops on hook), then yarn over and pull through both loops.', page: 'single-crochet', sym: 'sc' },
  hdc: { name: 'Half double crochet', uk: 'UK: half treble (htr)', line: 'Yarn over, insert the hook and pull up a loop (3 loops on hook), then yarn over and pull through all 3.', page: 'half-double-crochet', sym: 'hdc' },
  dc: { name: 'Double crochet', uk: 'UK: treble (tr)', line: 'Yarn over, insert the hook and pull up a loop, then yarn over and pull through 2 loops, twice.', page: 'double-crochet', sym: 'dc' },
  tr: { name: 'Treble crochet', uk: 'UK: double treble (dtr)', line: 'Yarn over twice, insert the hook and pull up a loop, then yarn over and pull through 2 loops, three times.', page: 'treble-crochet', sym: 'tr' },
  mr: { name: 'Magic ring', uk: 'UK: magic loop', line: 'An adjustable loop of yarn. Work the first round into it, then pull the tail to close the centre.', page: 'magic-ring', fig: 'mr6' },
  inc: { name: 'Increase', uk: 'UK: increase (inc)', line: 'Work 2 stitches into the same stitch. The round grows by one stitch.', page: 'increase', fig: 'inc' },
  dec: { name: 'Decrease', uk: 'UK: decrease (dc2tog)', line: 'Work 2 stitches together so they become one. The round gets one stitch smaller.', page: 'decrease', fig: 'dec' },
  blo: { name: 'Back loop only', uk: 'UK: back loop only', line: 'Insert the hook under the back strand of the stitch only. It leaves a ridge on the front.', page: 'front-and-back-loop', fig: 'blo' },
  flo: { name: 'Front loop only', uk: 'UK: front loop only', line: 'Insert the hook under the front strand of the stitch only. The back strand stays free.', page: 'front-and-back-loop', fig: 'flo' },
};
const ABBR_RE = /\b(sl st|MR|mr|sc|hdc|dc|tr|inc|dec|ch|BLO|FLO)\b/g;
const hasStitchPage = (page) => Boolean(page) && fs.existsSync(path.join(STITCH_DIR, page, 'index.html'));
const markAbbr = (text) =>
  esc(text).replace(ABBR_RE, (word) => {
    const key = word.toLowerCase().replace(' ', '');
    const info = STITCH_INFO[key];
    return info && hasStitchPage(info.page)
      ? `<a class="ab" href="/stitches/${info.page}/" data-st="${key}">${word}</a>`
      : `<b class="ab">${word}</b>`;
  });

// Popup data for the stitch words used in some HTML (read by stitch-pop.js).
export function stitchInfoFor(html) {
  const out = {};
  for (const [, k] of html.matchAll(/data-st="(\w+)"/g)) {
    if (out[k]) continue;
    const { sym, fig, ...rest } = STITCH_INFO[k];
    out[k] = { ...rest, url: `/stitches/${rest.page}/`, svg: fig ? miniChart(fig) : symbol(sym) };
  }
  return out;
}
// Paragraph text: **bold** is allowed (e.g. "**Join:** Hold the two…").
const para = (text) => esc(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

function abbrTable(keys) {
  const cells = keys.map((k) => {
    const a = ABBR[k];
    if (!a) return `<td class="pp-ab">${esc(k)}</td><td></td>`;
    const [short, long, page] = a;
    const hasPage = hasStitchPage(page);
    const name = hasPage ? `<a href="/stitches/${page}/">${esc(long)}</a>` : esc(long);
    return `<td class="pp-ab">${esc(short)}</td><td>${name}</td>`;
  });
  const rows = [];
  for (let i = 0; i < cells.length; i += 2) rows.push(`<tr>${cells[i]}${cells[i + 1] || '<td></td><td></td>'}</tr>`);
  return `<table class="pp-abbr"><tbody>${rows.join('')}</tbody></table>`;
}

// "R1" -> "Round 1", "Rnd 5" -> "Round 5", "R5–R8" -> "Rounds 5–8". Anything else
// ("Row 1", "Ring", "End") is shown as written.
export function roundLabel(r) {
  const s = String(r || '').trim();
  const range = s.match(/^R(?:nd|ound)?s?\s*(\d+)\s*[–-]\s*(?:R(?:nd|ound)?\s*)?(\d+)$/i);
  if (range) return `Rounds ${range[1]}–${range[2]}`;
  const one = s.match(/^R(?:nd|ound)?\s*(\d+)$/i);
  return one ? `Round ${one[1]}` : s;
}

// The stitch count under a step: "12" -> "✓ 12 stitches", "5 petals" -> "✓ 5 petals".
function countCheck(count) {
  const c = String(count || '').trim();
  if (!c) return '';
  const text = /^\d+$/.test(c) ? `${c} stitch${c === '1' ? '' : 'es'}` : c;
  return `<span class="step-check">✓ ${esc(text)}</span>`;
}

// One pattern part (e.g. "Part 1: Centre"). Rounds are written like the steps
// on the stitch lessons: a card per round, the instruction, then the count.
function sectionHtml(s) {
  const rounds = s.rounds.filter((r) => !r.hidden);
  return `
          <section class="pp-part">
            ${s.title ? `<h3>${esc(s.title)}${s.colourName ? ` <span class="pp-part-colour">(${esc(s.colourName)})</span>` : ''}${s.make > 1 ? ` <span class="pp-make">Make ${s.make}</span>` : ''}</h3>` : ''}
            ${s.note ? `<p class="pp-note">${para(s.note)}</p>` : ''}
            ${(s.intro || []).map((t) => `<p>${para(t)}</p>`).join('')}
            ${rounds.length ? `<ol class="howto pp-rounds" role="list">
                ${rounds.map((r) => `<li><span class="pp-tick" aria-hidden="true"></span><span class="pp-r-head"><strong>${esc(roundLabel(r.r))}</strong>${countCheck(r.count)}</span>${markAbbr(r.text)}</li>`).join('\n                ')}
            </ol>` : ''}
            ${s.steps?.length ? `<p class="pp-steps-title"><b>${esc(s.stepsTitle || 'Steps:')}</b></p>
            <ol class="howto pp-steps" role="list">${s.steps.map((t) => `<li>${markAbbr(t)}</li>`).join('')}</ol>` : ''}
            ${(s.after || []).map((t) => `<p>${para(t)}</p>`).join('')}
            ${s.short ? `<p class="pp-short">${para(s.short)}</p>` : ''}
          </section>`;
}

// "Save to Pinterest": a plain link to Pinterest's save page, no Pinterest script on
// our site (nothing loads from Pinterest until the reader taps it). The pin picture
// is the tall 2:3 image from `npm run pins`, or the share image if that's missing.
// Hidden for now (11 Nov 2026): turn back on after real photos/videos are added.
const SHOW_PIN_BUTTON = false;

export function pinterestUrl(p) {
  const img = ['pins', 'og'].map((d) => `/${d}/${p.slug}.png`).find((f) => fs.existsSync(`public${f}`)) || '/og-image.png';
  const text = `${p.title}: free crochet pattern with a printable PDF${p.level ? `, ${p.level.toLowerCase()} friendly` : ''}. ${p.description || ''}`.trim();
  const q = new URLSearchParams({ url: `${SITE_URL}/free-patterns/${p.slug}/`, media: SITE_URL + img, description: text.slice(0, 480) });
  return `https://www.pinterest.com/pin/create/button/?${q}`;
}

export function renderPattern(p) {
  const meta = {
    title: p.seoTitle || `${p.title} – Free Crochet Pattern | Crochet Tracker`,
    description: p.description,
    path: `/free-patterns/${p.slug}/`,
    nav: 'free-patterns',
    crumbs: [['Free Patterns', '/free-patterns/'], [p.title]],
    schema: 'article',
    date: p.date,
    priority: '0.8',
    // Share image made by `npm run og` (falls back to the site image if missing).
    ...(fs.existsSync(`public/og/${p.slug}.png`)
      ? { ogImage: `/og/${p.slug}.png`, ogImageAlt: p.image?.type === 'photo' ? `${p.title}: free crochet pattern` : `${p.title}: free beginner crochet pattern (illustration)` }
      : {}),
    ...(p.image?.type === 'photo' && p.image.src ? { photo: p.image.src } : {}),
    ...(p.draft ? { noindex: true } : {}),
  };
  const hasPdf = fs.existsSync(`public/pdf/${p.slug}.pdf`);
  const pinUrl = pinterestUrl(p);
  const chartRounds = p.sections.flatMap((s) => s.rounds.filter((r) => r.chart).map((r) => ({ ...r, colour: s.colour })));
  const notes = (p.notes || []).join(' ');
  const steps = trackerSteps(p);
  const isPhoto = p.image?.type === 'photo';
  const soon = !isPhoto && (p.image?.type === 'none' || !p.image?.art);
  const art = soon ? comingSoonArt(p, 'pp-soon') : isPhoto
    ? `<img src="${esc(p.image.src)}" alt="${esc(p.image.alt || p.title)}" width="${p.image.width || 720}" height="${p.image.height || 900}" loading="eager" fetchpriority="high">`
    : p.image?.art === 'sunflower'
      ? sunflowerArt()
      : p.image?.art
        ? `<svg class="pp-art" viewBox="0 0 240 180" role="img" aria-label="Illustration of the ${esc(p.title)}">${cardArt(p.image.art)}</svg>`
        : '';
  const t = p.theme || {};
  const themeStyle = [t.accent && `--pp-accent:${t.accent}`, t.dark && `--pp-dark:${t.dark}`, t.cream && `--pp-cream:${t.cream}`].filter(Boolean).join(';');
  const materials = p.materialsTable || (p.materials || []).map((m) => ['', m]);
  const sectionsHtml = p.sections.map(sectionHtml).join('');
  const stitchInfo = stitchInfoFor(sectionsHtml);
  const stitchData = Object.keys(stitchInfo).length
    ? `<script type="application/json" data-stitch-info>${JSON.stringify(stitchInfo).replace(/</g, '\\u003c')}</script>`
    : '';

  return `<!doctype html>
<!-- GENERATED from content/patterns/${p.file} by build/pattern-pages.js. Edit the JSON file, not this page. -->
<html lang="en">
  <head>
    <!--@meta ${JSON.stringify(meta)}-->
    <link rel="stylesheet" href="/styles/site.css">
    <script type="module" src="/js/site.js"></script>
  </head>
  <body>
    <a class="skip-link" href="#main">Skip to content</a>
    <!--@include header-->
    <main id="main">
      <article class="container pp" style="${themeStyle}" data-pattern="${esc(p.slug)}" data-title="${esc(p.title)}" data-hook="${esc(p.hook)}" data-yarn="${esc(p.yarn)}" data-notes="${esc(notes)}">

        <div class="pp-paper">
          <header class="pp-cover">
            <h1 class="pp-name">${esc(p.title)}</h1>
            <figure class="pp-photo${isPhoto ? ' is-photo' : ''}">
              ${art}
              ${isPhoto || soon ? '' : '<figcaption class="no-print"><span class="badge">Illustration</span> Real photo coming soon</figcaption>'}
            </figure>
            <dl class="pp-bar">
              ${[['Skill level', p.level], ['Time', p.time], ['Size', p.size, sizeInches(p.size)], ['Hook', p.hook, hookNames(p.hook)]]
                .filter(([, v]) => v)
                .map(([k, v, extra]) => `<div><dt>${k}</dt><dd>${esc(v)}${extra ? `<small>${esc(extra)}</small>` : ''}</dd></div>`)
                .join('')}
            </dl>
            <p class="pp-lead">${esc(p.lead)}</p>
            <div class="pp-actions no-print">
              <a class="btn btn-lg pp-btn-main" href="#pattern">Jump to Pattern</a>
              <button type="button" class="btn btn-outline btn-lg" data-open-pattern>Open in Tracker</button>
              <button type="button" class="btn btn-ghost btn-lg" data-print>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/></svg>
                Print
              </button>
              ${hasPdf ? `<a class="btn btn-ghost btn-lg" href="/pdf/${esc(p.slug)}.pdf" data-pdf-view="${esc(p.slug)}">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/></svg>
                Free PDF
              </a>` : ''}
            </div>
            ${hasPdf ? `<p class="pp-pdf-note no-print">Tap <strong>Free PDF</strong> to preview the printable pattern, then download it.</p>` : ''}
            ${SHOW_PIN_BUTTON ? `<p class="pp-pin no-print"><a class="pin-btn" href="${esc(pinUrl)}" target="_blank" rel="noopener" data-pin-save>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#e60023"/><path fill="#fff" d="M12.3 5.5c-3.9 0-5.8 2.8-5.8 5.1 0 1.4.5 2.6 1.6 3.1.2.1.4 0 .4-.2l.2-.6c0-.2 0-.3-.1-.5-.3-.4-.5-.9-.5-1.6 0-2.1 1.6-3.9 4.1-3.9 2.2 0 3.5 1.4 3.5 3.2 0 2.4-1.1 4.4-2.6 4.4-.9 0-1.5-.7-1.3-1.6.2-1 .7-2.2.7-2.9 0-.7-.4-1.2-1.1-1.2-.9 0-1.6.9-1.6 2.2 0 .8.3 1.3.3 1.3l-1 4.4c-.3 1.3 0 2.9 0 3.1 0 .1.1.1.2 0 .1-.1 1-1.3 1.4-2.5l.5-2c.3.5 1 .9 1.8.9 2.4 0 4-2.2 4-5.1 0-2.2-1.9-4.3-4.7-4.3Z"/></svg>
              Save to Pinterest</a></p>` : ''}
            <p class="open-status" aria-live="polite"></p>
          </header>

          ${chartRounds.length ? `<section class="pp-block pp-chart" aria-labelledby="chart-h">
            <h2 id="chart-h">Round chart</h2>
            ${p.chartNote ? `<p class="pp-note">${esc(p.chartNote)}</p>` : ''}
            <div class="pp-chart-body">${roundChart(chartRounds, `Round chart for the ${p.title}`)}${legend(chartSymbols(p))}</div>
          </section>` : ''}

          <section class="pp-block" aria-labelledby="begin-h">
            <h2 id="begin-h">What you need</h2>
            <ul class="pp-materials" role="list">${materials.map(([k, v]) => `<li>${k ? `<b>${esc(k)}:</b> ` : ''}${esc(v)}</li>`).join('')}</ul>
            <details class="howto-terms pp-abbr-box">
              <summary class="howto-terms-title">Stitches used in this pattern (${esc(p.terms)} terms)</summary>
              ${abbrTable(p.abbreviations || [])}
              <p class="pp-small no-print">Tap a stitch name to learn it. All terms: <a href="/crochet-abbreviations/">crochet abbreviations chart</a>. UK patterns use other names, see <a href="/guides/us-vs-uk-crochet-terms/">US vs UK terms</a>.</p>
            </details>
          </section>

          <section class="pp-block" aria-labelledby="pattern">
            <h2 id="pattern">The Pattern</h2>
            ${p.notes?.length ? `<div class="callout pp-before"><p><strong>Before you start:</strong></p><ul class="pp-list">${p.notes.map((n) => `<li>${para(n)}</li>`).join('')}</ul></div>` : ''}
            ${stitchData ? `<p class="pp-tap-hint no-print"><span aria-hidden="true">👆</span> Tap an underlined stitch, like <span class="ab">${sectionsHtml.match(/data-st="\w+">([^<]+)</)[1]}</span>, to see how it's made.</p>` : ''}
            ${sectionsHtml}
          </section>

          ${p.finishing?.length || p.variations ? `<section class="pp-block" aria-labelledby="finish-h">
            ${p.finishing?.length ? `<h2 id="finish-h">Finishing</h2><ol class="howto pp-finish" role="list">${p.finishing.map((f) => `<li>${para(f)}</li>`).join('')}</ol>` : ''}
            ${p.variations ? `<h3>Variations</h3><p>${para(p.variations)}</p>` : ''}
          </section>` : ''}

          ${p.tested ? `<p class="tested">${esc(p.tested)}</p>` : ''}
        </div>

        <section class="pp-tracker no-print" aria-labelledby="tracker-h">
          <h2 id="tracker-h">Follow it round by round in the tracker</h2>
          <ol class="pp-how" role="list">
            <li><span>1</span><div><b>Open it</b><p>Tap Open in Tracker. The pattern is saved on your phone.</p></div></li>
            <li><span>2</span><div><b>Tap Done</b><p>Finish a round, tap Done, and the next one moves up.</p></div></li>
            <li><span>3</span><div><b>Pick up later</b><p>Close it any time. Your place is saved.</p></div></li>
          </ol>
          <button type="button" class="btn btn-primary btn-lg" data-open-pattern>Open in Tracker</button>
          <p class="open-status" aria-live="polite"></p>
        </section>

        ${p.faq?.length ? `<section class="pp-faq no-print" aria-labelledby="faq-h"><h2 id="faq-h">Questions</h2><div class="faq">${p.faq
          .map((q) => `<details class="faq-item"><summary>${esc(q.q)}</summary><p>${esc(q.a)}</p></details>`)
          .join('')}</div></section>` : ''}

        ${p.related?.length ? `<section class="pp-related no-print"><h2>You might also like</h2><ul class="related">${p.related
          .map((r) => `<li><a href="${esc(r.url)}">${esc(r.title)}</a></li>`)
          .join('')}</ul></section>` : ''}

        <script type="application/json" data-tracker>${JSON.stringify(steps).replace(/</g, '\\u003c')}</script>
        ${stitchData}
      </article>
    </main>
    <!--@include footer-->
  </body>
</html>
`;
}

// ---------- Hub-page cards ----------
// A simple card: the product picture on top, the name underneath. Until a real
// photo exists the picture is an SVG illustration (marked "Illustration").

const CARD_BG = { sunflower: 'bg-butter', ball: 'bg-rose', coaster: 'bg-mint', flower: 'bg-lavender' };
export function cardArt(kind) {
  const shadow = '<ellipse cx="120" cy="160" rx="62" ry="8" fill="#000" opacity=".08"/>';
  switch (kind) {
    case 'sunflower': {
      const petals = Array.from({ length: 12 }, (_, i) => `<ellipse cx="0" cy="-42" rx="12" ry="24" transform="rotate(${i * 30})"/>`).join('');
      const seeds = [[-9, -7], [7, -10], [0, 2], [-10, 9], [10, 8], [0, -16], [15, -1], [-15, -2]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3"/>`).join('');
      return `${shadow}<g transform="translate(120 88)"><g fill="#f5c84c" stroke="#d29a1c" stroke-width="2">${petals}</g><circle r="27" fill="#7a4a2a" stroke="#5a3218" stroke-width="2"/><g fill="#5a3218">${seeds}</g></g>`;
    }
    case 'ball': {
      const rows = [-30, -15, 0, 15, 30].map((y) => {
        const w = Math.sqrt(52 * 52 - y * y);
        return `<path d="M${-w + 6} ${y} Q0 ${y + 8} ${w - 6} ${y}" stroke-dasharray="6 6"/>`;
      }).join('');
      return `${shadow}<g transform="translate(120 92)"><circle r="54" fill="#e47c9f" stroke="#b4436c" stroke-width="2.5"/><g fill="none" stroke="#c45a80" stroke-width="3" stroke-linecap="round">${rows}</g><ellipse cx="-18" cy="-26" rx="14" ry="8" fill="#fff" opacity=".35"/></g>`;
    }
    case 'coaster': {
      const ticks = (r, n) => Array.from({ length: n }, (_, i) => `<path d="M0 ${-r + 5}V${-r - 5}" transform="rotate(${(i * 360) / n})"/>`).join('');
      return `${shadow}<g transform="translate(120 90) scale(1 .78)"><circle r="66" fill="#7fbf95" stroke="#4f9467" stroke-width="2.5"/><g fill="none" stroke="#4f9467" stroke-width="2.6" stroke-linecap="round">${ticks(56, 32)}${ticks(40, 24)}${ticks(24, 12)}</g><circle r="9" fill="#4f9467"/></g>`;
    }
    case 'flower': {
      const petals = Array.from({ length: 6 }, (_, i) => `<circle cx="0" cy="-30" r="20" transform="rotate(${i * 60})"/>`).join('');
      return `${shadow}<path d="M120 26c-14 0-14-20 0-20s14 20 0 20Z" fill="none" stroke="#9a8fb0" stroke-width="5"/><path d="M120 26v20" stroke="#a98ad8" stroke-width="4" stroke-dasharray="4 3"/><g transform="translate(120 98)"><g fill="#a98ad8" stroke="#7d5fbf" stroke-width="2">${petals}</g><circle r="17" fill="#f5c84c" stroke="#d29a1c" stroke-width="2"/></g>`;
    }
    default:
      return `${shadow}<circle cx="120" cy="90" r="50" fill="#e47c9f"/>`;
  }
}
// A real photo (added in the admin panel) replaces the illustration.
// A neutral "photo coming soon" picture for patterns without a real photo or a
// matching illustration: a plain yarn ball in the pattern's colour, so the card
// never shows a different project.
export function comingSoonArt(p, cls = '') {
  const a = p.theme?.accent || '#b4436c';
  const bg = p.theme?.cream || '#fbe3ec';
  return `<svg class="${cls}" viewBox="0 0 240 300" role="img" aria-label="Photo of the ${esc(p.title)} coming soon"><rect width="240" height="300" fill="${bg}"/><g transform="translate(120 128)"><circle r="46" fill="${a}" opacity=".9"/><g fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".55"><path d="M-40 -18c22 8 58 8 80 0"/><path d="M-44 4c26 10 62 10 88 0"/><path d="M-36 26c20 8 52 8 72 0"/><path d="M-14 -44c-14 26-14 62 0 88"/></g><path d="M40 30c18 16 30 18 44 10" fill="none" stroke="${a}" stroke-width="3" stroke-linecap="round"/></g><text x="120" y="228" text-anchor="middle" font-family="Nunito, Segoe UI, sans-serif" font-size="17" font-weight="800" fill="#6e5961">Photo coming soon</text></svg>`;
}

// Card picture: the tight product photo, a matching illustration, or "photo coming soon".
function cardPicture(p) {
  const img = p.image || {};
  if (img.type === 'photo' && img.src) {
    return `<div class="pcard-img pcard-photo"><img src="${esc(img.card || img.src)}" alt="${esc(img.alt || p.title)}" width="480" height="600" loading="lazy" decoding="async"></div>`;
  }
  if (img.type === 'none' || !img.art) return `<div class="pcard-img pcard-soon">${comingSoonArt(p)}</div>`;
  return `<div class="pcard-img ${CARD_BG[img.art] || 'bg-rose'}"><svg viewBox="0 0 240 180" aria-hidden="true">${cardArt(img.art)}</svg><span class="pcard-tag">Illustration</span></div>`;
}

const card = (p) => {
  const meta = [p.category, p.level].filter(Boolean).join(' · ');
  return `<a class="pcard" href="/free-patterns/${p.slug}/">${cardPicture(p)}<div class="pcard-body"><div><h3>${esc(p.title)}</h3>${meta ? `<p class="pcard-meta">${esc(meta)}</p>` : ''}</div><span class="pcard-go" aria-hidden="true">→</span></div></a>`;
};

// One card per published pattern. Patterns with a real photo come first, then
// "order" in the JSON, then the title. With a list of slugs: only those
// patterns, photos first, otherwise in the order of the list.
const hasPhoto = (p) => (p.image?.type === 'photo' && p.image.src ? 0 : 1);
export function patternCards(patterns, slugs = null) {
  const pick = slugs ? slugs.map((s) => patterns.find((p) => p.slug === s)).filter(Boolean) : patterns;
  return pick
    .filter((p) => !p.draft)
    .map((p, i) => ({ p, i }))
    .sort((a, b) => hasPhoto(a.p) - hasPhoto(b.p) || (slugs ? a.i - b.i : (a.p.order ?? 99) - (b.p.order ?? 99) || a.p.title.localeCompare(b.p.title)))
    .map(({ p }) => card(p))
    .join('');
}

// Write every page. Returns the warnings so the caller can print them.
// drafts: false (production build) leaves drafts out completely, so a pattern
// saved as a draft in the admin panel is not on the live site at all.
export function generatePatternPages({ drafts = true } = {}) {
  const patterns = loadPatterns();
  const warnings = [];
  for (const p of patterns) {
    warnings.push(...checkCounts(p));
    const dir = path.join(OUT_DIR, p.slug);
    if (p.draft && !drafts) {
      fs.rmSync(dir, { recursive: true, force: true });
      continue;
    }
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'index.html');
    const html = renderPattern(p);
    // Only write when changed, so the dev server doesn't reload for nothing.
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== html) fs.writeFileSync(file, html);
  }
  for (const w of warnings) console.warn(`\x1b[33m[patterns] stitch count check: ${w}\x1b[0m`);
  return { patterns, warnings };
}
