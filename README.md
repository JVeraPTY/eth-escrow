# Escrow DApp Project

## Current Status

This repository already includes a working escrow DApp implementation for OTC ERC20 token swaps on a local Anvil network.

The current version is a **functional v2** built on top of a simple base:

- Full swaps only.
- Only ERC20 tokens allowed by the owner whitelist.
- Mandatory expiration per operation.
- Optional reserved fulfiller.
- No fees.
- No partial fills.
- Intended for local development and educational demos.

## Actual Repository Structure

```text
eth-escrow/
├── sc/
│   ├── foundry.toml
│   ├── src/
│   │   ├── Escrow.sol
│   │   └── mocks/
│   │       └── MockERC20.sol
│   ├── script/
│   │   └── Deploy.s.sol
│   └── test/
│       └── Escrow.t.sol
├── web/
│   ├── app/
│   ├── components/
│   ├── lib/
│   │   ├── contracts.ts
│   │   ├── ethereum.tsx
│   │   └── format.ts
│   └── package.json
├── deploy.sh
├── deployment-info.txt
└── README.md
```

## Implemented Features

### Smart Contract

- `addToken(address)`: adds allowed ERC20 tokens.
- `createOperation(tokenOffered, tokenRequested, amountOffered, amountRequested, reservedFulfiller, expiresAt)`: creates an operation and escrows `tokenOffered`.
- `completeOperation(operationId)`: transfers `tokenRequested` to the creator and releases `tokenOffered` to the fulfiller.
- `cancelOperation(operationId)`: returns the escrowed token to the creator.
- `getAllowedTokens()`, `getAllOperations()`, `getOperation()`, `operationsCount()`, `isOperationExpired()`.

### Frontend

- MetaMask connection.
- Allowed token view.
- Owner-only token allowlisting.
- Operation creation with `approve + create`, expiration, and optional reserved fulfiller.
- Operation list with auto-refresh every 5 seconds.
- `all`, `active`, `completed`, `expired`, and `mine` filters.
- Operation completion with `approve + complete`.
- Creator-side cancellation.
- Balance panel for the contract and Anvil accounts.

## Stack

- Solidity `0.8.24`
- Foundry
- OpenZeppelin
- Next.js `14`
- React `18`
- TypeScript
- ethers `v6`

## Requirements

- `anvil`
- `forge`
- `cast`
- `node`
- `npm`
- MetaMask

## Quick Start

### 1. Start Anvil

```bash
anvil
```

The local network will be available at:

- RPC URL: `http://localhost:8545`
- Chain ID: `31337`

### 2. Deploy the Contracts and Mock Tokens

From the project root:

```bash
./deploy.sh
```

This script:

- Deploys `Escrow`.
- Deploys `TokenA` and `TokenB`.
- Adds both tokens to the whitelist.
- Mints `1000` tokens of each type to three Anvil accounts.
- Updates `web/lib/contracts.ts`.
- Generates `deployment-info.txt`.

### 3. Install Frontend Dependencies

```bash
cd web
npm install
```

### 4. Start the Frontend

```bash
npm run dev
```

In this session the frontend started correctly at `http://localhost:3001` because `3000` was already in use.

## MetaMask Setup

Add a custom network with these values:

- RPC URL: `http://localhost:8545`
- Chain ID: `31337`
- Currency Symbol: `ETH`

Import these test accounts if you want to reproduce the full flow:

- Account 0
  - Address: `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`
  - Private Key: `0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80`
- Account 1
  - Address: `0x70997970C51812dc3A010C7d01b50e0d17dc79C8`
  - Private Key: `0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d`
- Account 2
  - Address: `0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC`
  - Private Key: `0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a`

## Latest Local Deployment Addresses

If you ran `./deploy.sh` on the current local chain, these were the resulting addresses:

- Escrow: `0x0B306BF915C4d645ff596e518fAf3F9669b97016`
- TokenA: `0x959922bE3CAee4b8Cd9a407cc3ac1C251C2007B1`
- TokenB: `0x9A9f2CCfdE556A7E9Ff0848998Aa4a0CFD8863AE`

Note: if you restart Anvil and redeploy from a clean local chain, these addresses will usually remain stable; if nonce, key, or chain state changes, they may differ.

## Contract Tests

From `sc/`:

```bash
forge build
forge test
```

Validated status:

- `26/26` tests passing in `sc/test/Escrow.t.sol`.

## Validated End-to-End Flow in V1

A real test was executed with `cast` on Anvil using this scenario:

1. Account `0` approved `100 TKA` to the Escrow contract.
2. Account `0` created operation `#0` asking for `50 TKB`.
3. The contract was verified to be holding `100 TKA`.
4. Account `1` approved `50 TKB`.
5. Account `1` completed operation `#0`.
6. The operation was verified as closed and balances were verified as updated correctly.

### Final E2E Result

- `operationId = 0`
- `active = false`
- `fulfiller = 0x70997970C51812dc3A010C7d01b50e0d17dc79C8`

Final balances:

- Account `0`
  - `TKA = 900`
  - `TKB = 1050`
- Account `1`
  - `TKA = 1100`
  - `TKB = 950`
- Escrow Contract
  - `TKA = 0`

This confirms that the base atomic swap flow works correctly.

## V2 Additions

- Every order must include an expiration.
- An order can be public or reserved for a specific address.
- The frontend now uses `operationsCount() + getOperation()` to read operations.
- The UI shows expiration, reserved orders, and status filters.

## V2 Scope and Limitations

- Fee-on-transfer tokens are not supported.
- Partial fills are not supported.
- Fees are not supported.
- `getAllOperations()` still exists for compatibility, but the frontend no longer depends on it.
- The allowlist is centralized under the owner.
- Expired operations cannot be completed, but they remain visible in history.

## Troubleshooting

### `MetaMask does not connect`

Check:

- MetaMask is using `http://localhost:8545`.
- The network uses `Chain ID 31337`.
- At least one test account is imported.

### `Failed to parse one or more deployment addresses`

Check:

- `anvil` is running before executing `./deploy.sh`.
- `deploy.sh` is targeting `http://localhost:8545`.

### `Insufficient allowance`

This happens when:

- The token was not approved before creating or completing an operation.

In the frontend, the components already execute `approve` before the main action.

### `Operation is not active`

This happens when:

- You try to complete or cancel an already closed operation.

### `Operation expired`

This happens when:

- The order has already passed its `expiresAt`.

### `Reserved Order`

This happens when:

- The order was created for a specific fulfiller and you are trying to complete it from a different account.

### `Cannot complete your own operation`

This happens when:

- The creator tries to complete the same operation they created.

## Future Improvements

1. Add protocol fees.
2. Allow partial fills.
3. Add richer indexed history.
4. Implement automated E2E tests with Playwright.
5. Add event-based indexing.
6. Add multi-chain support.
7. Improve allowance UX and custom error mapping.

## License

MIT
