'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const { after, before, test } = require('node:test');
const { createApp } = require('../app');

let server;
let base;

before(async () => {
  server = createApp({ title: 'Cats & Dogs <Poll>', appVersion: 'v-test' }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

function vote(body) {
  return fetch(`${base}/api/vote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body
  });
}

test('the home page renders the escaped title and configured version', async () => {
  const response = await fetch(base);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<h1>Cats &amp; Dogs &lt;Poll&gt;<\/h1>/);
  assert.match(html, /Version v-test/);
});

test('the health endpoint reports success', async () => {
  const response = await fetch(`${base}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('votes start at zero and count both choices', async () => {
  const initial = await fetch(`${base}/api/votes`);
  assert.deepEqual(await initial.json(), { cats: 0, dogs: 0 });

  for (const [choice, totals] of [['cats', { cats: 1, dogs: 0 }], ['dogs', { cats: 1, dogs: 1 }]]) {
    const response = await vote(JSON.stringify({ choice }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), totals);
  }

  const final = await fetch(`${base}/api/votes`);
  assert.deepEqual(await final.json(), { cats: 1, dogs: 1 });
});

test('invalid choices and malformed JSON return 400', async () => {
  const wrongChoice = await vote('{"choice":"birds"}');
  assert.equal(wrongChoice.status, 400);
  assert.deepEqual(await wrongChoice.json(), { error: 'Choose cats or dogs.' });

  const malformed = await vote('{');
  assert.equal(malformed.status, 400);
  assert.deepEqual(await malformed.json(), { error: 'Invalid request body.' });
});

test('metrics include process CPU, resident memory, and the HTTP counter', async () => {
  await (await fetch(`${base}/health`)).text();
  const response = await fetch(`${base}/metrics`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/plain/);
  const metrics = await response.text();
  assert.match(metrics, /^process_cpu_seconds_total \d/m);
  assert.match(metrics, /^process_resident_memory_bytes \d/m);
  assert.match(metrics, /^http_requests_total\{method="GET",route="\/health",status_code="200"\} [1-9]/m);
});
