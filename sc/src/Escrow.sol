// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "openzeppelin-contracts/access/Ownable.sol";
import {ReentrancyGuard} from "openzeppelin-contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "openzeppelin-contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "openzeppelin-contracts/token/ERC20/utils/SafeERC20.sol";

contract Escrow is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    struct Operation {
        address creator;
        address tokenOffered;
        address tokenRequested;
        uint256 amountOffered;
        uint256 amountRequested;
        address reservedFulfiller;
        bool active;
        uint256 createdAt;
        uint256 expiresAt;
        address fulfiller;
    }

    error ZeroAddress();
    error DuplicateToken(address token);
    error TokenNotAllowed(address token);
    error InvalidAmount();
    error SameToken();
    error InvalidOperation(uint256 operationId);
    error OperationNotActive(uint256 operationId);
    error InvalidExpiration(uint256 expiresAt);
    error OperationExpired(uint256 operationId, uint256 expiresAt);
    error UnauthorizedFulfiller(address caller, address expectedFulfiller);
    error CannotCompleteOwnOperation();
    error NotOperationCreator(address caller);

    event TokenAdded(address indexed token);
    event OperationCreated(
        uint256 indexed operationId,
        address indexed creator,
        address indexed tokenOffered,
        address tokenRequested,
        uint256 amountOffered,
        uint256 amountRequested,
        address reservedFulfiller,
        uint256 expiresAt
    );
    event OperationCompleted(uint256 indexed operationId, address indexed fulfiller);
    event OperationCancelled(uint256 indexed operationId);

    mapping(address => bool) public allowedTokensMap;
    address[] private allowedTokens;
    Operation[] private operations;

    constructor(address initialOwner) Ownable(initialOwner) {}

    function addToken(address token) external onlyOwner {
        if (token == address(0)) revert ZeroAddress();
        if (allowedTokensMap[token]) revert DuplicateToken(token);

        allowedTokensMap[token] = true;
        allowedTokens.push(token);

        emit TokenAdded(token);
    }

    function createOperation(
        address tokenOffered,
        address tokenRequested,
        uint256 amountOffered,
        uint256 amountRequested,
        address reservedFulfiller,
        uint256 expiresAt
    ) external nonReentrant returns (uint256 operationId) {
        if (!allowedTokensMap[tokenOffered]) revert TokenNotAllowed(tokenOffered);
        if (!allowedTokensMap[tokenRequested]) revert TokenNotAllowed(tokenRequested);
        if (tokenOffered == tokenRequested) revert SameToken();
        if (amountOffered == 0 || amountRequested == 0) revert InvalidAmount();
        if (expiresAt <= block.timestamp) revert InvalidExpiration(expiresAt);

        IERC20(tokenOffered).safeTransferFrom(msg.sender, address(this), amountOffered);

        operationId = operations.length;
        operations.push(
            Operation({
                creator: msg.sender,
                tokenOffered: tokenOffered,
                tokenRequested: tokenRequested,
                amountOffered: amountOffered,
                amountRequested: amountRequested,
                reservedFulfiller: reservedFulfiller,
                active: true,
                createdAt: block.timestamp,
                expiresAt: expiresAt,
                fulfiller: address(0)
            })
        );

        emit OperationCreated(
            operationId,
            msg.sender,
            tokenOffered,
            tokenRequested,
            amountOffered,
            amountRequested,
            reservedFulfiller,
            expiresAt
        );
    }

    function completeOperation(uint256 operationId) external nonReentrant {
        if (operationId >= operations.length) revert InvalidOperation(operationId);

        Operation storage operation = operations[operationId];
        if (!operation.active) revert OperationNotActive(operationId);
        if (msg.sender == operation.creator) revert CannotCompleteOwnOperation();
        if (block.timestamp > operation.expiresAt) {
            revert OperationExpired(operationId, operation.expiresAt);
        }
        if (
            operation.reservedFulfiller != address(0) && msg.sender != operation.reservedFulfiller
        ) {
            revert UnauthorizedFulfiller(msg.sender, operation.reservedFulfiller);
        }

        operation.active = false;
        operation.fulfiller = msg.sender;

        IERC20(operation.tokenRequested).safeTransferFrom(
            msg.sender,
            operation.creator,
            operation.amountRequested
        );
        IERC20(operation.tokenOffered).safeTransfer(msg.sender, operation.amountOffered);

        emit OperationCompleted(operationId, msg.sender);
    }

    function cancelOperation(uint256 operationId) external nonReentrant {
        if (operationId >= operations.length) revert InvalidOperation(operationId);

        Operation storage operation = operations[operationId];
        if (!operation.active) revert OperationNotActive(operationId);
        if (msg.sender != operation.creator) revert NotOperationCreator(msg.sender);

        operation.active = false;

        IERC20(operation.tokenOffered).safeTransfer(operation.creator, operation.amountOffered);

        emit OperationCancelled(operationId);
    }

    function getAllowedTokens() external view returns (address[] memory) {
        return allowedTokens;
    }

    function getAllOperations() external view returns (Operation[] memory) {
        return operations;
    }

    function getOperation(uint256 operationId) external view returns (Operation memory) {
        if (operationId >= operations.length) revert InvalidOperation(operationId);
        return operations[operationId];
    }

    function operationsCount() external view returns (uint256) {
        return operations.length;
    }

    function isOperationExpired(uint256 operationId) external view returns (bool) {
        if (operationId >= operations.length) revert InvalidOperation(operationId);
        return block.timestamp > operations[operationId].expiresAt;
    }
}
