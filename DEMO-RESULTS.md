# TrustGate — recorded end-to-end run (Concordium testnet, 2026-12-04)

All transactions below are real testnet transactions, finalized on-chain.
Account: `44a2Wy6QeFK3HT1fP4VzQK14kk1q3wsxm8615foU31KZmPvDU3` (20,000 test CCD)

## 1. Registration — TrustGate becomes a registered agent

`node register.mjs` — card built by the hosted Agent Registry MCP service
(`build_agent_card`), register payload built by `build_register`, signed
locally with the Web SDK (key derived from the wallet seed via
ConcordiumHdWallet) and submitted to CIS-8004 `<12802,0>`.

- Register tx: `5ec0c95fa8f9953632e84d1d5353c9b0881f98f270de833e87b218a7b85154c4`
  https://ccdexplorer.io/testnet/transaction/5ec0c95fa8f9953632e84d1d5353c9b0881f98f270de833e87b218a7b85154c4
- Minted agent: **CIS-8004 token 1717**, status **Active**
- Badge (CIS-2 token address): `JyP9XJXqw5kuCnK7SLPTE`
- Agent Card: https://raw.githubusercontent.com/a18503982030-sys/trustgate/main/agent-card-1717.json
- Card SHA-256 pinned on-chain: `40b1c746e4b86163492cd065658127108b60d6898137563ad1f341bcde569181`
- setAgentURI (badge pin) tx: `c3f7a59f2c11e93e1682a0443b10876199444bf39e49cfceb192bd7e6ed9b2a5`
  https://ccdexplorer.io/testnet/transaction/c3f7a59f2c11e93e1682a0443b10876199444bf39e49cfceb192bd7e6ed9b2a5
- `check_badge` after pinning: **badge_valid = true** — all 14 sub-checks pass
  (on-chain record, Active, owner, card hash == on-chain hash, badge block
  well-formed, token address, contracts, verify URL).
- `verify_agent_card`: **match = true**.

## 2. Gatekeeper pays a verified third-party agent

Counterparty: "Agent Report Card", CIS-8004 token 1255,
badge `JyP9YFFRjzw8JSc2qS8ai`, owner `3ZdJsmDtyeXqzsd29MNkF7NcGdDk7ZLPXS8uJfu8WgEGdLXY68`.

```
$ node gatekeeper.mjs --badge JyP9YFFRjzw8JSc2qS8ai --amount-ccd 5 --execute
payment request: 5 CCD for badge JyP9YFFRjzw8JSc2qS8ai (execute=true)
badge resolves to CIS-8004 token 1255 in registry <12802,0>
check_badge badge_valid: true owner: 3ZdJsmDt... status: Active
verify_agent_card: { ... "match":true }
on-chain payment wallet: {"agent_wallet":"3ZdJsmDtyeXqzsd29MNkF7NcGdDk7ZLPXS8uJfu8WgEGdLXY68"}
DECISION: VERIFIED — all checks passed.
PAYMENT SENT: 5 CCD -> 3ZdJsmDtyeXqzsd29MNkF7NcGdDk7ZLPXS8uJfu8WgEGdLXY68
tx: 9b823b4f288633784c77b12cea9ccfed0cc8d9a9fa8e22c73087e2cfde8cdb7e
```

- Payment tx: https://ccdexplorer.io/testnet/transaction/9b823b4f288633784c77b12cea9ccfed0cc8d9a9fa8e22c73087e2cfde8cdb7e

## 3. Gatekeeper refuses an unregistered badge

Counterparty: CIS-2 token address of token 999999 (never minted).

```
$ node gatekeeper.mjs --badge JyP9V5dupAgxNyUmSS4CG --amount-ccd 5 --execute
badge resolves to CIS-8004 token 999999 in registry <12802,0>
check_badge badge_valid: false
failed sub-checks: on_chain_agent_found
DECISION: REFUSED — badge_valid=false card_hash_ok=false wallet=none. No transaction sent.
```

## 4. Self-check

`node gatekeeper.mjs --badge JyP9XJXqw5kuCnK7SLPTE --amount-ccd 1` (dry run)
→ **DECISION: VERIFIED** for TrustGate's own badge.

## Explorer links

- Account: https://ccdexplorer.io/testnet/account/44a2Wy6QeFK3HT1fP4VzQK14kk1q3wsxm8615foU31KZmPvDU3
- Registry contract (CCDScan): https://testnet.ccdscan.io/contract/12802
