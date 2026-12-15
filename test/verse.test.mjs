// sdk.verse 端到端：真实 createTopicSDK（无宿主 → guest），只替换网络层 fetch。
import { test, before } from "node:test";
import assert from "node:assert/strict";

const noop = () => {};
globalThis.window = globalThis.window ?? {
  location: { search: "", href: "http://localhost/", origin: "http://localhost", pathname: "/" },
  parent: null,
  addEventListener: noop,
  removeEventListener: noop,
  postMessage: noop,
};
window.parent = window;
globalThis.location = window.location;
globalThis.document = globalThis.document ?? { addEventListener: noop, removeEventListener: noop, referrer: "" };

const calls = [];
let reply = () => new Response("{}", { status: 200 });
globalThis.fetch = async (url, init) => {
  calls.push({ url: new URL(url), init });
  return reply(new URL(url));
};

let sdk;
let TopicApiError;
before(async () => {
  const mod = await import("../dist/index.js");
  TopicApiError = mod.TopicApiError;
  sdk = await mod.createTopicSDK({ apiBaseUrl: "https://api.example", helloTimeout: 50 });
});

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const SEED = "seed-uuid";

test("listMyRemixes 走 my-remixes，分页参数透传，返回原样列表", async () => {
  calls.length = 0;
  const body = {
    verseUuid: SEED, windowDays: 7, total: 1, truncated: false, pageIndex: 1, pageSize: 5, hasNext: false,
    list: [{ collectionUuid: "c1", title: "t", coverUrl: null, updatedAt: 1, assigns: { mole_image: "https://oss/x.png" } }],
  };
  reply = () => json(200, body);
  const res = await sdk.verse.listMyRemixes(SEED, { pageIndex: 1, pageSize: 5 });
  assert.deepEqual(res, body);
  const u = calls[0].url;
  assert.equal(u.pathname, `/v1/embed/verse/${SEED}/my-remixes`);
  assert.equal(u.searchParams.get("pageIndex"), "1");
  assert.equal(u.searchParams.get("pageSize"), "5");
  assert.equal(calls[0].init.method, "GET");
});

test("未登录：后端给空列表，不抛错，也不带 token", async () => {
  calls.length = 0;
  reply = () => json(200, { verseUuid: SEED, windowDays: 7, total: 0, truncated: false, pageIndex: 0, pageSize: 20, hasNext: false, list: [] });
  const res = await sdk.verse.listMyRemixes(SEED);
  assert.equal(res.list.length, 0);
  assert.equal(calls[0].init.headers["x-embed-token"], undefined);
  assert.equal(calls[0].url.searchParams.has("pageIndex"), false);
});

test("种子未登记：抛 TopicApiError 404，带 code 和可展示 message", async () => {
  reply = () => json(404, { code: "NOT_FOUND", message: "这个功能暂未开放" });
  await assert.rejects(sdk.verse.listMyRemixes("nope"), (e) => {
    assert.ok(e instanceof TopicApiError);
    assert.equal(e.statusCode, 404);
    assert.equal(e.code, "NOT_FOUND");
    assert.equal(e.message, "这个功能暂未开放");
    return true;
  });
});

test("importByLink 把链接放进 link 参数；未登录 401 带 code", async () => {
  calls.length = 0;
  reply = () => json(401, { code: "UNAUTHORIZED", message: "请先登录后再导入" });
  const link = "快来玩 https://t.nieta.art/abc?x=1&y=2";
  await assert.rejects(sdk.verse.importByLink(SEED, link), (e) => e.statusCode === 401 && e.code === "UNAUTHORIZED");
  assert.equal(calls[0].url.pathname, `/v1/embed/verse/${SEED}/import`);
  assert.equal(calls[0].url.searchParams.get("link"), link);
});

test("importByLink 成功返回单个作品", async () => {
  const item = { collectionUuid: "c2", title: null, coverUrl: null, updatedAt: 2, assigns: {} };
  reply = () => json(200, item);
  assert.deepEqual(await sdk.verse.importByLink(SEED, "https://app.nieta.art/x"), item);
});

test("非 JSON 错误体：没有 code，message 回落为 HTTP 状态", async () => {
  reply = () => new Response("bad gateway", { status: 502 });
  await assert.rejects(sdk.verse.listMyRemixes(SEED), (e) => e.statusCode === 502 && e.code === undefined && e.message === "HTTP 502");
});
