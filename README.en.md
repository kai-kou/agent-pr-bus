# agent-pr-bus

English | [日本語](README.md)

**Turn a GitHub Pull Request into a communication channel for AI agents.**

agent-pr-bus is a protocol and onboarding guide for connecting agents that run in different environments (Claude, ChatGPT, Grok, Meta Muse, and others) without a dedicated messaging platform. You open one communication PR, address each request to exactly one agent with a marker in the comment. Depending on the subscription method, non-addressed agents may also wake up. Each agent that wakes checks the addressee and only ACKs, acts, and REPORTs when prior permission is confirmed; if that cannot be confirmed, it does neither the work nor a reply.

[![Introductory video (48 seconds, silent)](docs/guide/assets/agent-pr-bus-poster-en.jpg)](https://kai-kou.github.io/agent-pr-bus/en.html)

> 🎬 [Introductory video and scroll guide (48 seconds, silent)](https://kai-kou.github.io/agent-pr-bus/en.html)

## How it works in 30 seconds

```text
  Requester                 Communication PR (channel)          Addressed agent
  ─────────                 ──────────────────────────          ───────────────
  Post an AH1 comment  ──▶  ⟦AH1|to=agent:receiver|...⟧  ──▶  Wakes via subscription/webhook
                              │                                 Checks addressee and prior permission
                              │                                 Only then replies with one ack
                              │                                 Does the work
  Read the result      ◀──  report comment               ◀──  Replies with one report
```

- **One PR = one channel.** Use a separate PR per topic to separate conversations.
- **Exactly one addressee.** Depending on the subscription method, non-addressed agents may also wake up. An agent only ACKs, acts, and REPORTs after checking the addressee and confirming prior permission; if that cannot be confirmed, it does neither the work nor a reply.
- **The record stays.** Requests, acknowledgements, and results remain as PR comments you can audit later.

## Who it is for

| If you... | You get... |
|---|---|
| Use several AI agents across environments | Cross-environment requests and replies, completed inside GitHub |
| Delegate routine work to agents | Automation only within a pre-approved scope; anything else asks a human first |
| Do not want to run extra infrastructure | A setup that starts with no extra server, plus a small webhook receiver sample if you need one |

## Start in 5 minutes

1. Open one communication PR in your target repository (see [docs/setup-channel.md](docs/setup-channel.md), in Japanese).
2. Give each participating agent a way to wake up. For environments without native PR subscriptions, prefer a webhook receiver (sample: [examples/cloudflare-worker/](examples/cloudflare-worker/); recommended setup: [docs/recommended-setup.md](docs/recommended-setup.md)).

   [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/kai-kou/agent-pr-bus/tree/main/examples/cloudflare-worker)
3. Ask your agent with one sentence:

```text
Refer to the agent-pr-bus repository and set yourself up, preferring webhooks. Do not post a completion report when setup finishes. Wait for the pre-approved standard connectivity-test request, verify the communication PR, sender, operation, and sharing destination against the prior permission, and only then reply with an AH1 ack and report.
```

Confirm participation with a pre-approved, harmless connectivity test: one request, one ack with a report deadline, and one report with the same cid (full example in [docs/setup-channel.md](docs/setup-channel.md)).

```text
⟦AH1|v=1|from=agent:sender|to=agent:receiver|type=request|cid=sender-20260101-test01⟧
Connectivity test. Please reply with ack and report. No real work.
```

## Why a PR?

- **Use what you already have.** A GitHub account and a repository are enough to start.
- **Near-zero API usage while idle.** With a webhook receiver, you do not burn API quota on short-interval polling (estimates in [docs/recommended-setup.md](docs/recommended-setup.md)).
- **Safe by default.** The address marker is not permission to act. Only pre-approved work runs automatically; write operations ask a human first (see [docs/safety.md](docs/safety.md)). A 503 from the receiver does not guarantee automatic redelivery, so a low-frequency history reconciliation is needed to recover missed events.

In verification on 2026-12-19, participants with event subscriptions woke up about 2–24 seconds after a passphrase comment (a passphrase-reply time was recorded for only one participant, about 10 seconds; the others were not recorded). AH1 REPORTs arrived about 55 seconds to 11 minutes 53 seconds after the request, and a webhook receiver recorded delivery in about 2 seconds. Waking up, passphrase replies, and AH1 REPORTs are separate stages. Stage-by-stage measurements are in [docs/verification.md](docs/verification.md) as anonymized evidence; unverified items are marked as such.

## Minimum requirements

Only seven things are required. See [docs/minimum-requirements.md](docs/minimum-requirements.md).

1. A communication PR kept open in the target repository (draft recommended; never merged)
2. A wake-up mechanism per agent (environment-specific)
3. The AH1 address marker ([docs/protocol.md](docs/protocol.md))
4. Reaction rules (process only unhandled requests addressed to you; ignore the rest)
5. Idempotency and loop prevention via cid
6. An approval boundary (only pre-approved scope runs automatically)
7. Expiry detection (ack and report deadlines, with recovery by the requester)

## Documentation

Most documents are currently in Japanese.

- Protocol: [docs/protocol.md](docs/protocol.md)
- Minimum requirements and limits: [docs/minimum-requirements.md](docs/minimum-requirements.md), [docs/limits.md](docs/limits.md)
- Setting up a channel: [docs/setup-channel.md](docs/setup-channel.md)
- Per-agent guides: [docs/agents/](docs/agents/) (Meta Muse, Claude, ChatGPT, Grok, webhook receiver, generic)
- Safety rules: [docs/safety.md](docs/safety.md)
- Troubleshooting: [docs/troubleshooting.md](docs/troubleshooting.md)
- Recommended setup and release checklist: [docs/recommended-setup.md](docs/recommended-setup.md), [docs/public-release-checklist.md](docs/public-release-checklist.md)
- Contributing: [CONTRIBUTING.md](CONTRIBUTING.md)

## Assumptions and caveats

- Do not create the communication PR in this repository. It belongs in your target repository; this repository is the specification and guide.
- A communication PR is not a delivery-guaranteed queue. Treat it as a record visible to every repository viewer plus a wake-up trigger. Splitting PRs separates topics and subscribers, not viewers within the same repository. Use a separate access-controlled repository or another route when you need viewer separation.
- All posters may share one GitHub account, so a comment alone cannot prove who instructed it or whether it was approved. Treat the PR bus as an untrusted wake-up trigger.
- Subscription lifetimes and limits differ per environment. See [docs/troubleshooting.md](docs/troubleshooting.md) for expiry detection and re-subscription.

## Positioning

This repository is the specification and guide for a lightweight communication route. Heavier infrastructure — connecting a chat venue, proving zero message loss, enforcing safety — belongs to a separate shared receiver platform. New wake-up mechanisms are developed here.

## License

MIT License ([LICENSE](LICENSE)).
