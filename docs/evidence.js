const ORG = 'finance-lab-project';
export const repositories = [
  'observability',
  'backend',
  'frontend',
  'product',
  'docs',
  'finance-lab',
  '.github',
];
const api = 'https://api.github.com/repos/' + ORG + '/';
export const web = 'https://github.com/' + ORG + '/';
export const seconds = (a, b) => (Date.parse(b) - Date.parse(a)) / 1000;
export function duration(n) {
  if (!Number.isFinite(n) || n < 0) return 'Unknown';
  const s = Math.round(n);
  if (s < 60) return s + 's';
  if (s >= 3600) return Math.floor(s / 3600) + 'h ' + Math.floor((s % 3600) / 60) + 'm';
  return Math.floor(s / 60) + 'm ' + (s % 60) + 's';
}
export async function get(repo, path, signal) {
  if (!repositories.includes(repo)) throw Error('Unsupported repository');
  const res = await fetch(api + repo + '/' + path, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal,
  });
  if (!res.ok)
    throw Error(
      res.status === 403 || res.status === 429
        ? 'GitHub access or rate limit'
        : 'GitHub HTTP ' + res.status,
    );
  return res.json();
}
export async function loadTrace(repo, number, signal, previous) {
  if (!Number.isSafeInteger(number) || number < 1) throw Error('Invalid PR number');
  const path = 'pulls/' + number;
  const [pr, cs, rs, workTimeline] = await Promise.all([
    get(repo, path, signal),
    get(repo, path + '/commits?per_page=100', signal),
    get(repo, path + '/reviews?per_page=100', signal),
    get(repo, 'issues/' + number + '/timeline?per_page=100', signal).catch((error) => {
      if (signal.aborted) throw error;
      return null;
    }),
  ]);
  const commits = cs.map((c) => ({
    sha: c.sha,
    at: c.commit.author.date,
    actor: /^co-authored-by:\s*codex\b/im.test(c.commit.message) ? 'Codex' : 'Contributor',
    url: web + repo + '/commit/' + c.sha,
  }));
  const reviews = rs
    .filter((r) => r.submitted_at)
    .map((r) => ({
      at: r.submitted_at,
      actor: /copilot/i.test(r.user?.login) ? 'Copilot' : 'Reviewer',
      state: r.state,
      url: web + repo + '/pull/' + number + '#pullrequestreview-' + r.id,
    }));
  const listing = await get(
    repo,
    'actions/runs?branch=' + encodeURIComponent(pr.head.ref) + '&per_page=50',
    signal,
  );
  const shas = new Set(commits.map((c) => c.sha));
  shas.add(pr.head.sha);
  const eligible = listing.workflow_runs.filter(
    (r) => shas.has(r.head_sha) && ['pull_request', 'dynamic'].includes(r.event),
  );
  let jobsTruncated = false;
  const work = await Promise.all(
    eligible.slice(0, 8).map(async (r) => {
      const known = previous?.jobs.filter(
        (j) => j.run === r.id && j.version === r.updated_at && j.completeRun,
      );
      if (r.status === 'completed' && known?.length) return known;
      const raw = await get(repo, 'actions/runs/' + r.id + '/jobs?per_page=100', signal);
      if (raw.total_count > raw.jobs.length) jobsTruncated = true;
      return raw.jobs
        .filter((j) => j.started_at)
        .map((j) => ({
          run: r.id,
          version: r.updated_at,
          sha: r.head_sha,
          completeRun: r.status === 'completed' && raw.total_count <= raw.jobs.length,
          type: /copilot.*review/i.test(r.name) ? 'review' : 'ci',
          start: j.started_at,
          end: j.completed_at,
          state: j.conclusion || j.status,
          url: web + repo + '/actions/runs/' + r.id + '/job/' + j.id,
        }));
    }),
  );
  return {
    repository: repo,
    number,
    title: pr.title.replace(/^\[Codex\]\s*/i, ''),
    url: web + repo + '/pull/' + number,
    opened: pr.created_at,
    closed: pr.closed_at,
    merged: pr.merged_at,
    headSha: pr.head.sha,
    headCi: eligible
      .filter((r) => r.head_sha === pr.head.sha && !/copilot.*review/i.test(r.name))
      .map((r) => (r.status === 'completed' ? r.conclusion || 'unknown' : 'pending')),
    commits,
    reviews,
    ...providerWork(repo, number, workTimeline || []),
    jobs: work.flat(),
    observedAt: new Date().toISOString(),
    partial:
      !workTimeline || workTimeline.length === 100 || jobsTruncated ||
      pr.commits > 100 ||
      rs.length === 100 ||
      eligible.length > 8 ||
      listing.workflow_runs.length === 50,
  };
}
export function providerWork(repo, number, timeline) {
  const providerEvents = [], stages = [];
  let start = null;
  for (const e of timeline) {
    if (!['copilot_work_started', 'copilot_work_finished'].includes(e.event) ||
        !Number.isFinite(Date.parse(e.created_at))) continue;
    const url = Number.isSafeInteger(e.id) ?
      api + repo + '/issues/events/' + e.id : web + repo + '/pull/' + number;
    const began = e.event === 'copilot_work_started';
    providerEvents.push({ at: e.created_at, phase: 'work', label: began ? 'Copilot work started' : 'Copilot work finished', url });
    if (began) {
      start = e.created_at;
    } else {
      if (start && seconds(start, e.created_at) >= 0)
        stages.push({ name: 'Copilot work session', stage: 'active', source: 'github_copilot_work_events',
          start, end: e.created_at, url });
      start = null;
    }
  }
  return { providerEvents, stages };
}
export function events(t) {
  const list = [{ at: t.opened, phase: 'pr', label: 'Pull request opened', url: t.url }, ...(t.providerEvents || [])];
  for (const c of t.commits)
    list.push({ at: c.at, phase: 'work', label: c.actor + ' · commit recorded', url: c.url });
  for (const r of t.reviews)
    list.push({
      at: r.at,
      phase: 'review',
      label: r.actor + ' · ' + r.state.toLowerCase().replaceAll('_', ' '),
      url: r.url,
    });
  for (const j of t.jobs) {
    list.push({ at: j.start, phase: j.type, label: 'Runner started', url: j.url });
    if (j.end) list.push({ at: j.end, phase: j.type, label: 'Runner · ' + j.state, url: j.url });
  }
  if (t.closed)
    list.push({
      at: t.closed,
      phase: 'merge',
      label: t.merged ? 'Merged' : 'Closed without merge',
      url: t.url,
    });
  return list.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
function hexId(bytes) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}
export function otlp(t) {
  const traceId = hexId(16),
    parent = hexId(8);
  const ns = (date) => (BigInt(Date.parse(date)) * 1000000n).toString();
  const attr = (key, value) => ({ key, value: { stringValue: String(value) } });
  const make = (id, name, start, end, labels) => ({
    traceId,
    spanId: id,
    name,
    kind: 1,
    startTimeUnixNano: ns(start),
    endTimeUnixNano: ns(end),
    attributes: labels,
  });
  const jobs = t.jobs.filter((j) => j.end && seconds(j.start, j.end) >= 0);
  const stages = (t.stages || []).filter((stage) => stage.end && seconds(stage.start, stage.end) >= 0);
  const marks = [
    t.opened,
    ...(t.closed ? [t.closed] : []),
    ...jobs.flatMap((j) => [j.start, j.end]),
    ...stages.flatMap((stage) => [stage.start, stage.end]),
  ].sort((a, b) => Date.parse(a) - Date.parse(b));
  const root = make(parent, t.repository + ' PR #' + t.number, marks[0], marks[marks.length - 1], [
    attr('vcs.change.url', t.url),
    attr('finance_lab.source', 'reconstructed_public_github_events'),
    ...(t.headSha ? [attr('vcs.ref.head.revision', t.headSha)] : []),
    ...(t.issue ? [attr('finance_lab.issue', t.issue)] : []),
    attr('finance_lab.pr.state', t.merged ? 'merged' : t.closed ? 'closed' : 'open'),
  ]);
  if (t.events) root.events = t.events.map((event) => ({
    name: event.reason, timeUnixNano: ns(event.at),
    attributes: [attr('finance_lab.stage', event.stage), attr('finance_lab.evidence.url', event.url)],
  }));
  const spans = [
    root,
    ...stages.map((stage) => ({
      ...make(hexId(8), stage.name, stage.start, stage.end, [
        attr('finance_lab.stage', stage.stage), attr('finance_lab.source', stage.source),
        attr('finance_lab.evidence.url', stage.url),
        ...(stage.reason ? [attr('finance_lab.reason', stage.reason)] : []),
        ...(stage.run ? [attr('ci.pipeline.run.id', stage.run), attr('finance_lab.attempt', stage.attempt)] : []),
      ]), parentSpanId: parent,
    })),
    ...jobs.map((j) => ({
      ...make(hexId(8), j.type === 'review' ? 'Review job' : 'CI job', j.start, j.end, [
        attr('ci.job.url', j.url),
        attr('ci.job.result', j.state),
      ]),
      parentSpanId: parent,
    })),
  ];
  return {
    resourceSpans: [
      {
        resource: { attributes: [attr('service.name', 'finance-lab.public-workflow')] },
        scopeSpans: [{ scope: { name: 'finance-lab.github-evidence' }, spans }],
      },
    ],
  };
}
