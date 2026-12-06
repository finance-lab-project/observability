import { deliveryMeasures, deliveryLabels, scoreStudy } from './measurements.mjs';
import { reference } from './reference.js';
import { duration, events, get, loadTrace, otlp, seconds } from './evidence.js';
const $ = (id) => document.getElementById(id);
const clock = (iso) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour12: false, timeZone: 'UTC' }) + ' UTC';
const labels = {
  work: 'Implementation',
  review: 'Review',
  ci: 'CI',
  merge: 'Merge',
  deploy: 'Production',
};
let trace = reference,
  timeline = events(trace),
  selected = 'review',
  cursor = null,
  controller,
  generation = 0;
const cache = new Map([['observability#5', reference]]);
const option = (value, title) => new Option(title, String(value));
const el = (tag, txt, cls) => {
  const n = document.createElement(tag);
  if (txt != null) n.textContent = txt;
  if (cls) n.className = cls;
  return n;
};
function link(label, url) {
  const a = el('a', label);
  a.href = url;
  return a;
}
function row(label, left, width, value, accent = false, url = null) {
  const n = el('div', null, 'barrow'),
    track = el('span', null, 'track'),
    bar = el('i', null, accent ? 'amber' : '');
  bar.style.left = Math.min(100, Math.max(0, left)) + '%';
  bar.style.width = Math.min(100 - left, Math.max(0.6, width)) + '%';
  track.append(bar);
  n.append(url ? link(label, url) : el('span', label), track, el('b', value));
  return n;
}
function ciResult(jobs, has, runs) {
  if (!jobs.length && !runs.length) return 'Unobserved';
  const states = [...runs, ...jobs.map((j) => (has(j.end) ? j.state : 'running'))];
  if (
    states.some((s) => ['failure', 'timed_out', 'action_required', 'startup_failure'].includes(s))
  )
    return 'Failed';
  if (states.includes('cancelled')) return 'Cancelled';
  if (states.includes('running')) return 'Running';
  if (states.includes('pending')) return 'Pending';
  if (states.every((s) => s === 'skipped')) return 'Skipped';
  if (
    states.includes('success') &&
    states.every((s) => ['success', 'skipped', 'neutral'].includes(s))
  )
    return 'Success';
  return 'Other outcome';
}
function render() {
  const index = cursor == null ? timeline.length - 1 : Math.min(cursor, timeline.length - 1),
    visible = timeline.slice(0, index + 1);
  const eventTime = Date.parse(visible.at(-1).at);
  const activeLatest = cursor === null && trace.jobs.some((j) => !j.end) && trace.observedAt;
  const until = activeLatest ? Math.max(eventTime, Date.parse(trace.observedAt)) : eventTime;
  const has = (stamp) => stamp && Date.parse(stamp) <= until;
  const commits = trace.commits.filter((c) => has(c.at)),
    reviews = trace.reviews.filter((r) => has(r.at));
  const jobs = trace.jobs
    .filter((j) => has(j.start))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const newestCommit = cursor === null ? trace.headSha : commits.at(-1)?.sha;
  const cj = jobs.filter((j) => j.type === 'ci' && j.sha === newestCommit),
    rj = jobs.filter((j) => j.type === 'review');
  const loops = reviews.filter(
    (r, i) =>
      ['COMMENTED', 'CHANGES_REQUESTED'].includes(r.state) &&
      commits.some(
        (c) =>
          Date.parse(c.at) > Date.parse(r.at) &&
          (!reviews[i + 1] || Date.parse(c.at) < Date.parse(reviews[i + 1].at)),
      ),
  ).length;
  const values = {
    work: commits.length + ' commits',
    review: reviews.length
      ? reviews.at(-1).state.toLowerCase().replaceAll('_', ' ')
      : rj.length
        ? 'Job observed'
        : 'Unobserved',
    ci: ciResult(cj, has, cursor === null ? trace.headCi || [] : []),
    merge: has(trace.merged) ? 'Merged' : has(trace.closed) ? 'Closed' : 'Awaiting merge',
    deploy: 'No linked receipt',
  };
  for (const b of document.querySelectorAll('[data-step]')) {
    const k = b.dataset.step;
    b.querySelector('small').textContent = values[k];
    b.setAttribute('aria-pressed', String(k === selected));
    b.dataset.tone = !visible.some((e) => e.phase === k)
      ? 'unknown'
      : /failed|changes requested|cancelled/i.test(values[k])
        ? 'failed'
        : /pending|running|commented|job observed/i.test(values[k])
          ? 'active'
          : 'observed';
  }
  $('loop-edge').style.display = loops ? '' : 'none';
  $('loop-label').hidden = !loops;
  $('loop-label').textContent = loops + ' review-to-revision ' + (loops === 1 ? 'loop' : 'loops');
  $('pr-state').textContent = trace.merged ? 'Merged' : trace.closed ? 'Closed' : 'Open';
  $('trace-title').textContent = trace.title;
  $('pr-url').textContent = trace.repository + ' #' + trace.number + ' ↗';
  $('pr-url').href = trace.url;
  $('elapsed').textContent = trace.closed ? duration(seconds(trace.opened, trace.closed)) : 'Open';
  $('commits').textContent = trace.commits.length;
  $('reviews').textContent = trace.jobs.filter((j) => j.type === 'review').length;
  $('ci').textContent = trace.jobs.filter((j) => j.type === 'ci').length;
  $('cursor').max = timeline.length - 1;
  $('cursor').value = index;
  $('cursor').setAttribute('aria-valuetext', 'Event ' + (index + 1) + ' of ' + timeline.length);
  $('cursor-label').textContent =
    'Event ' +
    (index + 1) +
    ' of ' +
    timeline.length +
    ' · ' +
    clock(visible.at(-1).at) +
    ' · ' +
    visible.at(-1).label +
    (activeLatest ? ' · Jobs observed through ' + clock(trace.observedAt) : '');
  $('detail-title').textContent = labels[selected] + ' events';
  const detail = $('detail');
  detail.replaceChildren();
  const stage = visible.filter((e) => e.phase === selected);
  for (const e of stage) {
    const block = el('div', null, 'event');
    block.append(el('small', clock(e.at)), link(e.label, e.url));
    detail.append(block);
  }
  if (!stage.length)
    detail.append(
      el(
        'p',
        selected === 'deploy'
          ? 'No public production receipt is linked to this PR.'
          : 'No event recorded at this point in the replay.',
        'fine',
      ),
    );
  const start = Math.min(Date.parse(trace.opened), ...visible.map((e) => Date.parse(e.at))),
    range = Math.max(1, until - start);
  const wf = $('waterfall');
  wf.replaceChildren();
  const sequence = { ci: 0, review: 0 };
  for (const j of jobs) {
    const a = Date.parse(j.start),
      b = has(j.end) ? Date.parse(j.end) : until;
    wf.append(
      row(
        (j.type === 'ci' ? 'CI ' : 'Review ') + ++sequence[j.type],
        (100 * (a - start)) / range,
        (100 * (b - a)) / range,
        duration((b - a) / 1000),
        j.type === 'review',
        j.url,
      ),
    );
  }
  if (!jobs.length) wf.append(el('p', 'No runner intervals recorded at this point.', 'fine'));
  const firstReview = rj.find((j) => Date.parse(j.start) >= Date.parse(trace.opened));
  $('gap').textContent = firstReview
    ? 'PR opened to first observed review job · ' +
      duration(seconds(trace.opened, firstReview.start))
    : '';
}
function show(t) {
  trace = t;
  timeline = events(t);
  cursor = null;
  render();
}
async function refresh(choose = false) {
  const seq = ++generation;
  if (controller) controller.abort();
  const local = new AbortController();
  controller = local;
  const timeout = setTimeout(() => local.abort(), 15000);
  const repo = $('repo').value,
    wanted = Number($('pull').value);
  $('fresh').textContent = 'Checking public GitHub records…';
  try {
    const prs = await get(
      repo,
      'pulls?state=all&sort=updated&direction=desc&per_page=20',
      local.signal,
    );
    if (seq !== generation) return;
    const options = prs.map((p) =>
      option(p.number, '#' + p.number + ' · ' + p.title.replace(/^\[Codex\]\s*/i, '')),
    );
    if (repo === 'observability' && !prs.some((p) => p.number === 5))
      options.push(option(5, '#5 · Monitoring migration'));
    if (
      !choose &&
      Number.isSafeInteger(wanted) &&
      wanted > 0 &&
      !options.some((o) => o.value === String(wanted))
    ) {
      const saved = cache.get(repo + '#' + wanted);
      options.push(option(wanted, '#' + wanted + (saved ? ' · ' + saved.title : '')));
    }
    if (!options.length) throw Error('No public PRs in this repository');
    $('pull').replaceChildren(...options);
    if (!choose && options.some((o) => o.value === String(wanted)))
      $('pull').value = String(wanted);
    const n = Number($('pull').value),
      key = repo + '#' + n;
    const t = await loadTrace(repo, n, local.signal, cache.get(key));
    if (seq !== generation) return;
    cache.set(key, t);
    $('pull').selectedOptions[0].textContent = '#' + n + ' · ' + t.title;
    show(t);
    $('fresh').textContent =
      'GitHub checked ' +
      t.observedAt.slice(0, 19).replace('T', ' ') +
      ' UTC · updates every 10 min while open.' +
      (t.partial
        ? ' History is capped at 100 commits, 100 reviews, 50 listed runs, eight matching runs and 100 jobs per run.'
        : '');
  } catch (e) {
    if (seq !== generation) return;
    const requested = repo + '#' + Number($('pull').value);
    const saved = cache.get(requested);
    if (saved && !choose) show(saved);
    if ($('repo').value !== trace.repository) $('pull').replaceChildren();
    $('repo').value = trace.repository;
    if (![...$('pull').options].some((o) => o.value === String(trace.number)))
      $('pull').add(option(trace.number, '#' + trace.number + ' · ' + trace.title));
    $('pull').value = String(trace.number);
    $('fresh').textContent =
      (e.name === 'AbortError' ? 'GitHub refresh timed out' : e.message) +
      '. Showing saved evidence for ' +
      trace.repository +
      ' #' +
      trace.number +
      '.';
  } finally {
    clearTimeout(timeout);
  }
}
for (const b of document.querySelectorAll('[data-step]'))
  b.addEventListener('click', () => {
    selected = b.dataset.step;
    render();
  });
$('repo').addEventListener('change', () => refresh(true));
$('pull').addEventListener('change', () => refresh());
$('refresh').addEventListener('click', () => refresh());
$('cursor').addEventListener('input', (e) => {
  cursor = Number(e.target.value);
  render();
});
$('latest').addEventListener('click', () => {
  cursor = null;
  render();
});
function downloadTrace(data, filename) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(otlp(data), null, 2)], { type: 'application/json' }),
  );
  const a = el('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
$('export').addEventListener('click', () => downloadTrace(trace, trace.repository + '-pr-' + trace.number + '-otlp.json'));
const benchmarks = [
  ['Year Summary', 26.462, 39.205],
  ['History', 9.991, 13.044],
  ['Month', 9.14, 11.766],
  ['Investments', 5.056, 7.958],
  ['Settings', 4.417, 7.624],
  ['FIRE', 3.784, 5.507],
  ['Health probe', 2.325, 3.71],
];
function latency(p) {
  const i = p === 'p50' ? 1 : 2,
    host = $('latency');
  host.replaceChildren();
  for (const r of [...benchmarks].sort((a, b) => b[i] - a[i])) {
    const n = row(r[0], 0, (100 * r[i]) / 40, r[i].toFixed(1) + ' ms');
    n.className = 'latrow';
    host.append(n);
  }
  for (const b of document.querySelectorAll('[data-percentile]'))
    b.setAttribute('aria-pressed', String(b.dataset.percentile === p));
}
for (const b of document.querySelectorAll('[data-percentile]'))
  b.addEventListener('click', () => latency(b.dataset.percentile));
render();
latency('p95');
refresh();
setInterval(() => {
  if (document.visibilityState === 'visible') refresh();
}, 600000);

async function loadPublishedMeasurements() {
  const read = async (file) => {
    const res = await fetch(new URL(file, import.meta.url), { credentials: 'omit' });
    if (!res.ok) throw new Error('Could not load public measurement records');
    return res.json();
  };
  const [cohort, study] = await Promise.all([read('./delivery-cohort.json'), read('./context-study.json')]);
  const delivery = deliveryMeasures(cohort.deployments);
  for (const [metric, [value, coverage]] of Object.entries(deliveryLabels(delivery, duration))) {
    const node = $('delivery-' + metric);
    node.textContent = value;
    node.nextElementSibling.textContent = coverage;
  }
  for (const [condition, results] of Object.entries(scoreStudy(study))) {
    const node = $(condition + '-study');
    node.textContent = results.exact + '/' + results.attempts + ' exact answers';
    node.nextElementSibling.textContent = results.bytes.toLocaleString('en-US') + ' bytes of task text';
  }
}
loadPublishedMeasurements().catch(() => {
  // The visible links offer the evidence directly when a public JSON request fails.
});

async function renderHandoff() {
  const response = await fetch(new URL('./copilot-handoff.json', import.meta.url), { credentials: 'omit' });
  if (!response.ok) throw new Error('Handoff unavailable');
  const record = await response.json();
  const total = seconds(record.opened, record.closed);
  for (const stage of record.stages) {
    const elapsed = seconds(stage.start, stage.end);
    $('handoff-waterfall').append(row(stage.name, 100 * seconds(record.opened, stage.start) / total,
      100 * elapsed / total, duration(elapsed), stage.stage === 'human_wait', stage.url));
  }
  for (const event of record.events) {
    const item = el('li');
    item.append(link(event.at.replace('T', ' ').replace('Z', ' UTC') + ' · ' + event.reason.replaceAll('_', ' '), event.url));
    $('handoff-events').append(item);
  }
  $('handoff-export').disabled = false;
  $('handoff-export').addEventListener('click', () => downloadTrace(record, 'finance-lab-issue-249-otlp.json'));
}
renderHandoff().catch(() => {
  $('handoff-waterfall').textContent = 'Could not load the handoff. The source links below include the recorded times.';
});
