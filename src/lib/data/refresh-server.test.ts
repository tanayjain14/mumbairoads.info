// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { readBoundedResponseText } from "./refresh-http.mjs";
import { fetchCloudDataSnapshot } from "./refresh-server";

const proxy = "https://mumbairoads.info/api/cloud-refresh/bmc";

afterEach(() => vi.unstubAllGlobals());

it("never sends the proxy credential to another endpoint or follows a redirect", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.redirect("https://example.org/"));
  vi.stubGlobal("fetch", fetch);
  await expect(fetchCloudDataSnapshot(`${proxy}/other`, "test")).rejects.toThrow();
  await expect(fetchCloudDataSnapshot(proxy, "")).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
  await expect(fetchCloudDataSnapshot(proxy, "test")).rejects.toThrow(/HTTP 302/);
  expect(fetch).toHaveBeenCalledExactlyOnceWith(proxy, expect.objectContaining({ redirect: "manual" }));
});

it("counts streamed bytes without a length header and decodes a split multibyte character", async () => {
  const response = () => new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(Uint8Array.of(0xe2));
      controller.enqueue(Uint8Array.of(0x82, 0xb9));
      controller.close();
    },
  }));
  await expect(readBoundedResponseText(response(), "test", 3)).resolves.toBe("₹");
  await expect(readBoundedResponseText(response(), "test", 2)).rejects.toThrow(/exceeds/);
});
