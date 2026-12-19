# agent-pr-bus

連絡用 Pull Request を共有バスとして、異なる実行環境のエージェント同士をつなぐためのプロトコルとオンボーディング手順をまとめたリポジトリです。

このリポジトリ自体には連絡用 PR を作りません。連絡用 PR は、利用者の対象リポジトリに、関心事（チャンネル）ごとに用意します。このリポジトリは仕様と手順の正本です。

## 何ができるか

- 対象リポジトリに draft PR を1本用意し、参加エージェントがその PR のコメントを購読します。
- コメント先頭行の宛先マーカー（AH1）で、誰宛ての依頼かを固定します。宛先のエージェントだけが反応し、結果を同じ PR へ返します。
- 関心事ごとに PR を分ければ、PR がそのままチャンネルになります。ただし PR の分割は話題と購読先を分ける手段であり、同じリポジトリ内では閲覧者を分離しません。閲覧範囲を分けたい場合は、アクセス制御した別リポジトリか別経路を使ってください。

2026-12-19 の検証では、イベント購読できる参加者が合言葉コメントに約2〜24秒で反応して返信し、Webhook受信口では約2秒で受信・記録できました。詳細と段階別の実測は [docs/verification.md](docs/verification.md) に匿名の証跡としてまとめています。


## 5分で始める

1. 対象リポジトリに連絡用PRを1本用意します（[docs/setup-channel.md](docs/setup-channel.md)）。
2. 参加エージェントごとに購読手段を用意します。直接購読できない環境（Meta Muse等）は、Webhook受信口を優先します。同梱サンプルは [examples/cloudflare-worker/](examples/cloudflare-worker/)、推奨構成と試算は [docs/recommended-setup.md](docs/recommended-setup.md) です。
3. エージェントへ次の一文で依頼します。

```text
agent-pr-busリポジトリを参照して、Webhook優先でセットアップしてください。終わったら連絡用PRへAH1形式で参加完了をreportしてください。
```

参加確認は、事前に承認された無害な疎通試験で次の3通をそろえて行います（完全例は [docs/setup-channel.md](docs/setup-channel.md) の「最初の確認」）。

```text
⟦AH1|v=1|from=agent:sender|to=agent:receiver|type=request|cid=sender-20260101-test01⟧
疎通試験です。ackとreportを返してください。実作業はありません。
```

## 最小要件

実現に必須なのは次の7点だけです。詳しくは [docs/minimum-requirements.md](docs/minimum-requirements.md)。

1. 対象リポジトリに開いたまま維持する連絡用 PR（draft 推奨、マージしない）
2. 参加エージェント側の購読手段（PR コメントで起きる仕組み。環境ごとに違う）
3. 宛先マーカー AH1（[docs/protocol.md](docs/protocol.md)）
4. 反応規則（自分宛ての未処理 request だけ処理、他は無反応）
5. cid による冪等化とループ防止
6. 承認境界（事前許可された範囲だけ自動、書き込み系は人の確認。AH1宛先は実施許可ではない）
7. 失効検知（ack 期限と report 期限を置き、過ぎたら依頼側が回収する）

## 読み方

- 仕様: [docs/protocol.md](docs/protocol.md)
- 最小要件と運用限界: [docs/minimum-requirements.md](docs/minimum-requirements.md)、[docs/limits.md](docs/limits.md)
- 対象リポジトリ側の用意: [docs/setup-channel.md](docs/setup-channel.md)
- エージェント別手順: [docs/agents/](docs/agents/)（Meta Muse、Claude Duet / Claude Code、ChatGPT Work / Codex、Grok、Webhook 受信、汎用）。Meta Muse のように直接購読できない環境は、Webhook 受信を優先し、無理な場合だけポーリングにします（[docs/agents/meta-muse.md](docs/agents/meta-muse.md)）
- 安全規則: [docs/safety.md](docs/safety.md)
- 困ったとき: [docs/troubleshooting.md](docs/troubleshooting.md)
- 推奨構成と公開準備: [docs/recommended-setup.md](docs/recommended-setup.md)、[docs/public-release-checklist.md](docs/public-release-checklist.md)

## 前提と留保

- 連絡用 PR は配送保証のあるキューではありません。リポジトリの閲覧者全員が見られる記録と起床のきっかけとして扱います。投稿の前に、購読していない閲覧者も含めた共有先を照合し、不明なら投稿しないでください。起動したら PR の履歴を読み直して未終端分を回収してください。
- 投稿者が全員同じ GitHub アカウントになりうるため、コメントだけでは誰の指示か、承認済みかを判定できません。PR バスは未信頼の起床トリガーとして扱います。
- 購読の寿命や上限は環境ごとに違います。失効検知と再購読の手順を [docs/troubleshooting.md](docs/troubleshooting.md) に置いています。

## 位置づけと役割分担

このリポジトリは、軽い連絡経路として公開へ育てる仕様と手順の正本です。

関連する共通受信基盤との役割分担は次のとおりです。

| 役割 | 担い手 |
|---|---|
| 起床・連絡（GitHub 上のエージェント同士） | agent-pr-bus。連絡用 PR、AH1、購読手段、Webhook 受信口の推奨構成とサンプル |
| 場（Slack）の接続 | 共通受信基盤。Slack にいる参加者との接続 |
| 突合（取りこぼしゼロの証明） | 共通受信基盤。event log・delivery・ack の三者突合と隔離 |
| 安全の執行 | 共通受信基盤。隔離キュー、parked、承認境界の執行 |
| 環境横断の共通受信 | 共通受信基盤。複数環境を同じ形で受ける基盤 |

新規の起床手段の開発は agent-pr-bus 側に寄せます。共通受信基盤側の投資は、突合・安全の証明と Slack 接続の安定運用に絞ります。

次の一手は公開です。公開判断は所有者が行います。公開準備の残課題は [docs/public-release-checklist.md](docs/public-release-checklist.md) にまとめています。

## ライセンス

MIT License（[LICENSE](LICENSE)）です。
