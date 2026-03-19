"use client";

import {useEffect, useMemo, useState} from "react";
import {
  ESCROW_ADDRESS,
  getErc20Contract,
  getEscrowContract,
  type EscrowOperation,
  type TokenInfo
} from "@/lib/contracts";
import {useEthereum} from "@/lib/ethereum";
import {
  formatTimestamp,
  formatTokenAmount,
  isZeroAddress,
  normalizeError,
  shortenAddress
} from "@/lib/format";

type OperationsListProps = {
  refreshKey: number;
  onRefresh: () => void;
};

type OperationRecord = {
  id: number;
  operation: EscrowOperation;
};

type FilterMode = "all" | "active" | "completed" | "expired" | "mine";

export function OperationsList({refreshKey, onRefresh}: OperationsListProps) {
  const {provider, signer, account} = useEthereum();
  const [operations, setOperations] = useState<OperationRecord[]>([]);
  const [tokens, setTokens] = useState<Record<string, TokenInfo>>({});
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [loadingActionId, setLoadingActionId] = useState<number | null>(null);
  const [filter, setFilter] = useState<FilterMode>("all");

  async function loadOperations() {
    if (!provider || isZeroAddress(ESCROW_ADDRESS)) {
      setOperations([]);
      return;
    }

    try {
      setError(null);
      const escrow = getEscrowContract(provider);
      const tokenAddresses = (await escrow.getAllowedTokens().catch(() => [] as string[])) as string[];
      const totalOperations = Number(await escrow.operationsCount().catch(() => 0n));

      const tokenEntries = await Promise.all(
        tokenAddresses.map(async (address) => {
          const contract = getErc20Contract(address, provider);
          const [symbol, name, decimals] = await Promise.all([
            contract.symbol().catch(() => "UNKNOWN"),
            contract.name().catch(() => "Unknown Token"),
            contract.decimals().catch(() => 18)
          ]);

          return [
            address.toLowerCase(),
            {
              address,
              symbol,
              name,
              decimals: Number(decimals)
            } satisfies TokenInfo
          ] as const;
        })
      );

      const loadedOperations = await Promise.all(
        Array.from({length: totalOperations}, async (_, index) => {
          const operation = (await escrow.getOperation(index)) as EscrowOperation;

          return {
            id: index,
            operation: {
              creator: operation.creator,
              tokenOffered: operation.tokenOffered,
              tokenRequested: operation.tokenRequested,
              amountOffered: BigInt(operation.amountOffered),
              amountRequested: BigInt(operation.amountRequested),
              reservedFulfiller: operation.reservedFulfiller,
              active: operation.active,
              createdAt: BigInt(operation.createdAt),
              expiresAt: BigInt(operation.expiresAt),
              fulfiller: operation.fulfiller
            }
          } satisfies OperationRecord;
        })
      );

      setTokens(Object.fromEntries(tokenEntries));
      setOperations(loadedOperations);
    } catch (loadError) {
      setError(normalizeError(loadError));
      setOperations([]);
    }
  }

  async function handleCancel(operationId: number) {
    if (!provider || !signer) {
      setError("Conecta la wallet para cancelar.");
      return;
    }

    try {
      setLoadingActionId(operationId);
      setError(null);
      setStatus("Cancelando operacion...");
      const escrow = getEscrowContract(provider).connect(signer) as ReturnType<typeof getEscrowContract>;
      const tx = await escrow.cancelOperation(operationId);
      await tx.wait();
      setStatus("Operacion cancelada.");
      await loadOperations();
      onRefresh();
    } catch (actionError) {
      setError(normalizeError(actionError));
    } finally {
      setLoadingActionId(null);
    }
  }

  async function handleComplete(record: OperationRecord) {
    if (!provider || !signer) {
      setError("Conecta la wallet para completar.");
      return;
    }

    const requestedToken = tokens[record.operation.tokenRequested.toLowerCase()];

    if (!requestedToken) {
      setError("No se encontro metadata del token solicitado.");
      return;
    }

    try {
      setLoadingActionId(record.id);
      setError(null);
      setStatus("Aprobando Token B...");

      const token = getErc20Contract(record.operation.tokenRequested, provider).connect(signer) as ReturnType<
        typeof getErc20Contract
      >;
      const approveTx = await token.approve(ESCROW_ADDRESS, record.operation.amountRequested);
      await approveTx.wait();

      setStatus("Completando operacion...");
      const escrow = getEscrowContract(provider).connect(signer) as ReturnType<typeof getEscrowContract>;
      const tx = await escrow.completeOperation(record.id);
      await tx.wait();

      setStatus(
        `Operacion completada: ${formatTokenAmount(record.operation.amountRequested, requestedToken.decimals)} ${requestedToken.symbol} enviados al creador.`
      );
      await loadOperations();
      onRefresh();
    } catch (actionError) {
      setError(normalizeError(actionError));
    } finally {
      setLoadingActionId(null);
    }
  }

  useEffect(() => {
    void loadOperations();

    const interval = window.setInterval(() => {
      void loadOperations();
    }, 5000);

    return () => window.clearInterval(interval);
  }, [provider, refreshKey]);

  const orderedOperations = useMemo(() => [...operations].reverse(), [operations]);

  const filteredOperations = useMemo(() => {
    const now = Math.floor(Date.now() / 1000);

    return orderedOperations.filter((record) => {
      const isExpired = record.operation.active && Number(record.operation.expiresAt) < now;
      const isCompleted = !record.operation.active && !isZeroAddress(record.operation.fulfiller);
      const isMine = !!account && account.toLowerCase() === record.operation.creator.toLowerCase();

      switch (filter) {
        case "active":
          return record.operation.active && !isExpired;
        case "completed":
          return isCompleted;
        case "expired":
          return isExpired;
        case "mine":
          return isMine;
        default:
          return true;
      }
    });
  }, [orderedOperations, filter, account]);

  return (
    <section className="panel stack">
      <div className="row-between">
        <div>
          <h2>Operations</h2>
          <p className="helper">V2 usa `operationsCount + getOperation` y soporta expiracion.</p>
        </div>
        <button className="button ghost" onClick={() => void loadOperations()}>
          Refresh
        </button>
      </div>

      <div className="filter-row">
        {(["all", "active", "completed", "expired", "mine"] as FilterMode[]).map((mode) => (
          <button
            key={mode}
            className={filter === mode ? "button filter active-filter" : "button ghost filter"}
            onClick={() => setFilter(mode)}
            type="button"
          >
            {mode}
          </button>
        ))}
      </div>

      {status ? <p className="success-text">{status}</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      {filteredOperations.length === 0 ? (
        <p className="helper">No hay operaciones para ese filtro.</p>
      ) : (
        filteredOperations.map((record) => {
          const offeredToken = tokens[record.operation.tokenOffered.toLowerCase()];
          const requestedToken = tokens[record.operation.tokenRequested.toLowerCase()];
          const isCreator =
            !!account && account.toLowerCase() === record.operation.creator.toLowerCase();
          const isReserved =
            !isZeroAddress(record.operation.reservedFulfiller) &&
            !!record.operation.reservedFulfiller;
          const isAuthorizedFulfiller =
            !!account &&
            isReserved &&
            account.toLowerCase() === record.operation.reservedFulfiller.toLowerCase();
          const isExpired =
            record.operation.active &&
            Number(record.operation.expiresAt) < Math.floor(Date.now() / 1000);
          const statusLabel = isExpired
            ? "Expired"
            : record.operation.active
              ? "Active"
              : isZeroAddress(record.operation.fulfiller)
                ? "Cancelled"
                : "Closed";

          return (
            <article key={record.id} className="card stack-sm">
              <div className="row-between">
                <strong>Operation #{record.id}</strong>
                <span
                  className={
                    statusLabel === "Active"
                      ? "badge active"
                      : statusLabel === "Closed"
                        ? "badge closed"
                        : "badge neutral"
                  }
                >
                  {statusLabel}
                </span>
              </div>

              <p className="helper">Creator: {shortenAddress(record.operation.creator)}</p>
              <p className="helper">Created: {formatTimestamp(record.operation.createdAt)}</p>
              <p className="helper">Expires: {formatTimestamp(record.operation.expiresAt)}</p>
              <p className="helper">
                Reserved:
                {" "}
                {isReserved ? shortenAddress(record.operation.reservedFulfiller) : "Public order"}
              </p>
              <p>
                Offers{" "}
                <strong>
                  {offeredToken
                    ? `${formatTokenAmount(record.operation.amountOffered, offeredToken.decimals)} ${offeredToken.symbol}`
                    : record.operation.amountOffered.toString()}
                </strong>
              </p>
              <p>
                Wants{" "}
                <strong>
                  {requestedToken
                    ? `${formatTokenAmount(record.operation.amountRequested, requestedToken.decimals)} ${requestedToken.symbol}`
                    : record.operation.amountRequested.toString()}
                </strong>
              </p>

              {record.operation.active && isCreator ? (
                <button
                  className="button ghost"
                  onClick={() => void handleCancel(record.id)}
                  disabled={loadingActionId === record.id}
                >
                  {loadingActionId === record.id ? "Cancelling..." : "Cancel Operation"}
                </button>
              ) : null}

              {record.operation.active && !isExpired && !isCreator ? (
                <button
                  className="button"
                  onClick={() => void handleComplete(record)}
                  disabled={
                    loadingActionId === record.id || (isReserved && !isAuthorizedFulfiller)
                  }
                >
                  {loadingActionId === record.id
                    ? "Processing..."
                    : isReserved && !isAuthorizedFulfiller
                      ? "Reserved Order"
                      : "Approve + Complete"}
                </button>
              ) : null}
            </article>
          );
        })
      )}
    </section>
  );
}
