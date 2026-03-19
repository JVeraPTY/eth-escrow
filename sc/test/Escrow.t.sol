// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Escrow} from "../src/Escrow.sol";
import {MockERC20} from "../src/mocks/MockERC20.sol";

contract EscrowTest is Test {
    Escrow internal escrow;
    MockERC20 internal tokenA;
    MockERC20 internal tokenB;
    MockERC20 internal tokenC;

    address internal owner = makeAddr("owner");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");

    uint256 internal constant INITIAL_BALANCE = 1_000 ether;
    uint256 internal constant DEFAULT_EXPIRATION_OFFSET = 1 days;

    function setUp() public {
        escrow = new Escrow(owner);
        tokenA = new MockERC20("Token A", "TKA");
        tokenB = new MockERC20("Token B", "TKB");
        tokenC = new MockERC20("Token C", "TKC");

        vm.startPrank(owner);
        escrow.addToken(address(tokenA));
        escrow.addToken(address(tokenB));
        vm.stopPrank();

        tokenA.mint(alice, INITIAL_BALANCE);
        tokenB.mint(bob, INITIAL_BALANCE);
        tokenB.mint(carol, INITIAL_BALANCE);
        tokenC.mint(alice, INITIAL_BALANCE);
    }

    function testOwnerCanAddAllowedToken() public {
        vm.prank(owner);
        escrow.addToken(address(tokenC));

        assertTrue(escrow.allowedTokensMap(address(tokenC)));

        address[] memory allowedTokens = escrow.getAllowedTokens();
        assertEq(allowedTokens.length, 3);
        assertEq(allowedTokens[2], address(tokenC));
    }

    function testNonOwnerCannotAddAllowedToken() public {
        vm.prank(alice);
        vm.expectRevert();
        escrow.addToken(address(tokenC));
    }

    function testAddTokenRevertsForZeroAddress() public {
        vm.prank(owner);
        vm.expectRevert(Escrow.ZeroAddress.selector);
        escrow.addToken(address(0));
    }

    function testAddTokenRevertsForDuplicate() public {
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(Escrow.DuplicateToken.selector, address(tokenA)));
        escrow.addToken(address(tokenA));
    }

    function testCreateOperationTransfersFundsAndStoresOperation() public {
        uint256 amountOffered = 100 ether;
        uint256 amountRequested = 50 ether;
        uint256 expiresAt = block.timestamp + DEFAULT_EXPIRATION_OFFSET;

        vm.prank(alice);
        tokenA.approve(address(escrow), amountOffered);

        vm.prank(alice);
        uint256 operationId = escrow.createOperation(
            address(tokenA), address(tokenB), amountOffered, amountRequested, address(0), expiresAt
        );

        Escrow.Operation memory operation = escrow.getOperation(operationId);

        assertEq(operation.creator, alice);
        assertEq(operation.tokenOffered, address(tokenA));
        assertEq(operation.tokenRequested, address(tokenB));
        assertEq(operation.amountOffered, amountOffered);
        assertEq(operation.amountRequested, amountRequested);
        assertEq(operation.reservedFulfiller, address(0));
        assertTrue(operation.active);
        assertEq(operation.expiresAt, expiresAt);
        assertEq(operation.fulfiller, address(0));
        assertEq(tokenA.balanceOf(alice), INITIAL_BALANCE - amountOffered);
        assertEq(tokenA.balanceOf(address(escrow)), amountOffered);
    }

    function testCreateOperationSupportsReservedFulfiller() public {
        uint256 operationId = _createDefaultOperation(100 ether, 50 ether, bob);
        Escrow.Operation memory operation = escrow.getOperation(operationId);

        assertEq(operation.reservedFulfiller, bob);
    }

    function testCreateOperationRevertsWhenOfferedTokenIsNotAllowed() public {
        vm.prank(alice);
        tokenC.approve(address(escrow), 1 ether);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Escrow.TokenNotAllowed.selector, address(tokenC)));
        escrow.createOperation(
            address(tokenC),
            address(tokenB),
            1 ether,
            1 ether,
            address(0),
            block.timestamp + DEFAULT_EXPIRATION_OFFSET
        );
    }

    function testCreateOperationRevertsWhenRequestedTokenIsNotAllowed() public {
        vm.prank(alice);
        tokenA.approve(address(escrow), 1 ether);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Escrow.TokenNotAllowed.selector, address(tokenC)));
        escrow.createOperation(
            address(tokenA),
            address(tokenC),
            1 ether,
            1 ether,
            address(0),
            block.timestamp + DEFAULT_EXPIRATION_OFFSET
        );
    }

    function testCreateOperationRevertsForZeroAmounts() public {
        vm.prank(alice);
        tokenA.approve(address(escrow), 1 ether);

        vm.startPrank(alice);
        vm.expectRevert(Escrow.InvalidAmount.selector);
        escrow.createOperation(
            address(tokenA),
            address(tokenB),
            0,
            1 ether,
            address(0),
            block.timestamp + DEFAULT_EXPIRATION_OFFSET
        );

        vm.expectRevert(Escrow.InvalidAmount.selector);
        escrow.createOperation(
            address(tokenA),
            address(tokenB),
            1 ether,
            0,
            address(0),
            block.timestamp + DEFAULT_EXPIRATION_OFFSET
        );
        vm.stopPrank();
    }

    function testCreateOperationRevertsForSameToken() public {
        vm.prank(alice);
        tokenA.approve(address(escrow), 1 ether);

        vm.prank(alice);
        vm.expectRevert(Escrow.SameToken.selector);
        escrow.createOperation(
            address(tokenA),
            address(tokenA),
            1 ether,
            1 ether,
            address(0),
            block.timestamp + DEFAULT_EXPIRATION_OFFSET
        );
    }

    function testCreateOperationRevertsWithoutAllowance() public {
        vm.prank(alice);
        vm.expectRevert();
        escrow.createOperation(
            address(tokenA),
            address(tokenB),
            1 ether,
            1 ether,
            address(0),
            block.timestamp + DEFAULT_EXPIRATION_OFFSET
        );
    }

    function testCreateOperationRevertsForPastExpiration() public {
        vm.prank(alice);
        tokenA.approve(address(escrow), 1 ether);

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(Escrow.InvalidExpiration.selector, block.timestamp)
        );
        escrow.createOperation(address(tokenA), address(tokenB), 1 ether, 1 ether, address(0), block.timestamp);
    }

    function testCompleteOperationSwapsAssetsAtomically() public {
        uint256 amountOffered = 100 ether;
        uint256 amountRequested = 50 ether;
        uint256 operationId = _createDefaultOperation(amountOffered, amountRequested, address(0));

        vm.prank(bob);
        tokenB.approve(address(escrow), amountRequested);

        vm.prank(bob);
        escrow.completeOperation(operationId);

        Escrow.Operation memory operation = escrow.getOperation(operationId);

        assertFalse(operation.active);
        assertEq(operation.fulfiller, bob);
        assertEq(tokenA.balanceOf(address(escrow)), 0);
        assertEq(tokenA.balanceOf(bob), amountOffered);
        assertEq(tokenB.balanceOf(alice), amountRequested);
        assertEq(tokenB.balanceOf(bob), INITIAL_BALANCE - amountRequested);
    }

    function testCompleteOperationRevertsForCreator() public {
        uint256 operationId = _createDefaultOperation(10 ether, 5 ether, address(0));

        vm.prank(alice);
        vm.expectRevert(Escrow.CannotCompleteOwnOperation.selector);
        escrow.completeOperation(operationId);
    }

    function testCompleteOperationRevertsForInvalidOperation() public {
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Escrow.InvalidOperation.selector, 99));
        escrow.completeOperation(99);
    }

    function testCompleteOperationRevertsWhenAlreadyClosed() public {
        uint256 operationId = _createDefaultOperation(10 ether, 5 ether, address(0));

        vm.prank(alice);
        escrow.cancelOperation(operationId);

        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Escrow.OperationNotActive.selector, operationId));
        escrow.completeOperation(operationId);
    }

    function testCompleteOperationRevertsWithoutBuyerApproval() public {
        uint256 operationId = _createDefaultOperation(10 ether, 5 ether, address(0));

        vm.prank(bob);
        vm.expectRevert();
        escrow.completeOperation(operationId);
    }

    function testCompleteOperationRevertsForUnauthorizedReservedFulfiller() public {
        uint256 operationId = _createDefaultOperation(10 ether, 5 ether, bob);

        vm.prank(carol);
        tokenB.approve(address(escrow), 5 ether);

        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(Escrow.UnauthorizedFulfiller.selector, carol, bob));
        escrow.completeOperation(operationId);
    }

    function testReservedFulfillerCanCompleteOperation() public {
        uint256 operationId = _createDefaultOperation(10 ether, 5 ether, bob);

        vm.prank(bob);
        tokenB.approve(address(escrow), 5 ether);

        vm.prank(bob);
        escrow.completeOperation(operationId);

        Escrow.Operation memory operation = escrow.getOperation(operationId);
        assertEq(operation.fulfiller, bob);
        assertFalse(operation.active);
    }

    function testCompleteOperationRevertsWhenExpired() public {
        uint256 expiresAt = block.timestamp + 1 hours;
        uint256 operationId = _createOperation(10 ether, 5 ether, address(0), expiresAt);

        vm.warp(expiresAt + 1);

        vm.prank(bob);
        tokenB.approve(address(escrow), 5 ether);

        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Escrow.OperationExpired.selector, operationId, expiresAt));
        escrow.completeOperation(operationId);
    }

    function testIsOperationExpiredReportsState() public {
        uint256 expiresAt = block.timestamp + 1 hours;
        uint256 operationId = _createOperation(10 ether, 5 ether, address(0), expiresAt);

        assertFalse(escrow.isOperationExpired(operationId));
        vm.warp(expiresAt + 1);
        assertTrue(escrow.isOperationExpired(operationId));
    }

    function testCancelOperationReturnsFundsToCreator() public {
        uint256 amountOffered = 75 ether;
        uint256 operationId = _createDefaultOperation(amountOffered, 25 ether, address(0));

        vm.prank(alice);
        escrow.cancelOperation(operationId);

        Escrow.Operation memory operation = escrow.getOperation(operationId);

        assertFalse(operation.active);
        assertEq(operation.fulfiller, address(0));
        assertEq(tokenA.balanceOf(address(escrow)), 0);
        assertEq(tokenA.balanceOf(alice), INITIAL_BALANCE);
    }

    function testCancelOperationRevertsForNonCreator() public {
        uint256 operationId = _createDefaultOperation(10 ether, 5 ether, address(0));

        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Escrow.NotOperationCreator.selector, bob));
        escrow.cancelOperation(operationId);
    }

    function testCancelOperationRevertsForInvalidOperation() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Escrow.InvalidOperation.selector, 77));
        escrow.cancelOperation(77);
    }

    function testCancelOperationRevertsWhenAlreadyCompleted() public {
        uint256 operationId = _createDefaultOperation(10 ether, 5 ether, address(0));

        vm.prank(bob);
        tokenB.approve(address(escrow), 5 ether);

        vm.prank(bob);
        escrow.completeOperation(operationId);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Escrow.OperationNotActive.selector, operationId));
        escrow.cancelOperation(operationId);
    }

    function testGetAllOperationsReturnsCreatedEntries() public {
        _createDefaultOperation(10 ether, 5 ether, address(0));
        _createDefaultOperation(20 ether, 8 ether, bob);

        Escrow.Operation[] memory operations = escrow.getAllOperations();

        assertEq(operations.length, 2);
        assertEq(operations[0].amountOffered, 10 ether);
        assertEq(operations[1].amountRequested, 8 ether);
        assertEq(operations[1].reservedFulfiller, bob);
    }

    function _createDefaultOperation(
        uint256 amountOffered,
        uint256 amountRequested,
        address reservedFulfiller
    ) internal returns (uint256 operationId) {
        return _createOperation(
            amountOffered,
            amountRequested,
            reservedFulfiller,
            block.timestamp + DEFAULT_EXPIRATION_OFFSET
        );
    }

    function _createOperation(
        uint256 amountOffered,
        uint256 amountRequested,
        address reservedFulfiller,
        uint256 expiresAt
    ) internal returns (uint256 operationId) {
        vm.prank(alice);
        tokenA.approve(address(escrow), amountOffered);

        vm.prank(alice);
        operationId = escrow.createOperation(
            address(tokenA),
            address(tokenB),
            amountOffered,
            amountRequested,
            reservedFulfiller,
            expiresAt
        );
    }
}
