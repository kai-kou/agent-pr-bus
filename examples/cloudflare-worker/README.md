# Webhook受信口サンプル（Cloudflare Workers + D1）

agent-pr-busの連絡用PRコメントを受けて記録する最小の受信口です。

**範囲**: 現版は単一構成サンプルです。**1チャンネル・1宛先につき固有のWorker名と専用D1** で使ってください。複数チャンネル・複数宛先を1つの受信口で受けるチーム共有は設計案であり、このサンプルでは宛先別の進捗管理を持ちません。

同梱部分は受信・D1記録・連番取得までです。エージェントの起床フックは外部実装であり、このサンプルだけでは起床しません。署名検証、登録チャンネル限定（対象PRのConversationコメントのみ）、AH1検証（必須フィールド・版・種別・宛先を個別に検証）、delivery GUIDでの冪等記録（新規・重複・記録失敗を区別）を行い、すぐ応答します。

## セットアップ

前提: Node.js 18以上。依存は `package.json` で版を固定しています（wrangler 4.0.0）。自分のコピーでは `npm install` で生成される `package-lock.json` も一緒に保管し、版を上げる場合は受入試験をやり直してください。

1. D1データベースを作り、対象D1へスキーマを適用します。適用先を取り違えないよう、データベース名を確認してから実行してください。
   - ローカル確認: `npx wrangler d1 execute agent-pr-bus-receiver --local --file=schema.sql`
   - 本番: `npx wrangler d1 execute agent-pr-bus-receiver --remote --file=schema.sql`
2. `wrangler.toml` の `name`（固有のWorker名）、`CHANNEL_REPO`、`CHANNEL_PR`、`AGENT_NAME`、`database_id` を自分の値に書き換えます。実設定とローカル状態（`.dev.vars`、`.wrangler/`、`node_modules/`）は `.gitignore` で除外済みです。実値を公開リポジトリへコミットしないでください。
3. secretを登録します（値はリポジトリやコメントに書かないでください）。
   - `WEBHOOK_SECRET`: GitHub webhook secretと同じ値
   - `READ_TOKEN`: seq読み取り用のランダムな文字列
4. 構文確認とデプロイをします（`npm run check`、`npx wrangler deploy`）。
5. 対象リポジトリにwebhookを登録します。Payload URLは `https://<あなたのWorker>/v1/webhooks/github`、Content typeは `application/json`、Secretは上記と同じ値、イベントは `issue_comment`（Issue comments）のみです。
6. エージェント側フック（外部実装）で `GET /v1/seq`（`Authorization: Bearer <READ_TOKEN>`）を15〜30秒間隔で軽量チェックし、seqが増えたら連絡用PRを読み直して処理します。このチェックは自分の受信口へのリクエストで、GitHub APIもLLMトークンも使いません。ただし受信口とDBの読取りは発生します（15秒間隔・停止なしで読取側1つあたり5,760回/日）。

## 受入試験（受信・起床・回復を分ける）

事前に承認された無害な疎通試験で、[../../docs/setup-channel.md](../../docs/setup-channel.md) の完全例（request → 期限付きACK → 同一cidのREPORT）を使い、次を分けて記録してください。

- 受信: 対象PRのConversationコメントだけが記録され、通常Issue・非対象PR・不正形式・非宛先は記録されないこと。同じdeliveryの再送は重複として区別され、記録失敗は成功扱いにならないこと。
- 起床: フックがseq変化を検出してエージェントが起き、指定宛先のACK 1件・REPORT 1件、非宛先0件で終端すること。
- 回復: フックとは独立した低頻度のPR履歴突合（目安: 1時間ごと、および再起動時）で、webhook未達や受信口停止中の未終端cidを回収できること。初回・再起動・ページ途中失敗に対応し、全ページ照合が完了する前にチェックポイントを進めないこと。

## 保持と削除、連番の再同期

- 記録は最小項目のみ（delivery GUID、リポジトリ、PR番号、受信時刻）で、本文と資格情報は保存しません。
- 保持期限（目安30日）だけでなく、削除担当と実施記録を決めてください。例: 受信口の運用者が月1回、期限を過ぎた行を削除し、削除日時と件数を運用記録に残す。
- 履歴削除やDB復元で連番（seq）が戻る・飛ぶ場合は、フック側の保持値を現在のseqへ再同期し、その間の未終端cidは低頻度のPR履歴突合で回収してください。再同期した日時と前後のseqを運用記録に残してください。

## 注意

- 自分宛て（`to=agent:<AGENT_NAME>`）の正規の `type=request` 以外は記録せず、本文も保存しません。
- 受信・記録の確認は起床の確認ではありません。受信→起床→ACK→REPORTの各段階を実測してください。
- 無料枠や最大遅延は保証しません。料金・上限は確認日つきで [../../docs/recommended-setup.md](../../docs/recommended-setup.md) を参照し、採用前に公式資料で再確認してください。
