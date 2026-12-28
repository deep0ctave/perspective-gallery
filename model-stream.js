export async function openModelStream(urls, fetchPart = fetch) {
  const abort = new AbortController();
  let responses;
  try {
    responses = await Promise.all(urls.map(async (url) => {
      const response = await fetchPart(url, { signal: abort.signal });
      if (!response.ok) throw new Error(`Model part request failed (${response.status}): ${url}`);
      if (!response.body) throw new Error(`Model part has no response body: ${url}`);
      return response;
    }));
  } catch (error) {
    abort.abort();
    throw error;
  }
  const sizes = responses.map((response) => Number(response.headers.get('Content-Length')));
  const length = sizes.every((size) => Number.isSafeInteger(size) && size > 0)
    ? sizes.reduce((sum, size) => sum + size, 0)
    : 0;
  let index = 0;
  let reader;
  const stream = new ReadableStream({
    async pull(controller) {
      while (index < responses.length) {
        reader ??= responses[index].body.getReader();
        const { done, value } = await reader.read();
        if (!done) {
          controller.enqueue(value);
          return;
        }
        reader.releaseLock();
        reader = undefined;
        index += 1;
      }
      controller.close();
    },
    async cancel(reason) {
      if (reader) {
        await reader.cancel(reason);
        reader.releaseLock();
        index += 1;
      }
      await Promise.all(responses.slice(index).map((response) => response.body.cancel(reason)));
    }
  });
  return { stream, length };
}
