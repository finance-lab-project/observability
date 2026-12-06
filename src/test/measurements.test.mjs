import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { deliveryMeasures, deliveryLabels, scoreStudy } from '../../docs/measurements.mjs';

const load = async (file) => JSON.parse(await readFile(new URL('../../docs/' + file, import.meta.url), 'utf8'));

test('replay the two matched tasks and the historical service cohort', async () => {
  const groups = scoreStudy(await load('context-study.json'));
  assert.deepEqual(groups, {
    scoped: { attempts: 2, exact: 1, bytes: 664 },
    expanded: { attempts: 2, exact: 2, bytes: 1030 },
  });
  const { deployments } = await load('delivery-cohort.json');
  const report = deliveryMeasures(deployments);
  assert.equal(report.commits, 13);
  assert.equal(report.leadSeconds, 204004);
  assert.equal(report.intervals, 1);
  assert.equal(report.intervalSeconds, 591431);
  assert.deepEqual(report.changeFail, { known: 0, total: 2, value: null });
  assert.deepEqual(report.rework, { known: 1, total: 2, value: null });
  assert.equal(report.recoverySeconds, null);
});

test('complete classifications distinguish zero from unavailable', () => {
  const deployment = { at: '2026-12-01T10:00:00Z', failed: false, rework: false, commits: [] };
  assert.equal(deliveryMeasures([]).rework.value, null);
  assert.equal(deliveryMeasures([deployment]).rework.value, 0);
  const failed = { ...deployment, at: '2026-12-01T12:00:00Z', failed: true,
    failedAt: '2026-12-01T12:00:10Z', recoveredAt: '2026-12-01T12:01:10Z' };
  assert.equal(deliveryMeasures([deployment, failed]).changeFail.value, 0.5);
  assert.equal(deliveryMeasures([deployment, failed]).recoverySeconds, 60);
  assert.throws(() => deliveryMeasures([{ ...failed, recoveredAt: '2026-12-01T11:00:00Z' }]));
});

test('empty/single deployment and incomplete classifications never display zero by coercion', () => {
  const zero = deliveryLabels(deliveryMeasures([]), String);
  assert.equal(zero.interval[0], 'Unknown');
  assert.equal(zero.lead[0], 'Unknown');
  assert.equal(zero.recovery[0], 'Unknown');
  assert.equal(zero.fail[0], 'Unknown');
  const single = deliveryLabels(deliveryMeasures([
    { at: '2026-12-01T10:00:00Z', commits: [], failed: false, rework: null },
  ]), String);
  assert.equal(single.interval[0], 'Unknown');
  assert.deepEqual(single.fail, ['0.0%', '1 of 1 deployments classified']);
  assert.deepEqual(single.rework, ['Unknown', '0 of 1 deployments classified']);
});
