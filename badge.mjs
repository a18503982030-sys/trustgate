// Phase 2 of registration: put the "Verified by Concordium" badge into the
// Agent Card and pin the new card hash on-chain.
//
//   node badge.mjs build <token_id>
//     -> asks the MCP service (build_agent_badge) to merge the badge into the
//        currently hosted card; writes agent-card-1717.badged.json + its SHA-256.
//        Upload agent-card-1717.badged.json as agent-card.json, then run pin.
//
//   node badge.mjs pin <token_id>
//     -> hashes the card file as it now stands, asks the MCP service for a
//        setAgentURI payload (build_set_agent_uri), signs + submits it, then
//        verifies the result with check_badge + verify_agent_card.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { ACCOUNT, mcpCall, sendRegistryCall, outcomeOf, EXPLORER_TX } from './lib.mjs';

const AGENT_URI = 'https://raw.githubusercontent.com/a18503982030-sys/trustgate/main/agent-card-1717.json';
const [phase, tokenId] = process.argv.slice(2);
if (!phase || !tokenId) {
  console.error('usage: node badge.mjs build|pin <token_id>');
  process.exit(1);
}

if (phase === 'build') {
  const current = fs.readFileSync(new URL('./agent-card-1717.json', import.meta.url), 'utf8');
  const out = await mcpCall('build_agent_badge', {
    card_json: current,
    owner_account: ACCOUNT,
    token_id: tokenId,
  });
  const card = out.agent_card_json ?? out.card_json ?? out.merged_card_json;
  if (!card) {
    console.log(JSON.stringify(out, null, 2));
    throw new Error('badge build output did not include a card — inspect above');
  }
  fs.writeFileSync(new URL('./agent-card-1717.badged.json', import.meta.url), card);
  const hash = crypto.createHash('sha256').update(card).digest('hex');
  console.log('badged card written to agent-card-1717.badged.json');
  console.log('badged card sha256:', hash);
  console.log('token_address:', out.token_address ?? '(see card)');
  console.log('NEXT: upload agent-card-1717.badged.json as agent-card-1717.json at', AGENT_URI, 'then run: node badge.mjs pin', tokenId);
} else if (phase === 'pin') {
  const bytes = fs.readFileSync(new URL('./agent-card-1717.json', import.meta.url));
  const metadataHash = crypto.createHash('sha256').update(bytes).digest('hex');
  console.log('pinning card sha256:', metadataHash);
  const built = await mcpCall('build_set_agent_uri', {
    token_id: tokenId,
    agent_uri: AGENT_URI,
    metadata_hash_hex: metadataHash,
    sender: ACCOUNT,
  });
  const { hash, summary } = await sendRegistryCall({
    receiveName: built.receive_name,
    parameterHex: built.parameter_hex,
    energy: built.suggested_energy ?? 30000,
  });
  console.log('setAgentURI tx:', hash, EXPLORER_TX + hash);
  console.log('outcome:', outcomeOf(summary));
  const check = await mcpCall('check_badge', { id: ACCOUNT });
  console.log('check_badge:', JSON.stringify(check, null, 2));
  const verify = await mcpCall('verify_agent_card', { token_id: tokenId, fetch: true });
  console.log('verify_agent_card:', JSON.stringify(verify, null, 2));
} else {
  console.error('unknown phase:', phase);
  process.exit(1);
}
