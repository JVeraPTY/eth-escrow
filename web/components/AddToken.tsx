"use client";

import {useEffect, useState} from "react";
import {isAddress} from "ethers";
import {ESCROW_ADDRESS, getEscrowContract, getErc20Contract, type TokenInfo} from "@/lib/contracts";
import {useEthereum} from "@/lib/ethereum";
import {isZeroAddress, normalizeError, shortenAddress} from "@/lib/format";

type AddTokenProps = {
  refreshKey: number;
  onRefresh: () => void;
};

export function AddToken({refreshKey, onRefresh}: AddTokenProps) {
  const {provider, signer, account} = useEthereum();
  const [owner, setOwner] = useState<string | null>(null);
  const [allowedTokens, setAllowedTokens] = useState<TokenInfo[]>([]);
  const [tokenAddress, setTokenAddress] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  async function loadTokens() {
    if (!provider || isZeroAddress(ESCROW_ADDRESS)) {
      setAllowedTokens([]);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      const escrow = getEscrowContract(provider);
      const [ownerAddress, tokenAddresses] = await Promise.all([
        escrow.owner(),
        escrow.getAllowedTokens().catch(() => [] as string[])
      ]);

      setOwner(ownerAddress);

      const detailedTokens = await Promise.all(
        (tokenAddresses as string[]).map(async (address) => {
          const token = getErc20Contract(address, provider);

          try {
            const [symbol, name, decimals] = await Promise.all([
              token.symbol(),
              token.name(),
              token.decimals()
            ]);

            return {
              address,
              symbol,
              name,
              decimals: Number(decimals)
            } satisfies TokenInfo;
          } catch {
            return {
              address,
              symbol: "UNKNOWN",
              name: "Unknown Token",
              decimals: 18
            } satisfies TokenInfo;
          }
        })
      );

      setAllowedTokens(detailedTokens);
    } catch (loadError) {
      setError(normalizeError(loadError));
      setAllowedTokens([]);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!provider || !signer) {
      setError("Conecta la wallet para agregar tokens.");
      return;
    }

    if (!isAddress(tokenAddress)) {
      setError("Ingresa una direccion ERC20 valida.");
      return;
    }

    try {
      setIsSubmitting(true);
      setStatus("Enviando transaccion para allowlist...");
      setError(null);

      const escrow = getEscrowContract(provider).connect(signer) as ReturnType<typeof getEscrowContract>;
      const tx = await escrow.addToken(tokenAddress);
      await tx.wait();

      setStatus("Token agregado correctamente.");
      setTokenAddress("");
      await loadTokens();
      onRefresh();
    } catch (submitError) {
      setError(normalizeError(submitError));
    } finally {
      setIsSubmitting(false);
    }
  }

  useEffect(() => {
    void loadTokens();
  }, [provider, refreshKey]);

  const isOwner = account && owner && account.toLowerCase() === owner.toLowerCase();

  return (
    <section className="panel stack">
      <div>
        <h2>Allowed Tokens</h2>
        <p className="helper">Escrow: {shortenAddress(ESCROW_ADDRESS)}</p>
      </div>

      {isZeroAddress(ESCROW_ADDRESS) ? (
        <p className="helper error-text">Ejecuta `./deploy.sh` para cargar la direccion del contrato.</p>
      ) : null}

      {isOwner ? (
        <form className="stack-sm" onSubmit={handleSubmit}>
          <input
            className="input"
            placeholder="0x..."
            value={tokenAddress}
            onChange={(event) => setTokenAddress(event.target.value)}
          />
          <button className="button" disabled={isSubmitting}>
            {isSubmitting ? "Adding..." : "Add Token"}
          </button>
        </form>
      ) : (
        <p className="helper">Solo el owner puede agregar tokens a la allowlist.</p>
      )}

      {status ? <p className="success-text">{status}</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="stack-sm">
        <div className="row-between">
          <strong>Tokens permitidos</strong>
          <button className="button ghost" onClick={() => void loadTokens()} disabled={isLoading}>
            {isLoading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {allowedTokens.length === 0 ? (
          <p className="helper">No hay tokens permitidos todavia.</p>
        ) : (
          allowedTokens.map((token) => (
            <article key={token.address} className="card">
              <strong>{token.symbol}</strong>
              <p>{token.name}</p>
              <p className="helper">{token.address}</p>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
