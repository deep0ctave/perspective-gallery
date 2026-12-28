import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openModelStream } from './model-stream.js';

test('streams model parts in order and reports their combined size', async () => {
  const data = { first: 'abc', second: 'de', third: 'fghi' };
  const fetchPart = async (url) => new Response(data[url], {
    headers: { 'Content-Length': String(data[url].length) }
  });
  const { stream, length } = await openModelStream(['first', 'second', 'third'], fetchPart);
  assert.equal(length, 9);
  assert.equal(await new Response(stream).text(), 'abcdefghi');
});

test('reports an unavailable part rather than loading an incomplete model', async () => {
  const fetchPart = async (url) => new Response('', { status: url === 'missing' ? 404 : 200 });
  await assert.rejects(openModelStream(['first', 'missing'], fetchPart), /404.*missing/);
});
