// Built-in HTTP streaming avoids a runtime networking dependency.
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { networkInterfaces } from "node:os";
import { RoomService } from "./rooms.mjs";
import { INTRO_SECONDS } from "../src/match-intro.js";
import { recordSentSnapshot } from "./hit-rewind.mjs";
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
};
export function createMultiplayerServer({
  root = resolve("dist"),
  realtime = true,
  service = new RoomService(),
  lagMs = Number(process.env.MULTIPLAYER_LAG_MS || 0),
  jitterMs = Number(process.env.MULTIPLAYER_JITTER_MS || 0),
} = {}) {
  if (!Number.isFinite(lagMs) || lagMs < 0 || lagMs > 10000)
    throw new Error("lagMs must be between 0 and 10000.");
  if (!Number.isFinite(jitterMs) || jitterMs < 0 || jitterMs > 10000)
    throw new Error("jitterMs must be between 0 and 10000.");
  root = resolve(root);
  const pending = new Map();
  const directions = new WeakMap();
  const stalls = new WeakMap();
  const delay = (client, direction, callback, cancel = () => {}) => {
    const now = performance.now();
    let order = directions.get(client);
    if (!order) directions.set(client, (order = {}));
    const queue = (order[direction + "Queue"] ||= []);
    const due = Math.max(
      now + lagMs / 2 + Math.random() * jitterMs,
      order[direction] || 0,
      direction === "down" ? stalls.get(client) || 0 : 0,
    );
    order[direction] = due;
    if (due <= now && !queue.length) return callback();
    const item = { callback, ready: false };
    queue.push(item);
    const timer = setTimeout(
      () => {
        pending.delete(timer);
        item.ready = true;
        while (queue[0]?.ready) queue.shift().callback();
      },
      Math.ceil(due - now),
    );
    pending.set(timer, cancel);
  };
  const writeSnapshot = (client) => {
    const stream = client.stream;
    const epoch = client.snapshotEpoch;
    const snapshot = service.snapshot(client);
    const line = JSON.stringify(snapshot) + "\n";
    // Recorded when the server sends, as in production, so simulated lag widens the claim gap.
    recordSentSnapshot(client, snapshot.time);
    delay(client, "down", () => {
      if (
        client.snapshotEpoch !== epoch ||
        client.stream !== stream ||
        stream.destroyed ||
        stream.writableEnded
      )
        return;
      if (stream.writableLength > 128 * 1024) return stream.destroy();
      if (stream.writableNeedDrain) return;
      stream.write(line);
    });
  };
  const json = (res, status, data) => {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(data));
  };
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      if (url.pathname.startsWith("/api/")) {
        // No CORS: a page from a different origin cannot control a private session.
        // An opaque origin ("null", e.g. a sandboxed frame) is not this server either.
        if (
          req.headers.origin &&
          !(
            URL.canParse(req.headers.origin) &&
            new URL(req.headers.origin).host === req.headers.host
          )
        )
          return json(res, 403, { error: "Use the same game server origin." });
        const token = req.headers.authorization?.replace(/^Bearer /, "");
        const client = service.sessions.get(token);
        if (url.pathname === "/api/events" && req.method === "GET") {
          if (!client)
            return json(res, 401, {
              error: "Session expired. Rejoin the room.",
            });
          if (client.stream)
            return json(res, 409, { error: "Session already connected." });
          res.writeHead(200, {
            "Content-Type": "application/x-ndjson",
            "Cache-Control": "no-store",
            "X-Accel-Buffering": "no",
            "X-Content-Type-Options": "nosniff",
          });
          res.flushHeaders();
          req.socket.setNoDelay(true);
          client.stream = res;
          writeSnapshot(client);
          res.on("close", () => service.leave(client));
          return;
        }
        if (req.method !== "POST")
          return json(res, 405, { error: "POST required." });
        if (!req.headers["content-type"]?.startsWith("application/json"))
          return json(res, 415, { error: "JSON required." });
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 4096) {
            json(res, 413, { error: "Request too large." });
            return;
          }
          chunks.push(chunk);
        }
        let data;
        try {
          data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        } catch {
          return json(res, 400, { error: "Invalid JSON." });
        }
        if (!data || typeof data !== "object" || Array.isArray(data))
          return json(res, 400, { error: "JSON object required." });
        if (["/api/create", "/api/join"].includes(url.pathname)) {
          const joined = service.join(data, url.pathname === "/api/create");
          return json(res, 200, {
            token: joined.token,
            code: joined.room.code,
            mode: joined.room.game.mode,
            map: joined.room.game.mapId,
          });
        }
        if (!client)
          return json(res, 401, { error: "Session expired. Rejoin the room." });
        if (url.pathname === "/api/input") {
          const epoch = client.snapshotEpoch;
          if (lagMs || jitterMs)
            await new Promise((resolve) =>
              delay(client, "up", resolve, resolve),
            );
          if (!service.sessions.has(client.token))
            return json(res, 401, {
              error: "Session expired. Rejoin the room.",
            });
          if (client.snapshotEpoch !== epoch)
            return json(res, 200, { ok: true });
          service.input(client, data);
        } else if (url.pathname === "/api/start") service.start(client);
        else if (url.pathname === "/api/leave") service.leave(client);
        else return json(res, 404, { error: "Unknown command." });
        return json(res, 200, { ok: true });
      }
      if (!["GET", "HEAD"].includes(req.method)) {
        res.writeHead(405);
        res.end();
        return;
      }
      let path = resolve(root, "." + decodeURIComponent(url.pathname));
      if (path !== root && !path.startsWith(root + sep)) {
        res.writeHead(403);
        res.end();
        return;
      }
      if ((await stat(path)).isDirectory()) path = resolve(path, "index.html");
      const body = await readFile(path);
      res.writeHead(200, {
        "Content-Type": TYPES[extname(path)] || "application/octet-stream",
        "Cache-Control": "no-cache",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(req.method === "HEAD" ? undefined : body);
    } catch (error) {
      // Room rules throw plain Errors with player-facing text; anything else is internal.
      const missing = error.code === "ENOENT" || error.code === "ENOTDIR";
      if (!res.headersSent)
        json(res, missing ? 404 : 400, {
          error: missing
            ? "Not found"
            : error.constructor === Error && !error.code
              ? error.message
              : "Request failed.",
        });
      else res.destroy();
    }
  });
  server.requestTimeout = 10000;
  let last = performance.now(),
    accumulator = 0,
    snapshots = 0;
  const timer = realtime
    ? setInterval(() => {
        const now = performance.now();
        accumulator += Math.min((now - last) / 1000, 0.25);
        last = now;
        while (accumulator >= 1 / 60) {
          service.tick(1 / 60);
          accumulator -= 1 / 60;
        }
        snapshots++;
        if (snapshots % 3 === 0)
          for (const client of service.sessions.values()) {
            const stream = client.stream;
            if (!stream || stream.destroyed) continue;
            // Drop intermediate snapshots while a slow receiver drains; never grow an unbounded queue.
            if (stream.writableLength > 128 * 1024) {
              stream.destroy();
              continue;
            }
            if (!stream.writableNeedDrain) writeSnapshot(client);
          }
      }, 1000 / 60)
    : null;
  const stop = () => {
    clearInterval(timer);
    for (const [timer, cancel] of pending) {
      clearTimeout(timer);
      cancel();
    }
    pending.clear();
    for (const c of service.sessions.values()) service.leave(c);
  };
  server.on("close", stop);
  return {
    server,
    service,
    // Test-only transport control: hold future snapshots, preserving their order.
    stallSnapshots(client, milliseconds) {
      if (
        !Number.isFinite(milliseconds) ||
        milliseconds < 0 ||
        milliseconds > 10000
      )
        throw new Error("Snapshot stall must be between 0 and 10000 ms.");
      stalls.set(
        client,
        Math.max(performance.now(), directions.get(client)?.down || 0) +
          milliseconds,
      );
    },
    close: () => {
      stop();
      server.close();
      server.closeAllConnections();
    },
  };
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const { server, close } = createMultiplayerServer({
    service: new RoomService({
      introSeconds: INTRO_SECONDS,
      idleTimeoutMs: Number(process.env.IDLE_TIMEOUT_MS || 5 * 60 * 1000),
    }),
  });
  const port = Number(process.env.PORT || 8080);
  server.listen(port, process.env.HOST || "0.0.0.0", () => {
    console.log(
      `Multiplayer: http://localhost:${port}/arena.html?online=1&mode=conquest`,
    );
    try {
      for (const list of Object.values(networkInterfaces()))
        for (const address of list || [])
          if (address.family === "IPv4" && !address.internal)
            console.log(
              `Friends on your Wi-Fi: http://${address.address}:${port}/`,
            );
    } catch {
      console.log(
        `Friends can connect using this computer's LAN IP and port ${port}.`,
      );
    }
  });
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () => {
      close();
    });
}
