// Homepage hero: an animated phone that gives a short tour of the site.
// Scenes: 1. Learn stitches: home → stitch lessons → a lesson with loop checks
//         2. Free patterns: menu → pattern list → a pattern, tap a stitch word
//         3. Track rounds: Open in Tracker → tap Done → pattern finished
// A caption at the bottom says what the visitor is looking at. It pauses when
// the phone is off screen or the tab is hidden, and stays a still picture
// (the home screen in the HTML) for people who prefer reduced motion.

const screen = document.querySelector('[data-demo]');
if (screen) init(screen);

function init(screen) {
  const stage = screen.closest('.stage');
  const phone = screen.closest('.phone');
  const steps = [...stage.querySelectorAll('.demo-steps li')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const patternCount = Number(screen.dataset.patterns) || 20;

  // Gentle 3D tilt that follows the mouse (desktop only).
  if (!reduce && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    stage.addEventListener('pointermove', (e) => {
      const r = phone.getBoundingClientRect();
      const x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / r.width));
      const y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / r.height));
      phone.style.setProperty('--ry', `${(x * 9).toFixed(2)}deg`);
      phone.style.setProperty('--rx', `${(-y * 6).toFixed(2)}deg`);
    });
    stage.addEventListener('pointerleave', () => {
      phone.style.setProperty('--ry', '0deg');
      phone.style.setProperty('--rx', '0deg');
    });
  }

  if (reduce) return; // keep the static home screen from the HTML

  // ---- Pause / resume ----
  let onScreen = true;
  let wake = null;
  const resume = () => {
    if (onScreen && !document.hidden && wake) { wake(); wake = null; }
  };
  new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; resume(); }).observe(phone);
  document.addEventListener('visibilitychange', resume);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function wait(ms) {
    await sleep(ms);
    while (!onScreen || document.hidden) await new Promise((r) => { wake = r; });
  }

  const q = (sel) => screen.querySelector(sel);
  const setStep = (n) => steps.forEach((li) => li.classList.toggle('is-active', Number(li.dataset.step) === n));

  // ---- The "finger" that taps things, and the guide caption ----
  const finger = document.createElement('div');
  finger.className = 'd-finger';
  const guide = document.createElement('div');
  guide.className = 'd-guide';
  let listShift = 0;

  function pos(el) {
    let x = 0;
    let y = 0;
    for (let n = el; n && n !== screen; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    if (el.closest('.d-list')) y -= listShift;
    return { x: x + el.offsetWidth / 2 - 19, y: y + el.offsetHeight / 2 - 19 };
  }
  async function tap(el, { move = 650, hold = 160 } = {}) {
    const p = pos(el);
    finger.style.transform = `translate(${p.x}px, ${p.y}px)`;
    finger.classList.add('is-on');
    await wait(move);
    finger.classList.remove('is-tap');
    void finger.offsetWidth; // restart the ripple
    finger.classList.add('is-tap');
    el.classList.add('is-pressed');
    await wait(hold);
    el.classList.remove('is-pressed');
  }
  const hideFinger = () => finger.classList.remove('is-on');

  async function say(text, { top = false } = {}) {
    if (guide.classList.contains('is-on')) {
      guide.classList.remove('is-on');
      await wait(220);
    }
    guide.textContent = text;
    guide.classList.toggle('is-top', top);
    guide.classList.add('is-on');
  }

  // One website screen: the site header, a "you are here" line, then content.
  function page(crumb, body) {
    screen.innerHTML = `
      <div class="d-app d-site is-enter">
        <div class="d-bar"><span>🧶 Crochet Tracker</span><span class="d-menu">☰</span></div>
        <div class="d-crumb">${crumb}</div>
        ${body}
      </div>`;
    screen.append(finger, guide);
  }

  // ---- Scene 1: learn stitches ----
  async function sceneLearn() {
    setStep(1);
    page('Home', `
      <div class="d-h">Learn to crochet, <em>stitch by stitch</em></div>
      <div class="d-sub">Free lessons and patterns</div>
      <div class="d-tiles">
        <div class="d-tile" style="animation-delay:80ms"><i class="bg-rose">📘</i><span><b>Stitch lessons</b><small>14 lessons, step by step</small></span></div>
        <div class="d-tile" style="animation-delay:170ms"><i class="bg-butter">🌸</i><span><b>Free patterns</b><small>${patternCount} patterns + free PDF</small></span></div>
        <div class="d-tile" style="animation-delay:260ms"><i class="bg-sky">🔤</i><span><b>Abbreviations</b><small>US &amp; UK terms</small></span></div>
        <div class="d-tile" style="animation-delay:350ms"><i class="bg-mint">✅</i><span><b>Free tracker</b><small>Never lose your round</small></span></div>
      </div>`);
    await wait(500);
    await say("Here's what you'll find on the site");
    await wait(2000);

    await say('📘 Start with the stitch lessons');
    await wait(700);
    await tap(q('.d-tile'));
    hideFinger();
    const lessons = ['Chain', 'Slip stitch', 'Single crochet', 'Half double crochet', 'Double crochet', 'Magic ring', 'Increase'];
    page('Home › <b>Stitches</b>', `
      <div class="d-h">Stitch lessons</div>
      <div class="d-list2">${lessons.map((n, i) => `<div class="d-lesson" style="animation-delay:${60 + i * 70}ms"><span>${i + 1}</span>${n}</div>`).join('')}</div>`);
    await say('14 lessons, in the order to learn them');
    await wait(2000);
    await tap(q('.d-lesson:nth-child(5)'));
    hideFinger();

    const dc = [
      ['Yarn over', '2 loops'],
      ['Insert into the 3rd chain', 'Still 2 loops'],
      ['Yarn over, pull up a loop', '3 loops'],
      ['Yarn over, pull through 2', '2 loops'],
      ['Yarn over, pull through the last 2', '1 loop'],
      ['Chain 2, turn, next row', '13 dc'],
    ];
    page('Stitches › <b>Double crochet</b>', `
      <div class="d-h">Double Crochet (dc)</div>
      <div class="d-scroll"><div>${dc.map(([t, c], i) => `<div class="d-step"><span>${i + 1}</span>${t}<em class="d-chk">✓ ${c}</em></div>`).join('')}</div></div>`);
    await say('Short steps, with a loop check after each');
    const cards = [...screen.querySelectorAll('.d-step')];
    for (const [i, c] of cards.entries()) {
      c.classList.add('is-in');
      if (i === 3) q('.d-scroll > div').style.transform = 'translateY(-150px)';
      await wait(520);
    }
    await wait(1300);
  }

  // ---- Scene 2: free patterns ----
  async function scenePatterns() {
    setStep(2);
    await say('Use the menu to go anywhere');
    await wait(500);
    await tap(q('.d-menu'));
    q('.d-site').insertAdjacentHTML('beforeend', `
      <div class="d-nav"><span>Stitches</span><span>Free Patterns</span><span>Abbreviations</span><span>Guides</span><span>Tracker</span></div>`);
    await wait(700);
    await tap(q('.d-nav span:nth-child(2)'));
    hideFinger();

    const pats = [['🌻', 'Mini Sunflower', 'bg-butter'], ['🧶', 'Amigurumi Ball', 'bg-rose'], ['🍅', 'Tomato Keychain', 'bg-peach'], ['🐻', 'Mini Bear', 'bg-lavender']];
    page('Home › <b>Free Patterns</b>', `
      <div class="d-h">Free crochet patterns</div>
      <div class="d-pgrid">${pats.map(([e, n, bg], i) => `<div class="d-pcard" style="animation-delay:${60 + i * 90}ms"><i class="${bg}">${e}</i><b>${n}</b><small>Free PDF</small></div>`).join('')}</div>`);
    await say(`${patternCount} free patterns, each with a free PDF`);
    await wait(2200);
    await tap(q('.d-pcard:nth-child(2)'));
    hideFinger();

    page('Free Patterns › <b>Amigurumi Ball</b>', `
      <div class="d-h">Little Amigurumi Ball</div>
      <div class="d-info"><span><b>Easy</b>Level</span><span><b>3.5 mm</b>Hook</span><span><b>US</b>Terms</span></div>
      <div class="d-btns"><span>⬇ Free PDF</span><span class="d-go">Open in Tracker</span></div>
      <div class="d-rows">
        <div style="animation-delay:80ms"><b>R1</b><span>6 <u class="d-w">sc</u> in <u class="d-w">MR</u></span><i>(6)</i></div>
        <div style="animation-delay:160ms"><b>R2</b><span><u class="d-w">inc</u> x6</span><i>(12)</i></div>
        <div style="animation-delay:240ms"><b>R3</b><span>(<u class="d-w">sc</u>, <u class="d-w">inc</u>) x6</span><i>(18)</i></div>
        <div style="animation-delay:320ms"><b>R4</b><span>(2 <u class="d-w">sc</u>, <u class="d-w">inc</u>) x6</span><i>(24)</i></div>
      </div>
      <div class="d-sheet"><b>inc · Increase</b><p>Make 2 stitches in the same stitch.</p><span>Full lesson →</span></div>`);
    await say('Every round written out, with stitch counts');
    await wait(2100);
    await say("Don't know a stitch? Tap the word");
    await wait(400);
    await tap(q('.d-rows div:nth-child(2) .d-w'));
    q('.d-sheet').classList.add('is-on');
    await wait(2300);
    q('.d-sheet').classList.remove('is-on');
    await say('Print the PDF, or follow it in the tracker');
    await wait(1100);
    await tap(q('.d-go'));
    hideFinger();
  }

  // ---- Scene 3: the tracker ----
  const ROUNDS = [['6 sc in MR', 6], ['inc x6', 12], ['(sc, inc) x6', 18], ['(2 sc, inc) x6', 24], ['sc around', 24]];
  const TOTAL = ROUNDS.length;
  let cur = 0;

  function renderWork() {
    listShift = 0;
    screen.innerHTML = `
      <div class="d-app is-enter">
        <div class="d-top"><span>‹ Amigurumi Ball</span><span class="d-pill">◎ Focus</span></div>
        <div class="d-meta"><span class="d-count"></span><span class="d-pct"></span></div>
        <div class="d-progress"><span></span></div>
        <div class="d-view"><div class="d-list">${ROUNDS.map(
          ([ins, n], i) => `<div class="d-round${i === TOTAL - 1 ? ' is-last' : ''}">
            <div class="d-head"><b>Round ${i + 1}</b><span class="d-last">Last round!</span><i>(${n})</i></div>
            <div class="d-ins">${ins}</div>
            <div class="d-extra"><div><div class="d-counter"><span>−</span><strong>0</strong><span class="d-plus">+</span></div></div></div>
          </div>`,
        ).join('')}</div></div>
        <div class="d-done"></div>
      </div>`;
    screen.append(finger, guide);
    update();
  }

  function update() {
    const cards = [...screen.querySelectorAll('.d-round')];
    cards.forEach((c, i) => {
      c.classList.toggle('is-done', i < cur);
      c.classList.toggle('is-current', i === cur);
    });
    q('.d-count').textContent = `${cur} / ${TOTAL} rounds`;
    q('.d-pct').textContent = `${Math.round((cur / TOTAL) * 100)}%`;
    q('.d-progress span').style.width = `${(cur / TOTAL) * 100}%`;
    const btn = q('.d-done');
    btn.classList.toggle('is-finish', cur === TOTAL - 1);
    btn.textContent = cur >= TOTAL ? '✓ Pattern finished' : cur === TOTAL - 1 ? 'Finish 🎉' : `✓ Done · Round ${cur + 1}`;
    // Keep one finished round visible above the current one.
    setTimeout(() => {
      const anchor = cards[Math.max(0, Math.min(cur, TOTAL - 1) - 1)];
      listShift = cur >= 2 ? anchor.offsetTop - 2 : 0;
      q('.d-list').style.transform = `translateY(${-listShift}px)`;
    }, 420);
  }

  async function countStitches(n) {
    for (let i = 1; i <= n; i++) {
      await tap(q('.is-current .d-plus'), { move: i === 1 ? 650 : 120, hold: 90 });
      const s = q('.is-current .d-counter strong');
      s.textContent = i;
      s.classList.remove('is-bump');
      void s.offsetWidth;
      s.classList.add('is-bump');
    }
  }

  async function done() {
    await tap(q('.d-done'));
    cur++;
    update();
  }

  async function sceneTrack() {
    setStep(3);
    cur = 0;
    renderWork();
    await say('Every round becomes a card', { top: true });
    await wait(1500);
    await say('Tap Done after each round', { top: true });
    await done();
    await wait(800);
    await done();
    await wait(800);
    await say('Count stitches inside the round', { top: true });
    await countStitches(5);
    await wait(300);
    await done();
    await wait(700);
    await say('Your place is saved, even if you close it', { top: true });
    await done();
    await wait(1100);
    await done();
    hideFinger();
    guide.classList.remove('is-on');
    confetti();
    await wait(500);
    screen.insertAdjacentHTML('beforeend', `<div class="d-finish"><strong>🎉</strong><b>Pattern finished!</b><span>Your first project is done</span></div>`);
    await wait(3000);
  }

  function confetti() {
    const colors = ['#b4436c', '#e88b5a', '#f5c84c', '#3d7a50', '#8a6fd1', '#f19bbb'];
    for (let i = 0; i < 34; i++) {
      const c = document.createElement('span');
      c.className = 'd-confetti';
      c.style.background = colors[i % colors.length];
      c.style.setProperty('--x', `${Math.round((Math.random() - 0.5) * 260)}px`);
      c.style.setProperty('--y', `${-Math.round(180 + Math.random() * 230)}px`);
      c.style.setProperty('--r', `${Math.round((Math.random() - 0.5) * 900)}deg`);
      c.style.animationDelay = `${Math.round(Math.random() * 150)}ms`;
      screen.append(c);
    }
  }

  async function loop() {
    await wait(1300); // let the phone fly in first
    for (;;) {
      await sceneLearn();
      await scenePatterns();
      await sceneTrack();
      screen.classList.add('is-fading');
      await wait(550);
      screen.classList.remove('is-fading');
      guide.classList.remove('is-on');
    }
  }
  loop();
}
