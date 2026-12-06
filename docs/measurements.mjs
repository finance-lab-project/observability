export function scoreStudy(study) {
  const totals = {};
  for (const trial of study.trials) {
    const task = study.cases[trial.task];
    const fields = [task.required];
    if (trial.context === 'expanded') fields.push(task.extra);
    fields.push(task.q);
    const group = totals[trial.context] ??= { attempts: 0, exact: 0, bytes: 0 };
    group.attempts++;
    group.bytes += new TextEncoder().encode(fields.join(' ')).byteLength;
    if (JSON.stringify(trial.answer) === JSON.stringify(study.expected[trial.task])) group.exact++;
  }
  return totals;
}

const secondsBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 1000;

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return (sorted[middle] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2;
}

function rate(records, field) {
  const classified = records.filter((d) => typeof d[field] === 'boolean');
  return {
    known: classified.length,
    total: records.length,
    value: records.length && classified.length === records.length
      ? classified.filter((d) => d[field]).length / records.length
      : null,
  };
}

export function deliveryMeasures(deployments) {
  const sorted = [...deployments].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const intervals = sorted.slice(1).map((d, i) => secondsBetween(sorted[i].at, d.at));
  const seen = new Set();
  const leads = [];
  for (const deployment of sorted) {
    for (const commit of deployment.commits) {
      if (!seen.has(commit.sha)) {
        seen.add(commit.sha);
        leads.push(secondsBetween(commit.at, deployment.at));
      }
    }
  }
  const failed = sorted.filter((d) => d.failed === true);
  const recovered = failed.filter((d) => d.failedAt && d.recoveredAt);
  const recoveries = recovered.map((d) => secondsBetween(d.failedAt, d.recoveredAt));
  for (const value of [...intervals, ...leads, ...recoveries])
    if (!Number.isFinite(value) || value < 0) throw new Error('Invalid delivery timestamps');
  return {
    leadSeconds: median(leads), commits: leads.length,
    intervalSeconds: median(intervals), intervals: intervals.length,
    changeFail: rate(sorted, 'failed'), rework: rate(sorted, 'rework'),
    recoverySeconds: median(recoveries), recoveries: recovered.length, knownFailures: failed.length,
  };
}

export function deliveryLabels(report, formatDuration) {
  const show = (value) => value === null ? 'Unknown' : formatDuration(value);
  const count = report.intervals;
  const hours = report.intervalSeconds === null ? null : Math.round(report.intervalSeconds / 3600);
  const rate = (r) => [r.value === null ? 'Unknown' : (r.value * 100).toFixed(1) + '%',
    r.known + ' of ' + r.total + ' deployments classified'];
  return {
    interval: [hours === null ? 'Unknown' : 'About ' + Math.floor(hours / 24) + 'd ' + hours % 24 + 'h apart',
      count + ' observed interval' + (count === 1 ? '' : 's') + ' across ' + report.changeFail.total + ' deployments'],
    lead: [show(report.leadSeconds), 'Median of ' + report.commits + ' shipped commit observations'],
    recovery: [show(report.recoverySeconds), report.recoveries + ' complete recovery intervals, ' + report.knownFailures + ' classified failures'],
    fail: rate(report.changeFail),
    rework: rate(report.rework),
  };
}
