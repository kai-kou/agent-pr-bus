// agent-pr-bus Webhook受信口サンプル（Cloudflare Workers + D1）
// 役割: 署名検証・登録チャンネル限定・冪等記録だけを行い、すぐ2xxを返す。
// 起床はエージェント側フックが GET /v1/seq の変化を軽量チェックして行う。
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/v1/seq") {
      if (!env.READ_TOKEN) return new Response("not configured", { status: 503 });
      const auth = request.headers.get("authorization") || "";
      if (!timingSafeEqual(auth, `Bearer ${env.READ_TOKEN}`)) {
        return new Response("unauthorized", { status: 401 });
      }
      const row = await env.DB.prepare(
        "SELECT COALESCE(MAX(id), 0) AS seq FROM deliveries").first();
      return Response.json({ seq: row.seq });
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
    let payload;
    try { payload = JSON.parse(body); } catch { return new Response("bad json", { status: 400 }); }

    // 登録チャンネル限定: 対象リポジトリ・PR・issue_comment作成のみ。
    // 自分宛てrequest以外は記録せず、本文も保存しない。
    const repo = payload.repository?.full_name;
    const prNumber = payload.issue?.number;
    const commentBody = payload.comment?.body || "";
    const firstLine = commentBody.split("\n").find(l => l.trim()) || "";
    const isForMe = firstLine.includes("⟦AH1|")
      && firstLine.includes(`to=agent:${env.AGENT_NAME}`)
      && firstLine.includes("type=request");
    if (event !== "issue_comment" || payload.action !== "created"
        || repo !== env.CHANNEL_REPO
        || String(prNumber) !== String(env.CHANNEL_PR)
        || !isForMe) {
      return Response.json({ ignored: true });
    }

    // delivery GUIDを冪等キーに原子的に記録（再送・重複配送で二重起床しない）
    await env.DB.prepare(
      "INSERT OR IGNORE INTO deliveries (guid, repo, pr_number, received_at) VALUES (?, ?, ?, ?)")
      .bind(delivery, repo, prNumber, new Date().toISOString()).run();
    return Response.json({ recorded: true });
  }
};
