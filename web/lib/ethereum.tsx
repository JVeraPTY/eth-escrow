"use client";

import {
  BrowserProvider,
  type Eip1193Provider,
  JsonRpcSigner
} from "ethers";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";

type EthereumContextValue = {
  provider: BrowserProvider | null;
  signer: JsonRpcSigner | null;
  account: string | null;
  chainId: number | null;
  isMounted: boolean;
  isConnecting: boolean;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  refreshWalletState: () => Promise<void>;
};

declare global {
  interface Window {
    ethereum?: Eip1193Provider & {
      on?: (event: string, listener: (...args: unknown[]) => void) => void;
      removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
    };
  }
}

const EthereumContext = createContext<EthereumContextValue | null>(null);

export function EthereumProvider({children}: {children: React.ReactNode}) {
  const [provider, setProvider] = useState<BrowserProvider | null>(null);
  const [signer, setSigner] = useState<JsonRpcSigner | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function syncFromWallet(nextProvider: BrowserProvider) {
    const accounts = await nextProvider.send("eth_accounts", []);
    const network = await nextProvider.getNetwork();

    setChainId(Number(network.chainId));

    if (accounts.length === 0) {
      setAccount(null);
      setSigner(null);
      return;
    }

    const nextSigner = await nextProvider.getSigner();
    setSigner(nextSigner);
    setAccount(accounts[0]);
  }

  async function refreshWalletState() {
    if (!window.ethereum) {
      setError("MetaMask no esta disponible en este navegador.");
      return;
    }

    try {
      setError(null);
      const nextProvider = provider ?? new BrowserProvider(window.ethereum);
      setProvider(nextProvider);
      await syncFromWallet(nextProvider);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "No se pudo leer el estado de la wallet.");
    }
  }

  async function connect() {
    if (!window.ethereum) {
      setError("MetaMask no esta disponible en este navegador.");
      return;
    }

    setIsConnecting(true);
    try {
      setError(null);
      const nextProvider = new BrowserProvider(window.ethereum);
      setProvider(nextProvider);
      await nextProvider.send("eth_requestAccounts", []);
      await syncFromWallet(nextProvider);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "No se pudo conectar la wallet.");
    } finally {
      setIsConnecting(false);
    }
  }

  function disconnect() {
    setSigner(null);
    setAccount(null);
    setError(null);
  }

  useEffect(() => {
    setIsMounted(true);

    if (!window.ethereum) {
      return;
    }

    const handleAccountsChanged = (accounts: unknown) => {
      const nextAccounts = Array.isArray(accounts) ? (accounts as string[]) : [];
      setAccount(nextAccounts[0] ?? null);
      setSigner(null);
      void refreshWalletState();
    };

    const handleChainChanged = () => {
      void refreshWalletState();
    };

    void refreshWalletState();

    window.ethereum.on?.("accountsChanged", handleAccountsChanged);
    window.ethereum.on?.("chainChanged", handleChainChanged);

    return () => {
      window.ethereum?.removeListener?.("accountsChanged", handleAccountsChanged);
      window.ethereum?.removeListener?.("chainChanged", handleChainChanged);
    };
  }, []);

  const value = useMemo(
    () => ({
      provider,
      signer,
      account,
      chainId,
      isMounted,
      isConnecting,
      error,
      connect,
      disconnect,
      refreshWalletState
    }),
    [provider, signer, account, chainId, isMounted, isConnecting, error]
  );

  return <EthereumContext.Provider value={value}>{children}</EthereumContext.Provider>;
}

export function useEthereum() {
  const context = useContext(EthereumContext);

  if (!context) {
    throw new Error("useEthereum must be used within EthereumProvider");
  }

  return context;
}

