import {BrowserProvider, Contract, JsonRpcProvider} from "ethers";

export const ESCROW_ADDRESS = "0x0B306BF915C4d645ff596e518fAf3F9669b97016";
export const TOKEN_A_ADDRESS = "0x959922bE3CAee4b8Cd9a407cc3ac1C251C2007B1";
export const TOKEN_B_ADDRESS = "0x9A9f2CCfdE556A7E9Ff0848998Aa4a0CFD8863AE";
export const ANVIL_RPC_URL = "http://localhost:8545";

export const ANVIL_ACCOUNTS = [
  "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
  "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
  "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC"
];

export const escrowAbi = [
  "function owner() view returns (address)",
  "function allowedTokensMap(address) view returns (bool)",
  "function getAllowedTokens() view returns (address[])",
  "function getAllOperations() view returns ((address creator,address tokenOffered,address tokenRequested,uint256 amountOffered,uint256 amountRequested,address reservedFulfiller,bool active,uint256 createdAt,uint256 expiresAt,address fulfiller)[])",
  "function getOperation(uint256 operationId) view returns ((address creator,address tokenOffered,address tokenRequested,uint256 amountOffered,uint256 amountRequested,address reservedFulfiller,bool active,uint256 createdAt,uint256 expiresAt,address fulfiller))",
  "function operationsCount() view returns (uint256)",
  "function isOperationExpired(uint256 operationId) view returns (bool)",
  "function addToken(address token)",
  "function createOperation(address tokenOffered,address tokenRequested,uint256 amountOffered,uint256 amountRequested,address reservedFulfiller,uint256 expiresAt) returns (uint256)",
  "function completeOperation(uint256 operationId)",
  "function cancelOperation(uint256 operationId)",
  "event TokenAdded(address indexed token)",
  "event OperationCreated(uint256 indexed operationId,address indexed creator,address indexed tokenOffered,address tokenRequested,uint256 amountOffered,uint256 amountRequested,address reservedFulfiller,uint256 expiresAt)",
  "event OperationCompleted(uint256 indexed operationId,address indexed fulfiller)",
  "event OperationCancelled(uint256 indexed operationId)"
] as const;

export const erc20Abi = [
  "function symbol() view returns (string)",
  "function name() view returns (string)",
  "function decimals() view returns (uint8)",
  "function balanceOf(address account) view returns (uint256)",
  "function allowance(address owner,address spender) view returns (uint256)",
  "function approve(address spender,uint256 amount) returns (bool)"
] as const;

export type EscrowOperation = {
  creator: string;
  tokenOffered: string;
  tokenRequested: string;
  amountOffered: bigint;
  amountRequested: bigint;
  reservedFulfiller: string;
  active: boolean;
  createdAt: bigint;
  expiresAt: bigint;
  fulfiller: string;
};

export type TokenInfo = {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
};

export function getEscrowContract(provider: BrowserProvider | JsonRpcProvider) {
  return new Contract(ESCROW_ADDRESS, escrowAbi, provider);
}

export function getErc20Contract(address: string, provider: BrowserProvider | JsonRpcProvider) {
  return new Contract(address, erc20Abi, provider);
}
