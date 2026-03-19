"use client";

import {isAddress, parseUnits, ZeroAddress} from "ethers";
import {useEffect, useState} from "react";
import {ESCROW_ADDRESS, getErc20Contract, getEscrowContract, type TokenInfo} from "@/lib/contracts";
import {useEthereum} from "@/lib/ethereum";
import {formatDurationMinutes, isZeroAddress, normalizeError} from "@/lib/format";

type CreateOperationProps = {
  refreshKey: number;
  onRefresh: () => void;
};

export function CreateOperation({refreshKey, onRefresh}: CreateOperationProps) {
  const {provider, signer, account} = useEthereum();
  const [tokens, setTokens] = useState<TokenInfo[]>([]);
  const [tokenOffered, setTokenOffered] = useState("");
  const [tokenRequested, setTokenRequested] = useState("");
  const [amountOffered, setAmountOffered] = useState("");
  const [amountRequested, setAmountRequested] = useState("");
  const [reservedFulfiller, setReservedFulfiller] = useState("");
  const [expirationMinutes, setExpirationMinutes] = useState("60");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function loadAllowedTokens() {
    if (!provider || isZeroAddress(ESCROW_ADDRESS)) {
      setTokens([]);
      return;
    }

    try {
      setError(null);
      const escrow = getEscrowContract(provider);
      const tokenAddresses = (await escrow.getAllowedTokens().catch(() => [] as string[])) as string[];
      const items = await Promise.all(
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

      setTokens(items);

      if (!tokenOffered && items[0]) setTokenOffered(items[0].address);
      if (!tokenRequested && items[1]) setTokenRequested(items[1].address);
    } catch (loadError) {
      setError(normalizeError(loadError));
      setTokens([]);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!provider || !signer || !account) {
      setError("Conecta tu wallet para crear una operacion.");
      return;
    }

    if (!tokenOffered || !tokenRequested) {
      setError("Selecciona ambos tokens.");
      return;
    }

    if (tokenOffered.toLowerCase() === tokenRequested.toLowerCase()) {
      setError("Token A y Token B deben ser distintos.");
      return;
    }

    const offeredToken = tokens.find((token) => token.address === tokenOffered);
    const requestedToken = tokens.find((token) => token.address === tokenRequested);

    if (!offeredToken || !requestedToken) {
      setError("No se pudo resolver la metadata de los tokens.");
      return;
    }

    if (reservedFulfiller && !isAddress(reservedFulfiller)) {
      setError("La direccion del fulfiller reservado no es valida.");
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      setStatus("Aprobando Token A...");

      const amountOfferedWei = parseUnits(amountOffered || "0", offeredToken.decimals);
      const amountRequestedWei = parseUnits(amountRequested || "0", requestedToken.decimals);
      const expirationOffsetSeconds = Math.floor(Number(expirationMinutes || "0") * 60);

      if (!Number.isFinite(expirationOffsetSeconds) || expirationOffsetSeconds <= 0) {
        setError("La expiracion debe ser mayor a 0 minutos.");
        setIsSubmitting(false);
        return;
      }

      const expiresAt = BigInt(Math.floor(Date.now() / 1000) + expirationOffsetSeconds);
      const reservedFulfillerAddress = reservedFulfiller ? reservedFulfiller : ZeroAddress;

      const tokenAContract = getErc20Contract(tokenOffered, provider).connect(signer) as ReturnType<
        typeof getErc20Contract
      >;
      const approveTx = await tokenAContract.approve(ESCROW_ADDRESS, amountOfferedWei);
      await approveTx.wait();

      setStatus("Creando operacion de escrow...");
      const escrow = getEscrowContract(provider).connect(signer) as ReturnType<typeof getEscrowContract>;
      const tx = await escrow.createOperation(
        tokenOffered,
        tokenRequested,
        amountOfferedWei,
        amountRequestedWei,
        reservedFulfillerAddress,
        expiresAt
      );
      await tx.wait();

      setStatus("Operacion creada correctamente.");
      setAmountOffered("");
      setAmountRequested("");
      setReservedFulfiller("");
      setExpirationMinutes("60");
      onRefresh();
    } catch (submitError) {
      setError(normalizeError(submitError));
    } finally {
      setIsSubmitting(false);
    }
  }

  useEffect(() => {
    void loadAllowedTokens();
  }, [provider, refreshKey]);

  return (
    <section className="panel stack">
      <div>
        <h2>Create Operation</h2>
        <p className="helper">V2: expiracion obligatoria y comprador reservado opcional.</p>
      </div>

      <form className="stack-sm" onSubmit={handleSubmit}>
        <label className="stack-xs">
          <span>Token A offered</span>
          <select className="input" value={tokenOffered} onChange={(e) => setTokenOffered(e.target.value)}>
            <option value="">Select token</option>
            {tokens.map((token) => (
              <option key={token.address} value={token.address}>
                {token.symbol}
              </option>
            ))}
          </select>
        </label>

        <label className="stack-xs">
          <span>Amount A</span>
          <input
            className="input"
            inputMode="decimal"
            placeholder="100"
            value={amountOffered}
            onChange={(e) => setAmountOffered(e.target.value)}
          />
        </label>

        <label className="stack-xs">
          <span>Token B requested</span>
          <select className="input" value={tokenRequested} onChange={(e) => setTokenRequested(e.target.value)}>
            <option value="">Select token</option>
            {tokens.map((token) => (
              <option key={token.address} value={token.address}>
                {token.symbol}
              </option>
            ))}
          </select>
        </label>

        <label className="stack-xs">
          <span>Amount B</span>
          <input
            className="input"
            inputMode="decimal"
            placeholder="50"
            value={amountRequested}
            onChange={(e) => setAmountRequested(e.target.value)}
          />
        </label>

        <label className="stack-xs">
          <span>Reserved fulfiller (optional)</span>
          <input
            className="input"
            placeholder="0x... or empty for public order"
            value={reservedFulfiller}
            onChange={(e) => setReservedFulfiller(e.target.value)}
          />
        </label>

        <label className="stack-xs">
          <span>Expiration in minutes</span>
          <input
            className="input"
            inputMode="numeric"
            placeholder="60"
            value={expirationMinutes}
            onChange={(e) => setExpirationMinutes(e.target.value)}
          />
          <p className="helper">Expira en {formatDurationMinutes(expirationMinutes)}.</p>
        </label>

        <button className="button" disabled={isSubmitting || tokens.length < 2}>
          {isSubmitting ? "Submitting..." : "Approve + Create"}
        </button>
      </form>

      {status ? <p className="success-text">{status}</p> : null}
      {error ? <p className="error-text">{error}</p> : null}
    </section>
  );
}
