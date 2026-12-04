// TrustGate shared library.
// - Chain access: Concordium testnet via the public gRPC endpoint (Web SDK).
// - Signing: the account key is derived locally from the wallet seed phrase
//   (ConcordiumHdWallet). The seed file lives OUTSIDE this repository and is
//   never printed, logged or committed. Point TRUSTGATE_SEED_FILE at a file
//   containing a line `seed: <24 words>` (the Concordium Wallet export/backup
//   format used by this project), or accept the default path below.
// - Registry access: the hosted Concordium Agent Registry MCP service.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ConcordiumHdWallet,
  AccountAddress,
  CcdAmount,
  ContractAddress,
  ReceiveName,
  Parameter,
  Transaction,
  TransactionExpiry,
  Energy,
  buildBasicAccountSigner,
} from '@concordium/web-sdk';
import { ConcordiumGRPCNodeClient, credentials } from '@concordium/web-sdk/nodejs';

export const ACCOUNT = '44a2Wy6QeFK3HT1fP4VzQK14kk1q3wsxm8615foU31KZmPvDU3';
export const NETWORK = 'testnet';
export const REGISTRY_INDEX = 12802n;
export const REGISTRY_SUBINDEX = 0n;
export const MCP_URL = 'https://agent-registry-mcp.concordium.com/mcp';
export const EXPLORER_TX = 'https://ccdexplorer.io/testnet/transaction/';
export const EXPLORER_ACCT = 'https://ccdexplorer.io/testnet/account/';

export function getClient() {
  return new ConcordiumGRPCNodeClient(
    'grpc.testnet.concordium.com',
    20000,
    credentials.createSsl(),
    { timeout: 60000 },
  );
}

export function getSigner() {
  const file =
    process.env.TRUSTGATE_SEED_FILE ||
    path.join(os.homedir(), '.secrets/concordium-testnet-wallet.txt');
  const content = fs.readFileSync(file, 'utf8');
  const m = content.match(/^seed:\s*(.+)$/m);
  if (!m) throw new Error(`no seed line found in ${file}`);
  const wallet = ConcordiumHdWallet.fromSeedPhrase(m[1].trim(), 'Testnet');
  // Identity provider 0, identity 0, credential 0 — verified against the
  // on-chain credential public key before this project was built.
  const keyHex = Buffer.from(wallet.getAccountSigningKey(0, 0, 0)).toString('hex');
  return {
    signer: buildBasicAccountSigner(keyHex),
    address: AccountAddress.fromBase58(ACCOUNT),
  };
}

export async function mcpCall(tool, args = {}) {
  const res = await fetch(MCP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now() % 100000,
      method: 'tools/call',
      params: { name: tool, arguments: { network: NETWORK, ...args } },
    }),
  });
  const j = JSON.parse(await res.text());
  if (j.error) throw new Error(`MCP ${tool} error: ${JSON.stringify(j.error)}`);
  const text = (j.result?.content || []).map((c) => c.text ?? '').join('\n');
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function buildAndSend(buildTx) {
  const client = getClient();
  const { signer, address } = getSigner();
  const { nonce } = await client.getNextAccountNonce(address);
  const tx = buildTx()
    .addMetadata({
      sender: address,
      nonce,
      expiry: TransactionExpiry.fromEpochSeconds(Math.floor(Date.now() / 1000) + 600),
    })
    .build();
  const finalized = await Transaction.signAndFinalize(tx, signer);
  const hash = await client.sendTransaction(finalized);
  const summary = await client.waitForTransactionFinalization(hash);
  return { hash: hash.toString(), summary };
}

// Submit a CIS-8004 registry call whose wire parameter was built by the
// hosted MCP service (build_* tools return parameter_hex + receive_name).
export async function sendRegistryCall({ receiveName, parameterHex, energy }) {
  return buildAndSend(() =>
    Transaction.updateContract(
      {
        amount: CcdAmount.fromMicroCcd(0n),
        address: ContractAddress.create(REGISTRY_INDEX, REGISTRY_SUBINDEX),
        receiveName: ReceiveName.fromString(receiveName),
        message: Parameter.fromHexString(parameterHex),
      },
      Energy.create(BigInt(energy)),
    ),
  );
}

// Plain CCD transfer (the "payment" leg of the gatekeeper).
export async function sendTransfer(toBase58, microCcd) {
  return buildAndSend(() =>
    Transaction.transfer({
      amount: CcdAmount.fromMicroCcd(BigInt(microCcd)),
      toAddress: AccountAddress.fromBase58(toBase58),
    }),
  );
}

export function outcomeOf(summary) {
  // BlockItemSummary for an account transaction.
  const s = summary?.summary ?? summary;
  if (s?.outcome) return s.outcome;
  return JSON.stringify(summary, (_, v) => (typeof v === 'bigint' ? v.toString() : v)).slice(0, 300);
}
