import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

const script = path.resolve(import.meta.dirname, "../deploy/host-guard.sh");

// Releases are created oldest → newest; `current` and the unit file point at chosen ones.
function host({ current, referenced }) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "bcs-host-guard-")));
  const releases = path.join(root, "releases");
  const units = path.join(root, "systemd");
  mkdirSync(units);
  ["aaaaaaa", "bbbbbbb", "ccccccc", "ddddddd", "eeeeeee", "fffffff"].forEach((name, day) => {
    mkdirSync(path.join(releases, name, "web"), { recursive: true });
    const time = new Date(Date.UTC(2026, 9, day + 1));
    utimesSync(path.join(releases, name), time, time);
  });
  mkdirSync(path.join(releases, "not-a-release"));
  symlinkSync(path.join(releases, current), path.join(root, "current"));
  writeFileSync(path.join(units, "worker.service"), `WorkingDirectory=${releases}/${referenced}/source/web\n`);
  return { root, releases, units };
}

async function guard(env) {
  const child = spawn("bash", [script], { env: { ...process.env, BCS_DISK_LIMIT: "101", BCS_SITE_URL: "", ...env } });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  const [status] = await once(child, "exit");
  return { status, output };
}

test("prune keeps current, unit-referenced and the two newest other releases", async () => {
  // Given: six releases with an older one live and another pinned by a worker unit.
  const { root, releases, units } = host({ current: "bbbbbbb", referenced: "ccccccc" });
  // When: the hourly guard runs.
  const { status, output } = await guard({ BCS_ROOT: root, BCS_UNIT_DIR: units });
  // Then: a and d are removed; b (live), c (pinned), f and e (newest) and unknown names stay.
  assert.equal(status, 0, output);
  assert.deepEqual(readdirSync(releases).sort(), ["bbbbbbb", "ccccccc", "eeeeeee", "fffffff", "not-a-release"]);
});

test("prune deletes nothing when current does not resolve to a release", async () => {
  // Given: `current` points at a release that no longer exists.
  const { root, releases, units } = host({ current: "0000000", referenced: "ccccccc" });
  // When / Then: the guard fails loudly and every release survives.
  const { status, output } = await guard({ BCS_ROOT: root, BCS_UNIT_DIR: units });
  assert.notEqual(status, 0);
  assert.match(output, /current/);
  assert.equal(readdirSync(releases).length, 7);
});

test("disk and site problems are posted to the configured webhook", async () => {
  // Given: a webhook receiver and a site that answers 502.
  const posts = [];
  const server = createServer((request, response) => {
    if (request.url === "/down") { response.writeHead(502).end(); return; }
    let body = "";
    request.on("data", (chunk) => { body += chunk; });
    request.on("end", () => { posts.push(JSON.parse(body)); response.writeHead(204).end(); });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  const { root, units } = host({ current: "fffffff", referenced: "fffffff" });
  const webhook = path.join(root, "webhook.url");
  writeFileSync(webhook, `${origin}/hook\n`);
  try {
    // When: the disk limit is already exceeded and the site check fails.
    const { status, output } = await guard({ BCS_ROOT: root, BCS_UNIT_DIR: units, BCS_WEBHOOK_FILE: webhook, BCS_DISK_LIMIT: "0", BCS_SITE_URL: `${origin}/down` });
    // Then: both problems arrive as separate messages naming the cause.
    assert.equal(status, 0, output);
    assert.equal(posts.length, 2, output);
    assert.match(posts[0].text, /디스크 사용량 \d+%/);
    assert.match(posts[1].text, /사이트 응답 502/);
  } finally {
    server.close();
  }
});
