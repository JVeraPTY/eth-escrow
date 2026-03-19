"use client";

import {useState} from "react";
import {AddToken} from "@/components/AddToken";
import {BalanceDebug} from "@/components/BalanceDebug";
import {ConnectButton} from "@/components/ConnectButton";
import {CreateOperation} from "@/components/CreateOperation";
import {OperationsList} from "@/components/OperationsList";
import {useEthereum} from "@/lib/ethereum";

export function EscrowDashboard() {
  const {account} = useEthereum();
  const [refreshKey, setRefreshKey] = useState(0);

  function bumpRefresh() {
    setRefreshKey((current) => current + 1);
  }

  return (
    <main className="app-shell">
      <header className="hero">
        <div>
          <p className="eyebrow">ERC20 OTC swap</p>
          <h1>Escrow DApp</h1>
          <p className="hero-copy">
            V2 con expiracion obligatoria, fulfiller reservado opcional y filtros de operaciones.
          </p>
        </div>
        <ConnectButton />
      </header>

      {!account ? (
        <section className="welcome panel">
          <h2>Conecta MetaMask para empezar</h2>
          <p>
            Usa la red local de Anvil en `http://localhost:8545` con chain id `31337` e importa las
            cuentas de prueba si quieres reproducir el flujo completo.
          </p>
        </section>
      ) : (
        <section className="dashboard-grid">
          <div className="stack">
            <AddToken refreshKey={refreshKey} onRefresh={bumpRefresh} />
            <CreateOperation refreshKey={refreshKey} onRefresh={bumpRefresh} />
          </div>
          <OperationsList refreshKey={refreshKey} onRefresh={bumpRefresh} />
          <BalanceDebug refreshKey={refreshKey} />
        </section>
      )}

      <footer className="footer">
        <p>Proyecto educativo de escrow ERC20. La V2 agrega expiracion y ordenes reservadas; aun no soporta partial fills ni fees.</p>
      </footer>
    </main>
  );
}
