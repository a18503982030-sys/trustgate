// Register the TrustGate agent in the CIS-8004 Agent Registry (testnet).
//
// Flow:
//   1. Read agent-card.json (the exact bytes hosted at agent_uri) and hash it.
//   2. Ask the hosted Agent Registry MCP service to build the `register`
//      payload (build_register) — the MCP service holds no keys.
//   3. Sign + submit locally with the Web SDK, wait for finalization.
//   4. Read back the minted agent via agents_by_owner.
//
// Usage: node src/register.mjs
import fs from 'node:fs';
import crypto from 'node:crypto';
import { ACCOUNT, mcpCall, sendRegistryCall, outcomeOf, EXPLORER_TX } from './lib.mjs';

const AGENT_URI = 'https://raw.githubusercontent.com/a18503982030-sys/trustgate/main/agent-card-1717.json';

const cardBytes = fs.readFileSync(new URL('./agent-card.json', import.meta.url));
const metadataHash = crypto.createHash('sha256').update(cardBytes).digest('hex');
console.log('card sha256:', metadataHash);

const built = await mcpCall('build_register', {
  agent_uri: AGENT_URI,
  metadata_hash_hex: metadataHash,
  sender: ACCOUNT,
});
console.log('built register payload for', built.receive_name, 'on contract', JSON.stringify(built.contract_address));

const { hash, summary } = await sendRegistryCall({
  receiveName: built.receive_name,
  parameterHex: built.parameter_hex,
  energy: built.suggested_energy ?? 30000,
});
console.log('register tx:', hash, EXPLORER_TX + hash);
console.log('outcome:', outcomeOf(summary));

const owned = await mcpCall('agents_by_owner', { owner_account: ACCOUNT });
console.log('agents owned now:', JSON.stringify(owned, null, 2));
