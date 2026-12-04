// Verify any agent's "Verified by Concordium" badge before trusting it.
// Usage: node src/verify.mjs <badge-token-address | account-address>
//
// Combines three independent checks served by the hosted Agent Registry
// MCP service / REST API:
//   1. check_badge        — on-chain record, Active status, owner, card hash
//                           vs the live card served at agent_uri, badge block
//                           well-formedness (14 sub-checks).
//   2. verify_agent_card  — fetches agent_uri and compares its SHA-256 with
//                           the on-chain metadata_hash.
//   3. get_agent_wallet   — the payment wallet pinned on-chain for the agent.
import { mcpCall } from './lib.mjs';

const id = process.argv[2];
if (!id) {
  console.error('usage: node src/verify.mjs <badge | account>');
  process.exit(1);
}

const badge = await mcpCall('check_badge', { id });
console.log('check_badge badge_valid:', badge.badge_valid);
console.log('checks:', JSON.stringify(badge.checks));
if (badge.issues?.length) console.log('issues:', JSON.stringify(badge.issues));

const tokenId = badge.token_id;
if (tokenId !== undefined && tokenId !== null) {
  const verify = await mcpCall('verify_agent_card', { token_id: String(tokenId), fetch: true });
  console.log('verify_agent_card:', JSON.stringify(verify));
  const wallet = await mcpCall('get_agent_wallet', { token_id: String(tokenId) });
  console.log('get_agent_wallet:', JSON.stringify(wallet));
}
console.log(badge.badge_valid ? 'VERDICT: VERIFIED' : 'VERDICT: NOT VERIFIED');
