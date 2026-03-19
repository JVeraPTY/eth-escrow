# Proyecto Escrow DApp

## Estado actual

Este repositorio ya incluye una implementacion funcional de una DApp de escrow para intercambio OTC de tokens ERC20 sobre una red local de Anvil.

La version actual es una **v2 funcional** construida sobre una base simple:

- Solo swaps completos.
- Solo tokens ERC20 permitidos por whitelist del owner.
- Con expiracion obligatoria por operacion.
- Con fulfiller reservado opcional.
- Sin fees.
- Sin partial fills.
- Pensado para red local y demostracion educativa.

## Arquitectura real del repositorio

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

## Funcionalidades implementadas

### Smart contract

- `addToken(address)`: agrega tokens ERC20 permitidos.
- `createOperation(tokenOffered, tokenRequested, amountOffered, amountRequested, reservedFulfiller, expiresAt)`: crea una operacion y custodia `tokenOffered`.
- `completeOperation(operationId)`: transfiere `tokenRequested` al creador y libera `tokenOffered` al fulfiller.
- `cancelOperation(operationId)`: devuelve el token custodiado al creador.
- `getAllowedTokens()`, `getAllOperations()`, `getOperation()`, `operationsCount()`, `isOperationExpired()`.

### Frontend

- Conexion con MetaMask.
- Vista de tokens permitidos.
- Alta de tokens por owner.
- Creacion de operaciones con `approve + create`, expiracion y fulfiller reservado opcional.
- Listado de operaciones con auto-refresh cada 5 segundos.
- Filtros `all`, `active`, `completed`, `expired` y `mine`.
- Completar operaciones con `approve + complete`.
- Cancelar operaciones por el creador.
- Panel de balances para contrato y cuentas de Anvil.

## Stack

- Solidity `0.8.24`
- Foundry
- OpenZeppelin
- Next.js `14`
- React `18`
- TypeScript
- ethers `v6`

## Requisitos

- `anvil`
- `forge`
- `cast`
- `node`
- `npm`
- MetaMask

## Arranque rapido

### 1. Levantar Anvil

```bash
anvil
```

La red local queda disponible en:

- RPC URL: `http://localhost:8545`
- Chain ID: `31337`

### 2. Desplegar contratos y tokens mock

Desde la raiz del proyecto:

```bash
./deploy.sh
```

Este script:

- Despliega `Escrow`.
- Despliega `TokenA` y `TokenB`.
- Agrega ambos tokens al whitelist.
- Mintea `1000` tokens de cada tipo a tres cuentas de Anvil.
- Actualiza `web/lib/contracts.ts`.
- Genera `deployment-info.txt`.

### 3. Instalar dependencias del frontend

```bash
cd web
npm install
```

### 4. Levantar el frontend

```bash
npm run dev
```

En esta sesion el frontend quedo levantado correctamente en `http://localhost:3001` porque `3000` estaba ocupado.

## Configuracion de MetaMask

Agregar una red personalizada con estos datos:

- RPC URL: `http://localhost:8545`
- Chain ID: `31337`
- Currency Symbol: `ETH`

Importar estas cuentas de prueba si quieres reproducir el flujo:

- Cuenta 0
  - Address: `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`
  - Private Key: `0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80`
- Cuenta 1
  - Address: `0x70997970C51812dc3A010C7d01b50e0d17dc79C8`
  - Private Key: `0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d`
- Cuenta 2
  - Address: `0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC`
  - Private Key: `0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a`

## Direcciones locales del ultimo deployment

Si ejecutaste `./deploy.sh` sobre una instancia limpia de Anvil como la validada en esta sesion, quedaron estas direcciones:

- Escrow: `0x5FbDB2315678afecb367f032d93F642f64180aa3`
- TokenA: `0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512`
- TokenB: `0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0`

Nota: si reinicias Anvil y vuelves a desplegar desde una cadena limpia, estas direcciones normalmente se mantienen; si cambias nonce, clave o estado previo, pueden variar.

## Pruebas del contrato

Desde `sc/`:

```bash
forge build
forge test
```

Estado validado:

- `26/26` tests pasando en `sc/test/Escrow.t.sol`.

## Flujo end-to-end validado en V1

Se ejecuto una prueba real usando `cast` sobre Anvil con este escenario:

1. La cuenta `0` aprobo `100 TKA` al contrato Escrow.
2. La cuenta `0` creo la operacion `#0` pidiendo `50 TKB`.
3. Se verifico que el contrato custodiaba `100 TKA`.
4. La cuenta `1` aprobo `50 TKB`.
5. La cuenta `1` completo la operacion `#0`.
6. Se verifico que la operacion quedo cerrada y que los balances cambiaron correctamente.

### Resultado final de la prueba E2E

- `operationId = 0`
- `active = false`
- `fulfiller = 0x70997970C51812dc3A010C7d01b50e0d17dc79C8`

Balances finales:

- Cuenta `0`
  - `TKA = 900`
  - `TKB = 1050`
- Cuenta `1`
  - `TKA = 1100`
  - `TKB = 950`
- Contrato Escrow
  - `TKA = 0`

Eso confirma que el swap atomico base funciona correctamente.

## Novedades de la V2

- Cada orden debe incluir expiracion.
- Una orden puede ser publica o reservada para una address concreta.
- El frontend ya usa `operationsCount() + getOperation()` para leer operaciones.
- La UI muestra expiracion, orden reservada y filtros por estado.

## Direcciones locales del ultimo deployment V2

Si ejecutaste `./deploy.sh` en la cadena local actual, quedaron estas direcciones:

- Escrow: `0x0B306BF915C4d645ff596e518fAf3F9669b97016`
- TokenA: `0x959922bE3CAee4b8Cd9a407cc3ac1C251C2007B1`
- TokenB: `0x9A9f2CCfdE556A7E9Ff0848998Aa4a0CFD8863AE`

## Alcance y limitaciones de la v2

- No soporta tokens fee-on-transfer.
- No soporta partial fills.
- No soporta fees.
- `getAllOperations()` sigue existiendo por compatibilidad, pero el frontend ya no depende de el para operar.
- La allowlist esta centralizada en el owner.
- Las operaciones vencidas no se completan, pero siguen visibles en historial.

## Troubleshooting

### `MetaMask no se conecta`

Verifica:

- Que MetaMask este en `http://localhost:8545`.
- Que la red use `Chain ID 31337`.
- Que tengas importada alguna de las cuentas de prueba.

### `Failed to parse one or more deployment addresses`

Verifica:

- Que `anvil` este corriendo antes de ejecutar `./deploy.sh`.
- Que `deploy.sh` se este ejecutando contra `http://localhost:8545`.

### `Insufficient allowance`

Pasa cuando:

- No aprobaste el token antes de crear o completar.

En el frontend, los componentes ya ejecutan `approve` antes de la accion principal.

### `Operation is not active`

Pasa cuando:

- Intentas completar o cancelar una operacion ya cerrada.

### `Operation expired`

Pasa cuando:

- La orden ya supero su `expiresAt`.

### `Reserved Order`

Pasa cuando:

- La orden fue creada para un fulfiller concreto y estas intentando completarla desde otra cuenta.

### `Cannot complete your own operation`

Pasa cuando:

- El creador intenta completar la operacion que el mismo abrio.

## Mejoras futuras

1. Agregar fees.
2. Permitir partial fills.
3. Agregar historial indexado mas rico.
4. Implementar pruebas E2E automatizadas con Playwright.
5. Agregar indexacion por eventos.
6. Soporte multi-chain.
7. Mejorar UX de allowances y mapping de custom errors.

## Licencia

MIT
