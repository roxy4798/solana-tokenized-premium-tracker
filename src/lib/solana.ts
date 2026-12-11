// Direct Solana reads via @solana/web3.js (public mainnet RPC, no key).
// Used for: mint decimals + supply (needed to interpret the Jupiter quote),
// mint/freeze authority (risk panel), and the optional wallet watchlist
// (token accounts owned by the connected wallet for the tracked mints).
// All calls are best-effort: the tracker works fully without them.
import { Connection, PublicKey } from '@solana/web3.js';

const RPC_URL =
  (import.meta.env.VITE_SOLANA_RPC_URL as string | undefined) ??
  'https://api.mainnet-beta.solana.com';

let connection: Connection | null = null;
export function getConnection(): Connection {
  if (!connection) connection = new Connection(RPC_URL, 'confirmed');
  return connection;
}

export interface MintInfo {
  decimals: number;
  supplyUi: number | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  fetchedAt: string;
}

export async function fetchMintInfo(mintAddress: string): Promise<MintInfo> {
  const conn = getConnection();
  const mint = new PublicKey(mintAddress);
  const [supply, parsed] = await Promise.all([
    conn.getTokenSupply(mint),
    conn.getParsedAccountInfo(mint),
  ]);
  const data = parsed.value?.data;
  let mintAuthority: string | null = null;
  let freezeAuthority: string | null = null;
  if (data && typeof data === 'object' && 'parsed' in data) {
    const info =
      (data as { parsed: { info?: Record<string, unknown> } }).parsed.info ??
      {};
    mintAuthority =
      typeof info.mintAuthority === 'string' ? info.mintAuthority : null;
    freezeAuthority =
      typeof info.freezeAuthority === 'string' ? info.freezeAuthority : null;
  }
  return {
    decimals: supply.value.decimals,
    supplyUi: supply.value.uiAmount,
    mintAuthority,
    freezeAuthority,
    fetchedAt: new Date().toISOString(),
  };
}

export function isValidSolanaAddress(address: string): boolean {
  try {
    new PublicKey(address);
    return true;
  } catch {
    return false;
  }
}

/** Balances of the tracked mints held by a wallet (for the watchlist panel). */
export async function fetchWalletTrackedBalances(
  walletAddress: string,
  mints: string[],
): Promise<Array<{ mint: string; uiAmount: number }>> {
  const conn = getConnection();
  const owner = new PublicKey(walletAddress);
  const out: Array<{ mint: string; uiAmount: number }> = [];
  for (const mint of mints) {
    try {
      const res = await conn.getParsedTokenAccountsByOwner(owner, {
        mint: new PublicKey(mint),
      });
      for (const acc of res.value) {
        const info = acc.account.data.parsed?.info?.tokenAmount;
        if (info && Number(info.uiAmount) > 0) {
          out.push({ mint, uiAmount: Number(info.uiAmount) });
        }
      }
    } catch {
      // one mint failing must not break the rest
    }
  }
  return out;
}
