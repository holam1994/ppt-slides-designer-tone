# Maintainer workflow

End every task handoff with an outstanding-items list. Identify untested behaviour, limitations, privacy or cost risks and the next step. State explicitly when nothing remains.

## No maintainer billing

Every feature, test, build, model download and release must run without a project-funded service. Never attach a payment method, use a maintainer credential, enable usage billing or overages, start a paid trial, provision hosted services or add a paid fallback. A free quota on a metered account is insufficient. If the cost cannot be established, leave the operation disabled, explain the risk and continue with a local alternative.

Use local tests and local builds. Keep model files, LFS, hosted automation and paid distribution out of this repository. Run `node --test tests/cost.test.cjs` from the repository root before distribution and on the clean extracted build. Follow [the release procedure](SECURITY.md). No script can verify a hosting account's billing settings from the local checkout.

Keep user projects and release evidence outside this repository. Use fictional fixtures and original artwork. Read [the team instructions](docs/agents.md) before routing development tasks. Disclose contributors and skill counts in the handoff. Keep per-user logs private.

Use the plugin directory as the only distributable runtime. The preview must work without network access. New external calls require a clear explanation of what leaves the device and a user-initiated action. Keep release checks and known limitations up to date in the README. Review the exact staged files and commit identity before publication. Never push unrelated history, credentials or a private project.
