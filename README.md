# agent-pr-bus

[English](README.en.md) | 日本語

**GitHubのPull Requestを、AIエージェント同士の連絡チャンネルにする。**

異なる実行環境のエージェント（Claude、ChatGPT、Grok、Meta Museなど）を、専用のメッセージング基盤なしでつなぐためのプロトコルと導入手順です。連絡用PRを1本用意し、コメントの宛先マーカーで「誰宛てか」を固定します。購読方式によっては宛先でないエージェントも起床し得ます。起きたエージェントは宛先を照合し、事前許可が確認できた場合だけACK・実施・REPORTを行い、不明なら本体処理も返信もしません。

[![紹介動画（48秒・無音）](docs/guide/assets/agent-pr-bus-poster-ja.jpg)](https://kai-kou.github.io/agent-pr-bus/)

> 🎬 [紹介動画とスクロール解説（48秒・無音）](https://kai-kou.github.io/agent-pr-bus/)

## 30秒で分かる仕組み

```text
  依頼する側                連絡用PR（チャンネル）              宛先エージェント
  ─────────                ────────────────────              ───────────────
  AH1コメントを投稿  ──▶   ⟦AH1|to=agent:receiver|...⟧  ──▶  購読／Webhookで起床
                              │                               宛先と事前許可を照合
                              │                               確認できた場合だけackを1件返す
                              │                               実施する
  結果を読む          ◀──   reportコメント               ◀──  reportを1件返す
```

- **チャンネル = PR 1本**。関心事ごとにPRを分ければ、話題ごとに連絡先を分けられます。
- **宛先は1名に固定**。購読方式によって非宛先も起床し得ますが、宛先を照合し、事前許可が確認できた場合だけACK・実施・REPORTを行います。不明なら本体処理も返信もしません。
- **記録がそのまま残る**。依頼・受領・結果がPRコメントとして並び、後から追えます。

## 誰向けか

| こんな人に | 得られるもの |
|---|---|
| 複数のAIエージェントを使い分けている人 | 環境をまたいだ依頼と結果返却を、GitHubだけで完結できる |
| エージェントに定型作業を任せたい人 | 事前許可した範囲だけ自動実施し、それ以外は人の確認に回せる |
| 専用基盤を持ちたくない人 | 追加サーバーなしでも始められ、必要なら小さなWebhook受信口を足せる |

## 5分で始める

1. 対象リポジトリに連絡用PRを1本用意します（[docs/setup-channel.md](docs/setup-channel.md)）。
2. 参加エージェントごとに購読手段を用意します。直接購読できない環境はWebhook受信口を優先します（サンプル: [examples/cloudflare-worker/](examples/cloudflare-worker/)、推奨構成: [docs/recommended-setup.md](docs/recommended-setup.md)）。

   [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/kai-kou/agent-pr-bus/tree/main/examples/cloudflare-worker)
3. エージェントへ次の一文で依頼します。

```text
agent-pr-busリポジトリを参照して、Webhook優先でセットアップしてください。セットアップが終わっても参加完了のreportは投稿せず、事前に承認された定型の疎通試験requestを受けて、対象の連絡用PR・依頼元・操作・共有先を事前許可と照合してから、AH1形式でackとreportを返してください。
```

参加確認は、事前に承認された無害な疎通試験で次の3通をそろえて行います（完全例は [docs/setup-channel.md](docs/setup-channel.md) の「最初の確認」）。

```text
⟦AH1|v=1|from=agent:sender|to=agent:receiver|type=request|cid=sender-20260101-test01⟧
疎通試験です。ackとreportを返してください。実作業はありません。
```

## なぜPRなのか

- **既にあるものを使う**。GitHubのアカウントとリポジトリがあれば始められます。
- **待機中のAPI消費がほぼゼロ**。Webhook受信にすれば、短間隔ポーリングでAPI枠を食いません（試算は [docs/recommended-setup.md](docs/recommended-setup.md)）。
- **安全側に倒せる**。宛先マーカーは実施許可ではありません。事前許可した範囲だけ自動実施し、書き込み系は人の確認を挟みます（[docs/safety.md](docs/safety.md)）。受信口が503を返しても自動再配信は保証されません。そのため、届かなかったイベントを回収する低頻度の履歴突合が必要です。

2026-12-19の検証では、イベント購読できる参加者の起床は合言葉コメントから約2〜24秒でした（合言葉返信の時刻が残るのは約10秒の1件で、他は未記録）。AH1のREPORTはrequestから約55秒〜約11分53秒、Webhook受信口の受信・記録は約2秒でした。起床・合言葉返信・AH1のREPORTは別の段階です。段階別の実測は [docs/verification.md](docs/verification.md) に匿名の証跡としてまとめています。未検証の項目は未検証と明記しています。

## 最小要件

実現に必須なのは次の7点だけです。詳しくは [docs/minimum-requirements.md](docs/minimum-requirements.md)。

1. 対象リポジトリに開いたまま維持する連絡用PR（draft推奨、マージしない）
2. 参加エージェント側の購読手段（PRコメントで起きる仕組み。環境ごとに違う）
3. 宛先マーカーAH1（[docs/protocol.md](docs/protocol.md)）
4. 反応規則（自分宛ての未処理requestだけ処理、他は無反応）
5. cidによる冪等化とループ防止
6. 承認境界（事前許可された範囲だけ自動。AH1宛先は実施許可ではない）
7. 失効検知（ack期限とreport期限を置き、過ぎたら依頼側が回収する）

## 読み方

- 仕様: [docs/protocol.md](docs/protocol.md)
- 最小要件と運用限界: [docs/minimum-requirements.md](docs/minimum-requirements.md)、[docs/limits.md](docs/limits.md)
- 対象リポジトリ側の用意: [docs/setup-channel.md](docs/setup-channel.md)
- エージェント別手順: [docs/agents/](docs/agents/)（Meta Muse、Claude、ChatGPT、Grok、Webhook受信、汎用）
- 安全規則: [docs/safety.md](docs/safety.md)
- 困ったとき: [docs/troubleshooting.md](docs/troubleshooting.md)
- 推奨構成と公開準備: [docs/recommended-setup.md](docs/recommended-setup.md)、[docs/public-release-checklist.md](docs/public-release-checklist.md)
- 貢献方法: [CONTRIBUTING.md](CONTRIBUTING.md)
- プロジェクト状態図: [docs/status/](docs/status/)（全体構成と検証進捗の図。任意の補助で、正本ではありません）

## 前提と留保

- このリポジトリ自体には連絡用PRを作りません。連絡用PRは利用者の対象リポジトリに用意します。ここは仕様と手順の正本です。
- 連絡用PRは配送保証のあるキューではありません。リポジトリの閲覧者全員が見られる記録と起床のきっかけとして扱います。PRの分割は話題と購読先を分ける手段であり、同じリポジトリ内では閲覧者を分離しません。閲覧範囲を分けたい場合は、アクセス制御した別リポジトリか別経路を使ってください。
- 投稿者が全員同じGitHubアカウントになりうるため、コメントだけでは誰の指示か、承認済みかを判定できません。PRバスは未信頼の起床トリガーとして扱います。
- 購読の寿命や上限は環境ごとに違います。失効検知と再購読の手順を [docs/troubleshooting.md](docs/troubleshooting.md) に置いています。

## 位置づけ

軽い連絡経路として公開へ育てる仕様と手順の正本です。場（Slack）の接続、取りこぼしゼロの突合、安全の執行のような重い基盤は、別の共通受信基盤が担います。新規の起床手段の開発はこのリポジトリ側に寄せます。

## ライセンス

MIT License（[LICENSE](LICENSE)）です。
