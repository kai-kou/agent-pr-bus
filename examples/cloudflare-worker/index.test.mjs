// 受信口サンプルのモック確認（Node.js標準のテストランナー、追加依存なし）。
// 実行: npm test
// 確かめること: 新規記録、配送IDの重複、記録失敗、結果不明を成功扱いしないこと。
import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "./index.js";

const SECRET = "test-secret";
const ENV_BASE = {
  WEBHOOK_SECRET: SECRET,
  READ_TOKEN: "test-read-token",
  CHANNEL_REPO: "owner/repo",
  CHANNEL_PR: "1",
  AGENT_NAME: "receiver",
};

async function sign(body) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return "sha256=" + [...new Uint8Array(sig)]
    .map(b => b.toString(16).padStart(2, "0")).join("");
}

function payload() {
  return JSON.stringify({
    action: "created",
    repository: { full_name: "owner/repo" },
    issue: { number: 1, pull_request: { url: "https://example.invalid/pr/1" } },
    comment: {
      body: "⟦AH1|v=1|from=agent:sender|to=agent:receiver|type=request|cid=sender-20260101-test01⟧\n疎通試験です。",
    },
  });
}

// runResult: INSERT の run() が返す値（関数なら例外を投げる等に使える）
// existingRow: 配送ID照会の first() が返す値
function mockDb({ runResult, existingRow = null, seqRow = { seq: 3 } }) {
  return {
    prepare(sql) {
      return {
        bind() { return this; },
        async run() {
          if (typeof runResult === "function") return runResult();
          return runResult;
        },
        async first() {
          if (sql.includes("MAX(id)")) return seqRow;
          return existingRow;
        },
      };
    },
  };
}

async function post(env) {
  const body = payload();
  const request = new Request("https://example.invalid/v1/webhooks/github", {
    method: "POST",
    headers: {
      "x-hub-signature-256": await sign(body),
      "x-github-event": "issue_comment",
      "x-github-delivery": "delivery-1",
      "content-type": "application/json",
    },
    body,
  });
  const res = await worker.fetch(request, env);
  return { status: res.status, json: await res.json() };
}

test("新規: 書込み成功・changes=1 なら recorded", async () => {
  const env = { ...ENV_BASE, DB: mockDb({ runResult: { success: true, meta: { changes: 1 } } }) };
  const { status, json } = await post(env);
  assert.equal(status, 200);
  assert.deepEqual(json, { recorded: true, duplicate: false });
});

test("重複: changes=0 かつ配送IDが登録済みなら duplicate", async () => {
  const env = { ...ENV_BASE, DB: mockDb({
    runResult: { success: true, meta: { changes: 0 } }, existingRow: { id: 7 } }) };
  const { status, json } = await post(env);
  assert.equal(status, 200);
  assert.deepEqual(json, { recorded: false, duplicate: true });
});

test("不成立: changes=0 でも配送IDが無ければ重複にせず 503", async () => {
  const env = { ...ENV_BASE, DB: mockDb({
    runResult: { success: true, meta: { changes: 0 } }, existingRow: null }) };
  const { status, json } = await post(env);
  assert.equal(status, 503);
  assert.equal(json.recorded, false);
  assert.notEqual(json.duplicate, true);
});

test("結果不明: meta が欠けたら成功扱いせず 503", async () => {
  const env = { ...ENV_BASE, DB: mockDb({ runResult: { success: true } }) };
  const { status, json } = await post(env);
  assert.equal(status, 503);
  assert.equal(json.recorded, false);
});

test("結果不明: changes が欠けたら 0 に置き換えず 503", async () => {
  const env = { ...ENV_BASE, DB: mockDb({ runResult: { success: true, meta: {} } }) };
  const { status } = await post(env);
  assert.equal(status, 503);
});

test("結果不明: success でなければ changes=1 でも 503", async () => {
  const env = { ...ENV_BASE, DB: mockDb({ runResult: { success: false, meta: { changes: 1 } } }) };
  const { status } = await post(env);
  assert.equal(status, 503);
});

test("結果不明: changes が想定外の値なら 503", async () => {
  const env = { ...ENV_BASE, DB: mockDb({ runResult: { success: true, meta: { changes: 2 } } }) };
  const { status } = await post(env);
  assert.equal(status, 503);
});

test("記録失敗: DB が例外を投げたら 503", async () => {
  const env = { ...ENV_BASE, DB: mockDb({
    runResult: () => { throw new Error("db down"); } }) };
  const { status, json } = await post(env);
  assert.equal(status, 503);
  assert.equal(json.recorded, false);
});

test("seq: 正常なら連番を返す", async () => {
  const env = { ...ENV_BASE, DB: mockDb({ runResult: null, seqRow: { seq: 3 } }) };
  const res = await worker.fetch(new Request("https://example.invalid/v1/seq", {
    headers: { authorization: "Bearer test-read-token" },
  }), env);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { seq: 3 });
});

test("seq: 結果が欠けたら成功扱いせず 503", async () => {
  const env = { ...ENV_BASE, DB: mockDb({ runResult: null, seqRow: null }) };
  const res = await worker.fetch(new Request("https://example.invalid/v1/seq", {
    headers: { authorization: "Bearer test-read-token" },
  }), env);
  assert.equal(res.status, 503);
});
