# Dependency security review: 2027-01-01

The web mail transport uses Nodemailer 10.6.11, pinned with its lockfile. This
replaces the vulnerable 7.0.13 line. Node 24 satisfies its Node >=20 requirement.
The upstream bundled TypeScript declarations replace the local declaration shim.
`tests/smtp-transport.mjs` composes the application's bilingual multipart message
without network access; the queue tests cover claim/retry/deduplication separately.

References: [upstream release notes](https://github.com/nodemailer/nodemailer/blob/master/CHANGELOG.md),
[raw message advisory](https://github.com/advisories/GHSA-p6gq-j5cr-w38f),
[address parser advisory](https://github.com/advisories/GHSA-2x7j-588g-ccc2).

## Next.js and BOLT11 advisories resolved

Next.js, its third-party helpers, bundle analyzer and ESLint configuration are
pinned to 16.5.3. This includes the earlier critical `next/og` fix
[GHSA-vcvr-r3jv-pc5j](https://github.com/advisories/GHSA-vcvr-r3jv-pc5j) and
clears the advisories published against 16.3.8, including
[GHSA-2464-fhr4-w9xw](https://github.com/advisories/GHSA-2464-fhr4-w9xw),
[GHSA-673q-mjm6-r5xr](https://github.com/advisories/GHSA-673q-mjm6-r5xr) and
[GHSA-p3m5-59mp-jv5r](https://github.com/advisories/GHSA-p3m5-59mp-jv5r).
16.5.3 carries the internal-image response-socket fix upstream, so the local
backport and its installer are gone. `tests/image-optimizer-abort.mjs` still
guards the behavior; it calls a Next internal, so a future upgrade may need to
adjust its arguments. sharp is 0.35.6, the version Next asks for, so one copy is
installed. The `effect` and `mysql2` overrides only lift transitive packages to
fixed releases; remove them once their parents require those versions.

`@atomiqlabs/bolt11` 1.6.2 replaces `bolt11` 1.4.1 in validation and REVIEW
fixtures. Its reviewed source uses Noble signature recovery and bigint amounts;
the locked dependency tree no longer includes `secp256k1` or `elliptic`, removing
[GHSA-848j-6mx2-7j84](https://github.com/advisories/GHSA-848j-6mx2-7j84).
The published package was compared with the old parser and its
[pinned upstream source](https://github.com/atomiqlabs/bolt11/blob/ca077d2443972a38d338ad41e5329b867528b919/payreq.js).
The required REVIEW testnet network now includes WIF prefix 239. Production
still holds no invoice-signing key; REVIEW fixtures use the public test key.

Node 24 `npm ci` and full `npm audit` report zero vulnerabilities. Typecheck,
lint, production build and 143 commerce tests passed, including captured `d`/`h`
invoices, settlement and six new signature/amount/network/expiry regressions.
The existing metadata, duplicate-tag and settlement-proof checks remain intact.
These checks use isolated databases, REVIEW payments and capture mail; no live
payment or email is created.

Re-review the parser source on future upgrades, and before introducing production
signing. Keep validation and regression tests intact.
