// TrustGate gatekeeper: pay only verified agents.
//
//   node src/gatekeeper.mjs --badge <token-address> --amount-ccd <n> [--execute]
//
// Decision pipeline (every step is read from the chain / the hosted Agent
// Registry MCP service — nothing is taken on the counterparty's word):
//   1. Parse the badge (CIS-2 token address) -> registry token id.
//   2. check_badge: agent exists on-chain, status Active, owner matches the
//      badge, the card served at agent_uri hashes to the on-chain
//      metadata_hash, and the embedded badge block is well-formed.
//   3. verify_agent_card: independent re-fetch of agent_uri, SHA-256 vs chain.
//   4. get_agent_wallet: the payment wallet pinned in on-chain metadata.
// Only if 2+3 pass does the gate open: with --execute a real CCD transfer is
// sent from the TrustGate account to the agent's wallet and finalized.
// Otherwise the payment is REFUSED and no transaction is made.
import { mcpCall, sendTransfer, outcomeOf, EXPLORER_TX } from './lib.mjs';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const badge = opt('--badge');
const amountCcd = Number(opt('--amount-ccd') ?? '0');
const execute = args.includes('--execute');
if (!badge || !(amountCcd > 0)) {
  console.error('usage: node src/gatekeeper.mjs --badge <token-address> --amount-ccd <n> [--execute]');
  process.exit(1);
}
const log = (...a) => console.log(new Date().toISOString(), ...a);

log(`payment request: ${amountCcd} CCD for badge ${badge} (execute=${execute})`);

const parsed = await mcpCall('parse_token_address', { token_address: badge });
const tokenId = String(parsed.token_id_u64 ?? parsed.token_id);
log(`badge resolves to CIS-8004 token ${tokenId} in registry <${parsed.contract_index},${parsed.contract_subindex}>`);

const check = await mcpCall('check_badge', { id: badge });
log('check_badge badge_valid:', check.badge_valid, 'owner:', check.on_chain?.owner_account, 'status:', check.on_chain?.status);
const failed = Object.entries(check.checks || {}).filter(([, v]) => v === false).map(([k]) => k);
if (failed.length) log('failed sub-checks:', failed.join(', '));

const verify = await mcpCall('verify_agent_card', { token_id: tokenId, fetch: true });
log('verify_agent_card:', JSON.stringify(verify));

const walletInfo = await mcpCall('get_agent_wallet', { token_id: tokenId });
const wallet = walletInfo.agent_wallet ?? walletInfo.wallet ?? walletInfo.address ?? null;
log('on-chain payment wallet:', JSON.stringify(walletInfo));

const cardOk = verify && (verify.match === true || verify.hash_matches === true || verify.matches === true || verify.ok === true);
if (!check.badge_valid || !cardOk || !wallet) {
  log(`DECISION: REFUSED — badge_valid=${check.badge_valid} card_hash_ok=${cardOk} wallet=${wallet ?? 'none'}. No transaction sent.`);
  process.exit(0);
}

log('DECISION: VERIFIED — all checks passed.');
if (!execute) {
  log('dry run (no --execute): payment not sent.');
  process.exit(0);
}
const { hash, summary } = await sendTransfer(wallet, Math.round(amountCcd * 1e6));
log(`PAYMENT SENT: ${amountCcd} CCD -> ${wallet}`);
log('tx:', hash, EXPLORER_TX + hash);
log('outcome:', outcomeOf(summary));
