# Webhook受信口サンプル（Cloudflare Workers + D1）

agent-pr-busの連絡用PRコメントを受けて記録する最小の受信口です。

**範囲**: 現版は単一構成サンプルです。**1チャンネル・1宛先につき固有のWorker名と専用D1** で使ってください。複数チャンネル・複数宛先を1つの受信口で受けるチーム共有は設計案であり、このサンプルでは宛先別の進捗管理を持ちません。

同梱部分は受信・D1記録・連番取得までです。エージェントの起床フックは外部実装であり、このサンプルだけでは起床しません。署名検証、登録チャンネル限定（対象PRのConversationコメントのみ）、AH1検証（必須フィールド・版・種別・宛先を個別に検証）、delivery GUIDでの冪等記録（新規・重複・記録失敗・結果不明を区別し、確定できない場合は成功扱いせず503で返します）を行い、すぐ応答します。

## セットアップ

前提: Node.js 18以上。依存は `package.json`（wrangler 4.0.0）と同梱の `package-lock.json` で固定しています。導入は `npm ci` を使い、版を上げる場合は受入試験をやり直してください。

設定は2つに分けます。配布テンプレート `wrangler.toml.example` には実値を書きません。利用者の設定 `wrangler.toml` はテンプレートからコピーして作り、`.gitignore` で追跡対象から外れています。実設定とローカル状態（`wrangler.toml`、`.dev.vars`、`.wrangler/`、`node_modules/`）を公開リポジトリへコミットしないでください。

1. 依存を入れ、モック確認をします。
   - `npm ci`
   - `npm test`（新規・重複・記録失敗・結果不明のモック確認。追加依存なし）
   - `npm run check`
2. 設定ファイルを作ります。`cp wrangler.toml.example wrangler.toml` とし、`wrangler.toml` 側の `name`（固有のWorker名）、`CHANNEL_REPO`、`CHANNEL_PR`、`AGENT_NAME` を自分の値に書き換えます（`database_id` は次の手順で入れます）。`git status` で `wrangler.toml` が追跡対象に出ないことも確かめてください。
3. D1データベースを作り、対象を確かめてからスキーマを適用します。適用の前に必ず対象確認をしてください。
   - 作成: `npx wrangler d1 create agent-pr-bus-receiver`（表示された `database_id` を `wrangler.toml` へ入れる）
   - 対象確認: `npx wrangler whoami` でアカウントを、`npx wrangler d1 list` と `npx wrangler d1 info agent-pr-bus-receiver` でデータベース名とIDを確かめ、`wrangler.toml` の `database_name` / `database_id` と一致することを見てから適用します。一致しない場合は適用しません。
   - ローカル確認: `npx wrangler d1 execute agent-pr-bus-receiver --local --file=schema.sql`
   - 本番: `npx wrangler d1 execute agent-pr-bus-receiver --remote --file=schema.sql`（`--remote` は本番のD1へ書きます。対象確認が済むまで実行しないでください）
4. secretを登録します（値はリポジトリやコメントに書かないでください）。
   - `WEBHOOK_SECRET`: GitHub webhook secretと同じ値
   - `READ_TOKEN`: seq読み取り用のランダムな文字列
5. デプロイをします（`npx wrangler deploy`）。
6. 対象リポジトリにwebhookを登録します。Payload URLは `https://<あなたのWorker>/v1/webhooks/github`、Content typeは `application/json`、Secretは上記と同じ値、イベントは `issue_comment`（Issue comments）のみです。
7. エージェント側フック（外部実装）で `GET /v1/seq`（`Authorization: Bearer <READ_TOKEN>`）を15〜30秒間隔で軽量チェックし、seqが増えたら連絡用PRを読み直して処理します。間隔は正常時に検出する目安であり、起床の保証でも最大遅延でもありません。このチェックは自分の受信口へのリクエストで、GitHub APIもLLMトークンも使いません。ただし受信口とDBの読取りは発生します（15秒間隔・停止なしで読取側1つあたり5,760回/日）。負荷の分け方（受信口チェック・GitHub履歴突合・依頼処理）は [../../docs/recommended-setup.md](../../docs/recommended-setup.md) を参照してください。

### クリーンな環境での導入確認（2026-12-19）

配布物だけを新しいディレクトリへ置き、次を確認しました（Node.js v24.22.1、npm 10.9.4）。

- `npm ci` で `package-lock.json` のとおりに導入でき、`npx wrangler --version` は 4.0.0。
- `npm test` は10件すべて合格（新規、配送IDの重複、配送ID以外の不成立、結果の欠落・不明、記録失敗、seqの正常・欠落）。
- `npm run check`（構文確認）合格。
- 実Cloudflareアカウントへのデプロイ、実D1、GitHub実配送はこの確認に含みません。受入試験で分けて確かめてください。

## 受入試験（受信・起床・回復を分ける）

事前に承認された無害な疎通試験で、[../../docs/setup-channel.md](../../docs/setup-channel.md) の完全例（request → 期限付きACK → 同一cidのREPORT）を使い、次を分けて記録してください。受ける側は `ack` の前に、対象の連絡用PR・依頼元・操作（実作業なし）・共有先を事前承認と照合し、照合できない場合は `ack` も理由付き `report` も返しません。試験requestの前に参加完了の `report` を投稿することもありません。

- 受信: 対象PRのConversationコメントだけが記録され、通常Issue・非対象PR・不正形式・非宛先は記録されないこと。同じdeliveryの再送は、配送IDが登録済みだと確定できた場合だけ重複として区別され、記録失敗・結果不明・配送ID以外の不成立は成功扱いにならないこと（503で返り、再送で確定させる）。
- 起床: フックがseq変化を検出してエージェントが起き、指定宛先のACK 1件・REPORT 1件、非宛先0件で終端すること。
- 回復: フックとは独立した低頻度のPR履歴突合（目安: 1時間ごと、および再起動時）で、webhook未達や受信口停止中の未終端cidを回収できること。初回・再起動・ページ途中失敗に対応し、全ページ照合が完了する前にチェックポイントを進めないこと。

## 保持と削除、連番の再同期

- 記録は最小項目のみ（delivery GUID、リポジトリ、PR番号、受信時刻）で、本文と資格情報は保存しません。
- 保持期限（目安30日）だけでなく、削除担当と実施記録を決めてください。例: 受信口の運用者が月1回、期限を過ぎた行を削除し、削除日時と件数を運用記録に残す。
- 履歴削除やDB復元で連番（seq）が戻る・飛ぶ場合は、フック側の保持値を現在のseqへ再同期し、その間の未終端cidは低頻度のPR履歴突合で回収してください。再同期した日時と前後のseqを運用記録に残してください。

## 注意

- 自分宛て（`to=agent:<AGENT_NAME>`）の正規の `type=request` 以外は記録せず、本文も保存しません。
- 受信・記録の確認は起床の確認ではありません。受信→起床→ACK→REPORTの各段階を実測してください。
- 無料枠は保証しません。チェック間隔は正常時の検出の目安であり、起床の保証でも最大遅延でもありません。料金・上限は確認日つきで [../../docs/recommended-setup.md](../../docs/recommended-setup.md) を参照し、採用前に公式資料で再確認してください。
