// agent-pr-bus Webhook受信口サンプル（Cloudflare Workers + D1）
// 範囲: 1チャンネル・1宛先につき固有のWorker名と専用D1で使う単一構成サンプル。
// 役割: 署名検証・登録チャンネル限定・AH1検証・冪等記録だけを行い、すぐ2xxを返す。
// 起床はエージェント側フックが GET /v1/seq の変化を軽量チェックして行う（外部実装）。
// 必要なsecret: WEBHOOK_SECRET（GitHub webhook secret）、READ_TOKEN（seq読み取り用）
// 必要なvars: CHANNEL_REPO（owner/repo）、CHANNEL_PR（番号）、AGENT_NAME（宛先名）

async function hmacHex(secret, body) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// AH1マーカーを構造化して検証する。必須フィールド・版・種別・宛先を個別に確かめる。
// 形式: ⟦AH1|v=1|from=agent:<名前>|to=agent:<名前>|type=request|cid=<cid>⟧
// 返信では in_reply_to が必須だが、この受信口は自分宛てrequestだけを記録対象にする。
function parseAh1Request(body, agentName) {
  const firstLine = (body || "").split("\n").find(l => l.trim())?.trim() || "";
  const m = firstLine.match(/^⟦AH1\|([^⟧]+)⟧$/);
  if (!m) return null;
  const fields = {};
  for (const part of m[1].split("|")) {
    const eq = part.indexOf("=");
    if (eq <= 0) return null;
    const key = part.slice(0, eq);
    const value = part.slice(eq + 1);
    if (!value || key in fields) return null;
    fields[key] = value;
  }
  const allowed = new Set(["v", "from", "to", "type", "cid", "in_reply_to"]);
  for (const key of Object.keys(fields)) if (!allowed.has(key)) return null;
  if (fields.v !== "1") return null;
  if (!/^(agent:[A-Za-z0-9_-]+|owner)$/.test(fields.from || "")) return null;
  if (fields.to !== `agent:${agentName}`) return null;
  if (fields.type !== "request") return null;
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{2,127}$/.test(fields.cid || "")) return null;
  if (fields.from === `agent:${agentName}`) return null; // 自分の投稿では起きない
  return fields;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/v1/seq") {
      if (!env.READ_TOKEN) return new Response("not configured", { status: 503 });
      const auth = request.headers.get("authorization") || "";
      if (!timingSafeEqual(auth, `Bearer ${env.READ_TOKEN}`)) {
        return new Response("unauthorized", { status: 401 });
      }
      try {
        const row = await env.DB.prepare(
          "SELECT COALESCE(MAX(id), 0) AS seq FROM deliveries").first();
        if (!row || !Number.isInteger(row.seq) || row.seq < 0) {
          return Response.json({ error: "seq unavailable" }, { status: 503 });
        }
        return Response.json({ seq: row.seq });
      } catch {
        return Response.json({ error: "seq unavailable" }, { status: 503 });
      }
    }

    if (request.method !== "POST" || url.pathname !== "/v1/webhooks/github") {
      return new Response("not found", { status: 404 });
    }
    if (!env.WEBHOOK_SECRET) return new Response("not configured", { status: 503 });

    const body = await request.text();
    const expected = "sha256=" + await hmacHex(env.WEBHOOK_SECRET, body);
    const actual = request.headers.get("x-hub-signature-256") || "";
    if (!timingSafeEqual(actual, expected)) {
      return new Response("bad signature", { status: 401 });
    }

    const event = request.headers.get("x-github-event");
    const delivery = request.headers.get("x-github-delivery");
    if (!delivery) return new Response("missing delivery id", { status: 400 });
    let payload;
    try { payload = JSON.parse(body); } catch { return new Response("bad json", { status: 400 }); }

    // 登録チャンネル限定: 対象リポジトリの対象PRのConversationコメント作成のみ。
    // 通常Issueのコメント（issue.pull_request がないもの）と非対象・不正形式は、
    // 起床用に記録せず、本文も保存しない。
    const repo = payload.repository?.full_name;
    const prNumber = payload.issue?.number;
    const isPullRequestConversation = Boolean(payload.issue?.pull_request);
    const ah1 = parseAh1Request(payload.comment?.body, env.AGENT_NAME);
    if (event !== "issue_comment" || payload.action !== "created"
        || repo !== env.CHANNEL_REPO
        || String(prNumber) !== String(env.CHANNEL_PR)
        || !isPullRequestConversation
        || !ah1) {
      return Response.json({ ignored: true });
    }

    // delivery GUIDを冪等キーに原子的に記録する。新規・重複・記録失敗・結果不明を区別し、
    // 確定できない場合は成功扱いしない（503で返し、再送で確定させる）。
    // 本文と資格情報は保存しない。
    try {
      const result = await env.DB.prepare(
        "INSERT OR IGNORE INTO deliveries (guid, repo, pr_number, received_at) VALUES (?, ?, ?, ?)")
        .bind(delivery, repo, prNumber, new Date().toISOString()).run();
      const changes = result?.meta?.changes;
      // 書込み成功と件数が確定できた場合だけ新規を返す。
      // 件数の欠落・想定外の値・成功でない結果は不明として成功扱いしない。
      if (result?.success !== true || (changes !== 0 && changes !== 1)) {
        return Response.json(
          { recorded: false, error: "write result unknown" }, { status: 503 });
      }
      if (changes === 1) return Response.json({ recorded: true, duplicate: false });
      // changes === 0 は、配送IDの既登録とは限らない（他の制約で入らなかった場合もある）。
      // 配送IDが実際に登録済みだと確定できた場合だけ重複として返す。
      const existing = await env.DB.prepare(
        "SELECT id FROM deliveries WHERE guid = ?").bind(delivery).first();
      if (existing) return Response.json({ recorded: false, duplicate: true });
      return Response.json(
        { recorded: false, error: "not recorded" }, { status: 503 });
    } catch {
      return Response.json({ recorded: false, error: "record failed" }, { status: 503 });
    }
  }
};
