#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SC_DIR="$ROOT_DIR/sc"
OUTPUT_FILE="$ROOT_DIR/deployment-info.txt"
WEB_CONTRACTS_FILE="$ROOT_DIR/web/lib/contracts.ts"

RPC_URL="${RPC_URL:-http://localhost:8545}"
PRIVATE_KEY="${PRIVATE_KEY:-ac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80}"

ACCOUNT_0="0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"
ACCOUNT_1="0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
ACCOUNT_2="0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC"
MINT_AMOUNT_WEI="1000000000000000000000"

run_create() {
  local contract_path="$1"
  shift

  forge create \
    --root "$SC_DIR" \
    --broadcast \
    --rpc-url "$RPC_URL" \
    --private-key "$PRIVATE_KEY" \
    "$contract_path" \
    "$@" 2>&1
}

extract_address() {
  sed -n 's/^Deployed to: //p' | tail -n 1
}

send_tx() {
  cast send "$1" "$2" "${@:3}" --rpc-url "$RPC_URL" --private-key "$PRIVATE_KEY" >/dev/null
}

echo "Deploying Escrow v2 to $RPC_URL"

escrow_output="$(run_create src/Escrow.sol:Escrow --constructor-args "$ACCOUNT_0")"
echo "$escrow_output"
ESCROW_ADDRESS="$(printf '%s\n' "$escrow_output" | extract_address)"

token_a_output="$(run_create src/mocks/MockERC20.sol:MockERC20 --constructor-args "Token A" "TKA")"
echo "$token_a_output"
TOKEN_A_ADDRESS="$(printf '%s\n' "$token_a_output" | extract_address)"

token_b_output="$(run_create src/mocks/MockERC20.sol:MockERC20 --constructor-args "Token B" "TKB")"
echo "$token_b_output"
TOKEN_B_ADDRESS="$(printf '%s\n' "$token_b_output" | extract_address)"

if [[ -z "$ESCROW_ADDRESS" || -z "$TOKEN_A_ADDRESS" || -z "$TOKEN_B_ADDRESS" ]]; then
  echo "Failed to parse one or more deployment addresses."
  exit 1
fi

echo "Allowlisting test tokens in Escrow"
send_tx "$ESCROW_ADDRESS" "addToken(address)" "$TOKEN_A_ADDRESS"
send_tx "$ESCROW_ADDRESS" "addToken(address)" "$TOKEN_B_ADDRESS"

echo "Minting 1000 tokens of each test token to default Anvil accounts"
for account in "$ACCOUNT_0" "$ACCOUNT_1" "$ACCOUNT_2"; do
  send_tx "$TOKEN_A_ADDRESS" "mint(address,uint256)" "$account" "$MINT_AMOUNT_WEI"
  send_tx "$TOKEN_B_ADDRESS" "mint(address,uint256)" "$account" "$MINT_AMOUNT_WEI"
done

cat >"$OUTPUT_FILE" <<EOF
Escrow: $ESCROW_ADDRESS
TokenA: $TOKEN_A_ADDRESS
TokenB: $TOKEN_B_ADDRESS
RPC_URL: $RPC_URL
Chain ID: 31337
Minted accounts:
- $ACCOUNT_0
- $ACCOUNT_1
- $ACCOUNT_2
EOF

if [[ -f "$WEB_CONTRACTS_FILE" ]]; then
  perl -0pi -e "s/(export const ESCROW_ADDRESS = \")[^\"]*(\";)/\${1}$ESCROW_ADDRESS\${2}/" "$WEB_CONTRACTS_FILE"
  perl -0pi -e "s/(export const TOKEN_A_ADDRESS = \")[^\"]*(\";)/\${1}$TOKEN_A_ADDRESS\${2}/" "$WEB_CONTRACTS_FILE"
  perl -0pi -e "s/(export const TOKEN_B_ADDRESS = \")[^\"]*(\";)/\${1}$TOKEN_B_ADDRESS\${2}/" "$WEB_CONTRACTS_FILE"
  echo "Updated $WEB_CONTRACTS_FILE"
else
  echo "Skipped web/lib/contracts.ts update because the frontend file does not exist yet."
fi

echo "Deployment complete."
echo "Escrow:  $ESCROW_ADDRESS"
echo "Token A: $TOKEN_A_ADDRESS"
echo "Token B: $TOKEN_B_ADDRESS"
echo "Details written to $OUTPUT_FILE"
