# Webhook受信口サンプル（Cloudflare Workers + D1）

agent-pr-busの連絡用PRコメントを受けて記録する最小の受信口です。署名検証、登録チャンネル限定、delivery GUIDでの冪等記録だけを行い、すぐ応答します。エージェントの起床は、フックが `GET /v1/seq` の変化を15〜30秒間隔で軽量チェックして行います（GitHub APIもLLMトークンも使いません）。

## セットアップ

1. D1データベースを作り、`schema.sql` を適用します。
2. `wrangler.toml` の `CHANNEL_REPO`、`CHANNEL_PR`、`AGENT_NAME`、`database_id` を自分の値に書き換えます。
3. secretを登録します（値はリポジトリやコメントに書かないでください）。
   - `WEBHOOK_SECRET`: GitHub webhook secretと同じ値
   - `READ_TOKEN`: seq読み取り用のランダムな文字列
4. デプロイします（`npx wrangler deploy`）。
5. 対象リポジトリにwebhookを登録します。Payload URLは `https://<あなたのWorker>/v1/webhooks/github`、Content typeは `application/json`、Secretは上記と同じ値、イベントは `issue_comment`（Issue comments）のみです。
6. エージェント側フックで `GET /v1/seq`（`Authorization: Bearer <READ_TOKEN>`）を軽量チェックし、seqが増えたら連絡用PRを読み直して処理します。

## 注意

- 自分宛て（`to=agent:<AGENT_NAME>`）の `type=request` 以外は記録せず、本文も保存しません。
- 記録は最小項目のみです。保持期限を決めて古い行を削除してください（目安30日）。
- 受信・記録の確認は起床の確認ではありません。受信→起床→ack→reportの各段階を実測してください。
