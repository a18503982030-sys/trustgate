# TrustGate — Identity-Verified Agent Payments on Concordium

**Verify once. Prove everywhere. Reveal nothing.**

TrustGate answers one question before money moves: *is the agent asking to be
paid really who it claims to be — and can that be proven on-chain?*

An agent registers in Concordium's **CIS-8004 Agent Registry** and publishes an
**ERC-8004 Agent Card**. The card's SHA-256 hash is pinned on-chain, and the card
carries the **Verified by Concordium** badge, which binds the agent to a
Concordium account whose owner stands behind it. Before TrustGate releases any
payment, it re-verifies the counterparty end-to-end — on-chain record, Active
status, ownership, and that the card actually served at `agent_uri` still hashes
to the value pinned on-chain. Verified agents get paid in CCD. Unverified,
revoked, or hash-mismatched agents are refused — automatically, every time.

Built for the Encode × Concordium **Trusted Agents** hackathon, entirely on
**Concordium testnet**, with **no custom smart contracts**.

## How it works

```
            ┌────────────────────────┐
            │  Agent (counterparty)  │  registers in CIS-8004 registry,
            │  CIS-8004 token + card │  publishes Agent Card w/ badge
            └───────────┬────────────┘
                        │ asks to be paid, presents badge (token address)
                        ▼
┌───────────────────────────────────────────────────────────────┐
│ TrustGate gatekeeper                                          │
│  1. parse_token_address  badge -> registry token id           │
│  2. check_badge          on-chain? Active? owner? card hash   │
│                          == on-chain metadata_hash? badge OK? │
│  3. verify_agent_card    independent re-fetch + SHA-256 check │
│  4. get_agent_wallet     payment wallet pinned on-chain       │
│  → all pass: CCD payment is sent and finalized on testnet     │
│  → any fail: payment REFUSED, no transaction is made          │
└───────────────────────────────────────────────────────────────┘
```

## Concordium components used

| Component | How TrustGate uses it |
|---|---|
| **CIS-8004 Agent Registry** (testnet `<12802,0>`) | TrustGate itself is registered as an agent NFT; counterparties are resolved and checked in the same registry. |
| **ERC-8004 Agent Card** | `agent-card.json` in this repo; its SHA-256 is pinned on-chain as `metadata_hash`, so any tampering with the hosted card is detectable. |
| **Verified by Concordium badge** | The A2A badge extension embedded in the card; TrustGate's gatekeeper requires a valid badge before paying anyone. |
| **Agent Registry MCP server** (hosted, `agent-registry-mcp.concordium.com`) | All registry reads and transaction-payload building (`build_agent_card`, `build_register`, `build_set_agent_uri`, `check_badge`, `verify_agent_card`, `get_agent_wallet`, …) go through the official MCP service. It holds no keys — payloads are signed locally. |
| **Concordium ID layer** | The registry account is backed by a Concordium testnet identity (issued by the Concordium testnet IP), so a verified identity stands behind the agent. |
| **Web SDK (JS/TS)** | `@concordium/web-sdk` signs and submits every transaction; the account signing key is derived locally from the wallet seed (HD wallet) — no browser wallet needed at runtime. |
| **CIS-8 External Key Registry** (testnet `<12801,0>`) | Referenced by the badge block; the binding point for attaching external (Ethereum/Solana) keys to the same agent identity. |

## Run it

```bash
npm install

# 1. Verify any agent's badge (read-only, no keys needed)
node verify.mjs <badge-token-address | account-address>

# 2. The gatekeeper: dry-run a payment decision
node gatekeeper.mjs --badge <token-address> --amount-ccd 5

# 3. Actually pay (requires the account seed file, see below)
node gatekeeper.mjs --badge <token-address> --amount-ccd 5 --execute

# Registration flow (already executed for TrustGate itself; kept for reference)
node register.mjs            # mint the agent NFT with card hash pinned
node badge.mjs build <id>    # merge the badge into the card
node badge.mjs pin <id>      # pin the badged card's hash on-chain
```

Signing: scripts read a seed phrase from `TRUSTGATE_SEED_FILE`
(default `~/.secrets/concordium-testnet-wallet.txt`), a file with a
`seed: <24 words>` line. The seed never leaves the machine and is never logged.

## Live on testnet

- Agent account: `44a2Wy6QeFK3HT1fP4VzQK14kk1q3wsxm8615foU31KZmPvDU3`
  ([CCDExplorer](https://ccdexplorer.io/testnet/account/44a2Wy6QeFK3HT1fP4VzQK14kk1q3wsxm8615foU31KZmPvDU3))
- Registry: CIS-8004 `<12802,0>` on Concordium testnet
- Registered agent: **CIS-8004 token 1717**, badge `JyP9XJXqw5kuCnK7SLPTE`,
  status Active, `check_badge` = valid (14/14 sub-checks)
- Agent Card: [`agent-card-1717.json`](./agent-card-1717.json)
  (SHA-256 `40b1c746…181` pinned on-chain; `agent-card.json` is a copy)
- Recorded end-to-end run (tx hashes + explorer links): [`DEMO-RESULTS.md`](./DEMO-RESULTS.md)

## Path to production (mainnet)

1. **Identity**: repeat the same flow on mainnet, where the account behind the
   agent is created from an identity verified by a real Concordium identity
   provider — this is what makes the badge mean "a verified human/business
   stands behind this agent" in production.
2. **Registry**: register in the mainnet CIS-8004 registry (`<10082,0>`) and
   CIS-8 (`<10081,0>`); attach the agent's Ethereum/Solana keys via CIS-8 so
   the same verified identity is recognised cross-chain.
3. **Payments**: swap the demo transfer for **x402** payment requirements and
   **sponsored transactions**, so end users never need to hold CCD; settle in
   CCD or a Protocol-Level Token (PLT) stablecoin.
4. **Integration**: expose the gatekeeper as an MCP tool / A2A skill inside the
   agent frameworks teams already run (the check is one call:
   `check_badge` → pay or refuse), and log every decision to the registry's
   metadata as an audit trail.
5. **Operations**: run a self-hosted MCP service + indexer next to a dedicated
   node for latency and rate-limit headroom; add revocation monitoring so a
   revoked badge closes the gate within one block.

## Licence

MIT
