import { once } from "node:events";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import { stopServer } from "../src/lib/stop-server.js";

async function start(listener: RequestListener) {
  const server = createServer(listener).listen(0, "127.0.0.1");
  await once(server, "listening");
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

describe("stopServer", () => {
  it("lets a request in progress finish", async () => {
    const { server, url } = await start((_req, res) => {
      setTimeout(() => res.end("saved"), 100);
    });
    const answer = fetch(url).then((res) => res.text());
    await once(server, "request");
    const asked = Date.now();
    await stopServer(server, 5000);
    expect(await answer).toBe("saved");
    // Without waiting for the client to let go of its connection.
    expect(Date.now() - asked).toBeLessThan(1500);
  });

  it("cuts off a stream that does not end", async () => {
    const { server, url } = await start((_req, res) => void res.write("sound"));
    const response = await fetch(url);
    const body = response.text().catch(() => "cut off");
    await stopServer(server, 50);
    expect(await body).toBe("cut off");
  });
});
