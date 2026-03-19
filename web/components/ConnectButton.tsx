"use client";

import {useEthereum} from "@/lib/ethereum";
import {shortenAddress} from "@/lib/format";

export function ConnectButton() {
  const {account, chainId, connect, disconnect, isConnecting, isMounted, error} = useEthereum();

  if (!isMounted) {
    return <div className="button ghost">Loading wallet...</div>;
  }

  if (!account) {
    return (
      <div className="stack-sm">
        <button className="button" onClick={() => void connect()} disabled={isConnecting}>
          {isConnecting ? "Connecting..." : "Connect Wallet"}
        </button>
        {error ? <p className="helper error-text">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="wallet-pill">
      <div>
        <strong>{shortenAddress(account)}</strong>
        <p className="helper">Chain ID: {chainId ?? "unknown"}</p>
      </div>
      <button className="button ghost" onClick={disconnect}>
        Disconnect
      </button>
    </div>
  );
}

