// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {console2} from "forge-std/console2.sol";
import {Escrow} from "../src/Escrow.sol";
import {MockERC20} from "../src/mocks/MockERC20.sol";

contract Deploy is Script {
    function run() external returns (Escrow escrow, MockERC20 tokenA, MockERC20 tokenB) {
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(deployerPrivateKey);

        vm.startBroadcast(deployerPrivateKey);

        escrow = new Escrow(deployer);
        tokenA = new MockERC20("Token A", "TKA");
        tokenB = new MockERC20("Token B", "TKB");

        escrow.addToken(address(tokenA));
        escrow.addToken(address(tokenB));

        vm.stopBroadcast();

        console2.log("Escrow deployed at:", address(escrow));
        console2.log("Token A deployed at:", address(tokenA));
        console2.log("Token B deployed at:", address(tokenB));
    }
}

