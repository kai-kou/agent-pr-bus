# ローカル運用（GitHub Actions 不使用）

2026-12-25 の所有者指示により、本リポジトリでは GitHub Actions と Dependabot の自動更新を利用しない。
検証・公開・定期実行はすべて手元の環境（開発機または担当エージェントの実行環境）で完結させる。
PR を作る前とマージ前に、下記のローカル確認を実行し、結果を PR 本文に記録する。

## 状態図の確認

`docs/status/` を変更した場合は、版固定した archify で再生成して差分がないことを確認する。

```bash
git clone --depth 1 --branch v3.4.0 https://github.com/tt-a1i/archify.git /tmp/archify
test "$(git -C /tmp/archify rev-parse HEAD)" = "50e924bcff4a9c89feb831b3ba94539e9cd84f72"
test "$(git -C /tmp/archify rev-parse 'HEAD^{tree}')" = "34c6455de008e3e0e75136fbc66f7b70ba558e3d"
ARCHIFY_UPDATE_CHECK_DISABLED=1 node /tmp/archify/archify/bin/archify.mjs deliver architecture docs/status/project-status.architecture.json /tmp/project-status.html --quality showcase --json
cmp docs/status/project-status.html /tmp/project-status.html
```

## 解説ページの公開

`docs/guide/` を変更したら、手元から `gh-pages` ブランチへ反映して公開する
（Pages の配信元は `gh-pages` ブランチ）。

```bash
git subtree split --prefix docs/guide -b gh-pages-local
git push origin gh-pages-local:gh-pages --force-with-lease
git branch -D gh-pages-local
```

公開後は https://kai-kou.github.io/agent-pr-bus/ を開いて表示を確認する。
