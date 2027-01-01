import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const require = createRequire(import.meta.url);
const { fetchInternalImage, ImageError } = require("next/dist/server/image-optimizer.js");
const { serveStatic } = require("next/dist/server/serve-static.js");

test("internal image bytes complete after the requester disconnects", async (t) => {
  // Given a real file and a requester whose socket is already closed, without a timing race.
  const directory = await mkdtemp(join(tmpdir(), "bcs-image-abort-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const bytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1sAAAAASUVORK5CYII=", "base64");
  await writeFile(join(directory, "disconnect.png"), bytes);
  const socket = Object.assign(new EventEmitter(), {
    writable: false, destroyed: true, encrypted: true, remoteAddress: "192.0.2.1",
  });
  const request = { method: "HEAD", socket, headers: { authorization: "fixture-only" } };
  let deadline;
  t.after(() => clearTimeout(deadline));

  // When the installed optimizer reads through its actual static-file handler.
  const result = await Promise.race([
    fetchInternalImage("/disconnect.png", request, {}, (req, res) => {
      assert.equal(req.socket.encrypted, true);
      assert.equal(req.socket.remoteAddress, "192.0.2.1");
      assert.equal(req.method, "GET");
      assert.deepEqual(req.headers, {});
      return serveStatic(req, res, "disconnect.png", { root: directory });
    }, { maximumResponseBody: bytes.length, maximumRedirects: 0 }),
    new Promise((_resolve, reject) => {
      deadline = setTimeout(() => reject(new Error("Internal image fetch remained pending after requester disconnect")), 2_000);
    }),
  ]);

  // Then disconnecting the client cannot strand the internal image transfer.
  assert.deepEqual(result.buffer, bytes);
  assert.equal(result.contentType, "image/png");
});

test("internal image response still rejects a body above its configured limit", async () => {
  await assert.rejects(
    fetchInternalImage("/oversized.png", { method: "GET", socket: null }, {}, (_req, res) => {
      res.end(Buffer.alloc(9));
    }, { maximumResponseBody: 8, maximumRedirects: 0 }),
    (error) => error instanceof ImageError && error.statusCode === 413,
  );
});
