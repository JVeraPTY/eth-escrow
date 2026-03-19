"use client";

import {EthereumProvider} from "@/lib/ethereum";

export default function Providers({children}: {children: React.ReactNode}) {
  return <EthereumProvider>{children}</EthereumProvider>;
}

