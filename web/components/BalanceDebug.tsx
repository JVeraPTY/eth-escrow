"use client";

import {JsonRpcProvider} from "ethers";
import {useEffect, useState} from "react";
import {
  ANVIL_ACCOUNTS,
  ANVIL_RPC_URL,
  ESCROW_ADDRESS,
  getErc20Contract,
  getEscrowContract,
  type TokenInfo
} from "@/lib/contracts";
import {formatTokenAmount, isZeroAddress, normalizeError, shortenAddress} from "@/lib/format";

type BalanceDebugProps = {
  refreshKey: number;
};

type SubjectBalance = {
  address: string;
  eth: string;
  tokens: Array<{symbol: string; balance: string}>;
};

export function BalanceDebug({refreshKey}: BalanceDebugProps) {
  const [balances, setBalances] = useState<SubjectBalance[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function loadBalances() {
    if (isZeroAddress(ESCROW_ADDRESS)) {
      setBalances([]);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      const provider = new JsonRpcProvider(ANVIL_RPC_URL);
      const escrow = getEscrowContract(provider);
      const tokenAddresses = (await escrow.getAllowedTokens().catch(() => [] as string[])) as string[];

      const tokens = await Promise.all(
        tokenAddresses.map(async (address) => {
          const token = getErc20Contract(address, provider);
          const [symbol, name, decimals] = await Promise.all([
            token.symbol().catch(() => "UNKNOWN"),
            token.name().catch(() => "Unknown Token"),
            token.decimals().catch(() => 18)
          ]);

          return {
            address,
            symbol,
            name,
            decimals: Number(decimals)
          } satisfies TokenInfo;
        })
      );

      const subjects = [ESCROW_ADDRESS, ...ANVIL_ACCOUNTS];

      const nextBalances = await Promise.all(
        subjects.map(async (address) => {
          const ethBalance = await provider.getBalance(address);
          const tokenBalances = await Promise.all(
            tokens.map(async (token) => {
              const contract = getErc20Contract(token.address, provider);
              const balance = await contract.balanceOf(address);

              return {
                symbol: token.symbol,
                balance: formatTokenAmount(balance, token.decimals)
              };
            })
          );

          return {
            address,
            eth: formatTokenAmount(ethBalance, 18),
            tokens: tokenBalances
          } satisfies SubjectBalance;
        })
      );

      setBalances(nextBalances);
    } catch (loadError) {
      setError(normalizeError(loadError));
      setBalances([]);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadBalances();
  }, [refreshKey]);

  return (
    <section className="panel stack">
      <div className="row-between">
        <div>
          <h2>Balance Debug</h2>
          <p className="helper">Lectura directa de Anvil en {ANVIL_RPC_URL}</p>
        </div>
        <button className="button ghost" onClick={() => void loadBalances()} disabled={isLoading}>
          {isLoading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error ? <p className="error-text">{error}</p> : null}

      {balances.length === 0 ? (
        <p className="helper">No hay balances para mostrar todavia.</p>
      ) : (
        balances.map((entry, index) => (
          <article key={entry.address} className={index === 0 ? "card card-accent stack-sm" : "card stack-sm"}>
            <strong>{index === 0 ? "Escrow Contract" : `Account #${index - 1}`}</strong>
            <p className="helper">{shortenAddress(entry.address)}</p>
            <p>ETH: {entry.eth}</p>
            {entry.tokens.length === 0 ? (
              <p className="helper">No hay tokens permitidos aun.</p>
            ) : (
              entry.tokens.map((token) => (
                <p key={`${entry.address}-${token.symbol}`}>
                  {token.symbol}: {token.balance}
                </p>
              ))
            )}
          </article>
        ))
      )}
    </section>
  );
}
