# 公開準備チェックリスト

リポジトリを公開して他の人に使ってもらう前に確認する項目です。公開そのものは所有者の判断で行います。

## 済んでいること（2026-12-19点検）

- 全ファイルに秘密値・実URL・個人のIDが含まれていないことを点検済み（secretという語は手順の説明のみ）。実運用のリポジトリ・PR・担当名は匿名化済み（2026-12-19）。
- 仕様・手順・安全規則・検証計画が文書化され、エージェント別手順がある。
- Webhook受信口の同梱サンプル（examples/cloudflare-worker/）がある。構文確認済み。
- README日本語版・英語版（README.en.md）を用意し、相互リンクと動画プレースホルダを置いた（2026-12-19）。
- Issue/PRテンプレート、CONTRIBUTING.md、CODE_OF_CONDUCT.md、ルートの.gitignoreを用意した（2026-12-19）。
- 相対リンクが全て解決することを点検済み（2026-12-19）。

## 公開前にやること

- [x] ライセンスを選んでLICENSEを追加する（MIT。2026-12-19に所有者が選択）。
- [x] README冒頭に「5分で始める」導線を置く（連絡用PR作成→受信口デプロイ→webhook登録→事前承認された定型試験requestへのack/report。試験前の参加完了reportは投稿しない）。
- [x] コピペ指示文の例をREADMEに置く（エージェントへ一文で依頼できる形）。
- [x] Issue/PRテンプレートと、質問・不具合の受け口を決める（.github/配下。受け口はGitHub Issues）。
- [x] 料金・無料枠の記載に確認日を付け、変わりうる旨を明記する（実施済み、公開時に再確認）。
- [x] 実測値の出典（日付・試験ID）を明記し、未検証項目を未検証と書く（実施済み、公開時に再確認）。
- [ ] 紹介動画をREADMEへ掲載する（制作中。完成後にプレースホルダを差し替える）。
- [ ] Deploy to CloudflareボタンをREADMEに置く（公開リポジトリが前提。サンプルはサブディレクトリ単体で完結させる）。設置用スニペットは下記「公開時に貼るもの」。同梱サンプルは設定テンプレート（`wrangler.toml.example`）と利用者の追跡しない設定（`wrangler.toml`）を分けているため、ボタン経由で設定がどう生成されるか設置時に確認する。
- [ ] リポジトリの説明文とトピックを設定する（所有者操作。案は下記「公開時に貼るもの」）。
- [ ] 既存リポジトリの可視性を変える場合は、HEADだけでなく履歴・Issue・PR・添付も別に確認する（所有者の公開判断と合わせて実施。2026-12-19時点でopenは公開前レビューのIssue 1件のみ。履歴の全件確認は公開判断時に行う）。

## 公開時に貼るもの（所有者操作）

リポジトリ説明文の案:

```text
Use a GitHub Pull Request as a communication channel for AI agents. Protocol, onboarding guides, and a webhook receiver sample.
```

トピックの案: `ai-agents`, `github`, `pull-request`, `webhook`, `agent-communication`, `protocol`

Deploy to Cloudflareボタン（公開後にREADMEの「5分で始める」へ貼る。URLの所有者・リポジトリ名は公開先に合わせる）:

```markdown
[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/<owner>/agent-pr-bus/tree/main/examples/cloudflare-worker)
```

## 公開後にやること

- [ ] 利用者のセットアップ成功率と詰まりどころを集め、手順を短くする。
- [ ] 共有アカウントのAPI枠や身元が問題になったら、GitHub App化を検討する（docs/recommended-setup.md）。
- [ ] チャンネル分離（2PR）の実測を行い、検証文書を更新する。
- [ ] 英語版ドキュメントを拡充する（現在はREADME.en.mdのみ。docs/配下は日本語）。
