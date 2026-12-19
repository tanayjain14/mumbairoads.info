// The freshness job runs directly in Node without installing project dependencies.
/** @param {Response} response @param {string} label @param {number} maxBytes */
export async function readBoundedResponseText(response, label, maxBytes) {
  if (response.status !== 200 || !response.body) {
    await response.body?.cancel();
    throw new Error(`${label} returned HTTP ${response.status} without a complete response`);
  }
  const tooLarge = `${label} response exceeds ${maxBytes} bytes`;
  if (Number(response.headers.get("content-length")) > maxBytes) {
    await response.body.cancel();
    throw new Error(tooLarge);
  }

  // Content-Length can be missing or refer to compressed bytes. Bound the decoded stream too.
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let text = "";
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > maxBytes) throw new Error(tooLarge);
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

/** @param {Response | undefined} response @param {unknown} error */
export function isTransientFailure(response, error) {
  return !response || response.status === 408 || response.status >= 500 ||
    (error instanceof TypeError && error.cause != null) ||
    (error instanceof DOMException && error.name === "TimeoutError");
}

// A proxy scrape starts during this request, allowing one minute of clock skew between hosts.
/** @param {string} scrapedAt @param {number} started */
export function assertCurrentScrape(scrapedAt, started) {
  const time = Date.parse(scrapedAt);
  if (!Number.isFinite(time) || new Date(time).toISOString() !== scrapedAt ||
      time < started - 60_000 || time > Date.now() + 60_000) {
    throw new Error("Cloud refresh proxy returned a timestamp outside this refresh");
  }
}
