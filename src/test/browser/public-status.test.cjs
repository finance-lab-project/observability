const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const execFile = promisify(require('node:child_process').execFile);
const { chromium } = require('playwright-core');

async function listen(server) {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return server.address().port;
}

test('anonymous status shows only public observations, release evidence and stale input', async t => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'public-status-'));
    t.after(() => fs.rm(dir, {recursive: true, force: true}));
    const receipts = path.join(dir, 'private.json');
    const output = path.join(dir, 'index.html');
    const privateValue = 'synthetic-private-marker';
    await fs.writeFile(receipts, JSON.stringify([
        {version: 'v0.0.1', date: '2026-01-01'},
        {version: 'v0.5.0', date: '2026-01-02', logs: privateValue},
        {version: 'v0.5.1', date: '2026-01-03'}
    ]));
    let code = 200;
    const upstream = http.createServer((req, res) => {
        res.writeHead(req.url === '/login' ? code : 404);
        res.end(privateValue);
    });
    const port = await listen(upstream);
    t.after(() => upstream.close());
    const generate = () => execFile('python3', ['ops/monitoring/public_status.py',
        '--port', String(port), '--releases', receipts, '--output', output]);
    await generate();
    const site = http.createServer(async (req, res) => {
        if (req.url !== '/status/') { res.writeHead(404); res.end(); return; }
        res.writeHead(200, {'Content-Type': 'text/html', 'Cache-Control': 'no-store'});
        res.end(await fs.readFile(output));
    });
    const origin = 'http://127.0.0.1:' + await listen(site);
    t.after(() => site.close());
    const browser = await chromium.launch({executablePath: process.env.CHROME_BIN, headless: true});
    t.after(() => browser.close());
    const page = await browser.newPage();
    const requests = [];
    page.on('request', request => requests.push(request.url()));
    await page.clock.install();
    const response = await page.goto(origin + '/status/');
    assert.equal(response.status(), 200);
    assert.ok(!(await response.text()).includes(privateValue));
    assert.equal(await page.locator('#status').textContent(), 'Current · Available');
    assert.match(await page.locator('dd').nth(2).textContent(), /^\d+ ms$/);
    assert.equal(await page.locator('dd').last().textContent(), 'v0.5.1');
    assert.deepEqual(await page.locator('li a').allTextContents(), ['v0.5.1', 'v0.5.0', 'v0.0.1']);
    assert.equal(await page.locator('li a').first().getAttribute('href'),
        'https://github.com/finance-lab-project/product/releases/tag/v0.5.1');
    assert.equal(await page.locator('li a').nth(1).getAttribute('href'),
        'https://github.com/finance-lab-project/backend/releases/tag/v0.5.0');
    assert.equal(await page.locator('li a').last().getAttribute('href'),
        'https://github.com/finance-lab-project/finance-lab/releases/tag/v0.0.1');
    code = 503;
    await generate();
    await page.clock.setSystemTime(new Date());
    await page.reload();
    assert.equal(await page.locator('#status').textContent(), 'Current · Unavailable');
    await page.clock.fastForward(181000);
    assert.match(await page.locator('#status').textContent(), /Stale/);
    assert.ok(requests.every(url => url === origin + '/status/'));
});

test('public engineering portal replays evidence, handles a missing API, and exports public intervals', async t => {
    const publicDir = path.resolve('docs');
    const publicFiles = ['.nojekyll', 'context-study.json', 'copilot-handoff.json', 'delivery-cohort.json', 'evidence.js', 'grafana.json', 'index.html', 'measurements.mjs', 'portal.css', 'portal.js', 'reference.js'];
    assert.deepEqual((await fs.readdir(publicDir)).sort(), publicFiles);
    const mime = {'.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json'};
    const site = http.createServer(async (req, res) => {
        const filename = req.url === '/observability/' ? 'index.html' : req.url.slice('/observability/'.length);
        if (!req.url.startsWith('/observability/') || !publicFiles.includes(filename)) {
            res.writeHead(404); res.end(); return;
        }
        res.writeHead(200, {'Content-Type': mime[path.extname(filename)] || 'text/plain'});
        res.end(await fs.readFile(path.join(publicDir, filename)));
    });
    const origin = 'http://127.0.0.1:' + await listen(site);
    t.after(() => site.close());
    const browser = await chromium.launch({executablePath: process.env.CHROME_BIN, headless: true});
    t.after(() => browser.close());
    const page = await browser.newPage();
    const faults = [];
    page.on('pageerror', e => faults.push(e.message));
    await page.route('https://api.github.com/**', route => route.fulfill({status: 403, body: '{}'}));
    await page.goto(origin + '/observability/');
    await page.getByText(/Showing saved evidence for observability #5/).waitFor();
    await page.getByText('1/2 exact answers', {exact: true}).waitFor();
    assert.equal(await page.locator('#delivery-lead').textContent(), '56h 40m');
    assert.equal(await page.locator('#elapsed').textContent(), '25m 34s');
    assert.equal(await page.locator('#waterfall .barrow').count(), 6);
    await page.getByRole('button', {name: /Production No linked receipt/}).click();
    await page.getByText('No public production receipt is linked to this PR.').waitFor();
    await page.locator('#cursor').focus(); await page.keyboard.press('Home');
    assert.equal(await page.locator('[data-step="merge"] small').textContent(), 'Awaiting merge');
    await page.getByRole('button', {name: 'Latest', exact: true}).click();
    await page.getByRole('button', {name: 'p50', exact: true}).click();
    assert.match(await page.locator('#latency').textContent(), /26\.5 ms/);
    const handoff = page.locator('#handoff-example');
    await handoff.getByText('Waiting for workflow approval').waitFor();
    assert.equal(await handoff.locator('.barrow').count(), 4);
    const [handoffDownload] = await Promise.all([
        page.waitForEvent('download'), handoff.getByRole('button', { name: 'Export the issue handoff' }).click()
    ]);
    const envelope = JSON.parse(await fs.readFile(await handoffDownload.path(), 'utf8'));
    const handoffSpans = envelope.resourceSpans[0].scopeSpans[0].spans;
    assert.equal(handoffSpans.length, 5);
    assert.ok(handoffSpans[0].events.some(e => e.name === 'action_required'));
    assert.ok(handoffSpans[0].events.some(e => e.name === 'approved_rerun'));
    assert.ok(handoffSpans.slice(1).every(span => span.parentSpanId === handoffSpans[0].spanId));
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', {name: 'Export OTLP JSON'}).click()
    ]);
    const payload = JSON.parse(await fs.readFile(await download.path(), 'utf8'));
    const spans = payload.resourceSpans[0].scopeSpans[0].spans;
    assert.equal(spans.length, 7);
    assert.ok(spans.slice(1).every(s => s.traceId === spans[0].traceId && s.parentSpanId === spans[0].spanId));
    assert.equal(JSON.parse(await fs.readFile(path.join(publicDir,'grafana.json'),'utf8')).panels.length, 9);
    await page.setViewportSize({width: 390, height: 844});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(faults, []);
    // A successful public API observation must survive pagination, parallel jobs, and a failed refresh.
    const live = await browser.newPage();
    await live.clock.install({time: new Date('2026-12-06T10:20:00Z')});
    const at = time => '2026-12-06T' + time + ':00Z';
    const sha = 'a'.repeat(40);
    const earlierSha = 'b'.repeat(40);
    let queued = false;
    let paged = false;
    let fetchedJobs = 0;
    await live.route('https://api.github.com/**', async route => {
        const url = new URL(route.request().url());
        const path = url.pathname.replace('/repos/finance-lab-project/observability/', '');
        let payload;
        if (path === 'pulls') {
            payload = (paged ? [9] : [8, 5]).map(number => ({number, title: 'Fixture ' + number}));
        } else if (/^pulls\/(5|8)$/.test(path)) {
            payload = {title: 'Fixture ' + path.split('/')[1], head: {ref:'feature', sha}, created_at:at('10:00'), commits:101};
        } else if (path.endsWith('/commits')) {
            payload = Array.from({length:100}, (_,i)=>({sha:i===99?earlierSha:i.toString(16).padStart(40,'0'), commit:{author:{date:at('10:01')}, message:'public fixture'}}));
        } else if (path.endsWith('/timeline')) {
            payload = [{id: 801, event: 'copilot_work_started', created_at: at('10:01')},
                {id: 802, event: 'copilot_work_finished', created_at: at('10:02')}];
        } else if (path.endsWith('/reviews')) {
            payload = [];
        } else if (path === 'actions/runs') {
            payload = {workflow_runs:[{id:11, name:'Verify', status:'in_progress', head_sha:sha, event:'pull_request', updated_at:at('10:10')}]};
        } else if (path === 'actions/runs/11/jobs') {
            fetchedJobs++;
            payload = queued ? {total_count:2, jobs:[
                {id:101, started_at:at('10:02'), completed_at:at('10:04'), conclusion:'success'},
                {id:104, started_at:null, completed_at:null, status:'queued'}
            ]} : {total_count:3, jobs:[
                {id:101, started_at:at('10:02'), completed_at:at('10:04'), conclusion:'failure'},
                {id:102, started_at:at('10:08'), completed_at:null, status:'in_progress'},
                {id:103, started_at:at('10:09'), completed_at:at('10:10'), conclusion:'success'}
            ]};
        } else {
            await route.fulfill({status:403, json:{}}); return;
        }
        await route.fulfill({json:payload});
    });
    await live.goto(origin + '/observability/');
    const checked = () => live.getByText(/GitHub checked/).waitFor();
    await checked();
    await live.locator('#pull').selectOption('8');
    await live.locator('#trace-title').getByText('Fixture 8').waitFor();
    await checked();
    assert.equal(await live.locator('[data-step="ci"] small').textContent(), 'Failed');
    assert.match(await live.locator('#waterfall .barrow').nth(1).textContent(), /12m \d+s/);
    const before = fetchedJobs;
    paged = true;
    await live.clock.setSystemTime(new Date('2026-12-06T10:24:00Z'));
    await live.locator('#refresh').click();
    await live.getByText(/Jobs observed through 10:24:/).waitFor();
    assert.equal(fetchedJobs, before + 1);
    assert.equal(await live.locator('#waterfall .barrow').count(), 3);
    assert.match(await live.locator('#waterfall .barrow').nth(1).textContent(), /16m \d+s/);
    assert.equal(await live.locator('#pull').inputValue(), '8');
    await live.clock.setSystemTime(new Date('2026-12-06T10:30:00Z'));
    await live.locator('#repo').selectOption('backend');
    await live.getByText(/Showing saved evidence for observability #8/).waitFor();
    assert.equal(await live.locator('#repo').inputValue(), 'observability');
    assert.equal(await live.locator('#pull').inputValue(), '8');
    assert.match(await live.locator('#waterfall .barrow').nth(1).textContent(), /16m \d+s/);
    const [cachedDownload] = await Promise.all([live.waitForEvent('download'), live.locator('#export').click()]);
    assert.equal(cachedDownload.suggestedFilename(), 'observability-pr-8-otlp.json');
    const liveTrace = JSON.parse(await fs.readFile(await cachedDownload.path(), 'utf8'));
    assert.ok(liveTrace.resourceSpans[0].scopeSpans[0].spans.some(s => s.name === 'Copilot work session'));
    queued = true;
    await live.locator('#refresh').click();
    await live.locator('[data-step="ci"] small').getByText('Pending').waitFor();
    assert.equal(await live.locator('#waterfall .barrow').count(), 1);
});

