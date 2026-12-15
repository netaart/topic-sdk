// sdk.verse 在宿主内（已登录）：真实 createTopicSDK + 模拟宿主（frame-bridge v2：hello / getEmbedToken），只替换 fetch。
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

const listeners = new Set();
const navs = [];
const host = {
  postMessage(req) {
    const reply = (body) => setTimeout(() => listeners.forEach((fn) => fn({ source: host, data: { v: 2, id: req.id, ...body } })), 0);
    if (req.method === "hello") reply({ ok: true, result: { client: "ios", appVersion: "9.9.9", features: [] } });
    else if (req.method === "getEmbedToken") reply({ ok: true, result: { embedToken: "embed-token-for-test", expiresAt: Date.now() + 864e5 } });
    else if (req.method === "nav.internal" && req.params.query?.uuid === "old-host") reply({ ok: false, error: { code: "route-not-allowed", message: "not in whitelist" } });
    else if (req.method === "nav.internal") { navs.push(req.params); reply({ ok: true, result: null }); }
    else reply({ ok: false, error: { code: "unsupported", message: req.method } });
  },
};
globalThis.window = {
  location: { search: "?hashtag=t", href: "http://localhost/?hashtag=t", origin: "http://localhost", pathname: "/" },
  parent: host,
  addEventListener: (t, fn) => t === "message" && listeners.add(fn),
  removeEventListener: (t, fn) => listeners.delete(fn),
};
globalThis.location = window.location;
globalThis.document = { addEventListener() {}, removeEventListener() {}, referrer: "" };
globalThis.history = { pushState() {}, replaceState() {} };

const calls = [];
let reply = () => new Response("{}");
globalThis.fetch = async (url, init) => {
  calls.push({ url: new URL(url), init });
  return reply();
};
const json = (status, body) => new Response(JSON.stringify(body), { status });

let sdk;
before(async () => {
  const { createTopicSDK } = await import("../dist/index.js");
  sdk = await createTopicSDK({ apiBaseUrl: "https://api.example", helloTimeout: 500 });
});

after(() => sdk?.destroy());

test("已登录：my-remixes 带上宿主给的 embed token", async () => {
  assert.equal(sdk.env.embedded, true);
  calls.length = 0;
  reply = () => json(200, { verseUuid: "s", windowDays: 7, total: 0, truncated: false, pageIndex: 0, pageSize: 20, hasNext: false, list: [] });
  await sdk.verse.listMyRemixes("s");
  assert.equal(calls[0].init.headers["x-embed-token"], "embed-token-for-test");
});

test("链接无效：抛 TopicApiError，带后端业务码和可展示 message", async () => {
  reply = () => json(400, { code: "INVALID_LINK", message: "没认出作品链接" });
  await assert.rejects(sdk.verse.importByLink("s", "随便一段话"), (e) => {
    assert.equal(e.statusCode, 400);
    assert.equal(e.code, "INVALID_LINK");
    assert.equal(e.message, "没认出作品链接");
    return true;
  });
  assert.equal(calls.at(-1).init.headers["x-embed-token"], "embed-token-for-test");
});

test("去种子 verse 捏同款：nav.internal('/verse') 把 uuid 交给宿主；漏传 uuid 直接报错", async () => {
  await sdk.nav.internal("/verse", { uuid: "seed-uuid" });
  assert.deepEqual(navs.at(-1), { route: "/verse", query: { uuid: "seed-uuid" } });
  await assert.rejects(sdk.nav.internal("/verse", {}), /缺少必需参数 'uuid'/);
  // 宿主拒绝（旧版 App 没放行 /verse）：BridgeError 的 cause 带宿主给的原因
  await assert.rejects(sdk.nav.internal("/verse", { uuid: "old-host" }), (e) => e.name === "BridgeError" && e.code === "rejected" && e.cause?.code === "route-not-allowed");
});
