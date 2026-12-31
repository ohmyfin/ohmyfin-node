const assert = require('assert');
const http = require('http');
const Ohmyfin = require('./index.js');
const answer = require('./test/screen-answer.json');

// A local server stands in for the API: no test calls ohmyfin.ai.
async function withServer(status, body, run) {
  const seen = {};
  const server = http.createServer((req, res) => {
    let data = '';
    req.on('data', (chunk) => { data += chunk; });
    req.on('end', () => {
      Object.assign(seen, { method: req.method, path: req.url, key: req.headers.key, agent: req.headers['user-agent'], length: req.headers['content-length'], body: JSON.parse(data) });
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(typeof body === 'string' ? body : JSON.stringify(body));
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  try {
    await run(new Ohmyfin({ apiKey: 'test-key', baseUrl: `http://127.0.0.1:${server.address().port}` }), seen);
  } finally {
    server.close();
  }
}

const refusal = (status, words) => (error) => error instanceof Ohmyfin.OhmyfinError && error.statusCode === status
  && (words instanceof RegExp ? words.test(error.message) : error.message === words);

const tests = {
  'screen() sends the name and returns the answer with its record': () => withServer(200, answer, async (client, seen) => {
    const result = await client.screen({ name: 'Example Trading FZE', entity_type: 'organization', address: 'Dubai, United Arab Emirates', identifiers: ['EXAMPLE-2043118'] });

    assert.strictEqual(seen.method, 'POST');
    assert.strictEqual(seen.path, '/api/v5/sanctions/screen');
    assert.strictEqual(seen.key, 'test-key');
    assert.strictEqual(seen.agent, `ohmyfin-node/${require('./package.json').version}`);
    assert.deepStrictEqual(seen.body, { name: 'Example Trading FZE', entity_type: 'organization', address: 'Dubai, United Arab Emirates', identifiers: ['EXAMPLE-2043118'] });
    assert.strictEqual(seen.length, String(JSON.stringify(seen.body).length));
    assert.strictEqual(result.recommended_action, 'BLOCK');
    assert.strictEqual(result.matches[0].list_name, 'OFAC: SDN');
    assert.strictEqual(result.lists_as_of.searched, 330);
    assert.strictEqual(result.report_id, 'SCR-00000123');
  }),
  'screen() asks for a name before it calls': () => withServer(200, answer, async (client, seen) => {
    await assert.rejects(client.screen({}), /name is required/);
    assert.deepStrictEqual(seen, {});
  }),
  'screen() refuses a misspelt argument before it calls': () => withServer(200, answer, async (client, seen) => {
    await assert.rejects(client.screen({ name: 'Example Trading FZE', treshold: 0.7 }), /unexpected argument 'treshold'/);
    assert.deepStrictEqual(seen, {});
  }),
  "a refused call carries the API's own words": () => withServer(401, { error: 'Invalid API key' }, async (client) => {
    await assert.rejects(client.screen({ name: 'Example Trading FZE' }), refusal(401, 'Invalid API key'));
  }),
  "a wrong argument carries the API's own words": () => {
    const errors = { threshold: ['The threshold may not be greater than 0.95.'] };
    return withServer(400, { errors }, async (client) => {
      await assert.rejects(client.screen({ name: 'Example Trading FZE', threshold: 80 }), (error) => refusal(400, errors.threshold[0])(error) && error.errors.threshold.length === 1);
    });
  },
  'screen() without an answer is an OhmyfinError': async () => {
    await assert.rejects(new Ohmyfin({ apiKey: 'test-key', baseUrl: 'http://127.0.0.1:1' }).screen({ name: 'Example Trading FZE' }), refusal(0, /^Request failed: /));
    await withServer(200, '<html>Sign in</html>', (client) => assert.rejects(client.screen({ name: 'Example Trading FZE' }), refusal(200, 'Invalid JSON response')));
  },
};

(async () => {
  for (const [name, test] of Object.entries(tests)) {
    await test();
    console.log(`ok - ${name}`);
  }
  console.log(`${Object.keys(tests).length} passed`);
})().catch((error) => { console.error(error); process.exit(1); });
