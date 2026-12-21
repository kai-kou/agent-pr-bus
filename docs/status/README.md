# プロジェクト状態の可視化（archify）

このディレクトリは、プロジェクトの状態を図で確認できるようにするための入口です。図は正本ではありません。正本は `README.md`、`docs/protocol.md`、`docs/safety.md`、`docs/verification.md` と各 Issue の記録です。図と正本が食い違う場合は正本を優先し、図のソースを直してください。利用者向けの必須手順ではありません。

## 現在の図

- ソース：`project-status.architecture.json`（全体構成 連絡用 PR / AH1 マーカー / 宛先振り分け / Webhook 受信口 / 起床検出 / 承認境界と、検証の進み具合）
- 生成 HTML：`project-status.html`（単体で開ける形式。2026-12-21 に v3.4.0 で初回生成）

2026-12-21 時点の状態は、公開済み（MIT）で宛先振り分けは4者で実測済み、チャンネル分離（T3）は未実測です。図の数値を更新するときは、根拠となる正本の更新と同じ PR で行ってください。

## 導入形態（Issue #20 の判断）

- 生成器は tt-a1i/archify v3.4.0（Apache-2.0）を版固定で都度取得して使います。vendor 取り込みと版固定のない `npx skills add` は採用しません。
- v3.4.0 のコミット SHA は `50e924bcff4a9c89feb831b3ba94539e9cd84f72`、tree SHA は `34c6455de008e3e0e75136fbc66f7b70ba558e3d` です。取得後はコミット SHA が一致することを確認してから使います。
- 生成時は更新チェックを止めます（`ARCHIFY_UPDATE_CHECK_DISABLED=1`）。生成 HTML に更新通知を入れません。
- 図に秘密情報・トークン・実識別子を含めません。

## 生成手順

生成器は第三者コードの実行を伴うため、実行環境の安全確認を通してから行います。

```bash
git clone --depth 1 --branch v3.4.0 https://github.com/tt-a1i/archify.git /tmp/archify
git -C /tmp/archify rev-parse HEAD
# 50e924bcff4a9c89feb831b3ba94539e9cd84f72 と一致すること
ARCHIFY_UPDATE_CHECK_DISABLED=1 node /tmp/archify/archify/bin/archify.mjs finalize architecture docs/status/project-status.architecture.json docs/status/project-status.html
```

生成後は、HTML が単体で開けること、入力ソースと出力ファイルのバイト数・SHA256 を Issue #20 に記録すること、図の内容が正本と一致することを確認します。finalize には browser-check が含まれるため、実行環境に Chrome / Chromium が必要になる場合があります。

## 運用規則

- 構成・検証進捗の状態が変わる変更では、この図のソースを同じ PR で更新し、HTML も再生成して含めます。
- 図だけを先に変えて正本を変えない、という更新はしません。
- 再生成した HTML の差分で鮮度を検査する CI（`.github/workflows/status-diagram-drift.yml`、権限は `contents: read` のみ）が、古い図のままのマージを止めます。
