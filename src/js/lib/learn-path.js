// "Learn to crochet" page: tick off steps of the beginner path.
// Ticks are saved in this browser only (localStorage), like everything else on the site.
const KEY = 'ct-learn-done';

function load() {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) || '[]'));
  } catch {
    return new Set();
  }
}

function save(done) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...done]));
  } catch {}
}

export function initLearnPath(root) {
  const steps = [...root.querySelectorAll('[data-learn]')];
  const done = load();
  const box = document.querySelector('[data-learn-progress]');
  const count = box?.querySelector('[data-learn-count]');
  const total = box?.querySelector('[data-learn-total]');
  const bar = box?.querySelector('.lp-bar i');
  const next = box?.querySelector('[data-learn-next]');

  const render = () => {
    let n = 0;
    for (const li of steps) {
      const on = done.has(li.dataset.learn);
      if (on) n++;
      li.classList.toggle('is-done', on);
      const btn = li.querySelector('.lp-tick');
      btn.setAttribute('aria-pressed', String(on));
      btn.querySelector('span').textContent = on ? 'Done ✓' : 'Done';
      btn.setAttribute('aria-label', `${on ? 'Done: ' : 'Mark as done: '}${li.querySelector('h3').textContent.trim()}`);
    }
    if (!box) return;
    box.hidden = false;
    count.textContent = n;
    total.textContent = steps.length;
    bar.style.width = `${(n / steps.length) * 100}%`;
    // "Continue" jumps to the first step not ticked yet (only once something is ticked).
    const first = steps.find((li) => !done.has(li.dataset.learn));
    if (next) {
      next.hidden = !n || !first;
      if (first) next.href = `#learn-${first.dataset.learn}`;
    }
  };

  for (const li of steps) {
    li.id = `learn-${li.dataset.learn}`;
    li.querySelector('.lp-tick').addEventListener('click', () => {
      const id = li.dataset.learn;
      done.has(id) ? done.delete(id) : done.add(id);
      save(done);
      render();
    });
  }
  render();
}
