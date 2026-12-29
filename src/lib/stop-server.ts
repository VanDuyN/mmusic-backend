import type { Server } from "node:http";

/**
 * Stops taking connections and lets the requests in progress finish. What is
 * still open after [graceMs], usually an audio stream, is cut off.
 */
export function stopServer(server: Server, graceMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const cutOff = setTimeout(() => server.closeAllConnections(), graceMs);
    // A connection that is kept alive goes idle once its request is answered.
    const idle = setInterval(() => server.closeIdleConnections(), 50);
    server.close((error) => {
      clearTimeout(cutOff);
      clearInterval(idle);
      if (error) reject(error);
      else resolve();
    });
  });
}
