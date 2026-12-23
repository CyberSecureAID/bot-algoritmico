// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

// ===== @openzeppelin/contracts/proxy/utils/Initializable.sol =====
// OpenZeppelin Contracts (last updated v5.3.0) (proxy/utils/Initializable.sol)



/**
 * @dev This is a base contract to aid in writing upgradeable contracts, or any kind of contract that will be deployed
 * behind a proxy. Since proxied contracts do not make use of a constructor, it's common to move constructor logic to an
 * external initializer function, usually called `initialize`. It then becomes necessary to protect this initializer
 * function so it can only be called once. The {initializer} modifier provided by this contract will have this effect.
 *
 * The initialization functions use a version number. Once a version number is used, it is consumed and cannot be
 * reused. This mechanism prevents re-execution of each "step" but allows the creation of new initialization steps in
 * case an upgrade adds a module that needs to be initialized.
 *
 * For example:
 *
 * [.hljs-theme-light.nopadding]
 * ```solidity
 * contract MyToken is ERC20Upgradeable {
 *     function initialize() initializer public {
 *         __ERC20_init("MyToken", "MTK");
 *     }
 * }
 *
 * contract MyTokenV2 is MyToken, ERC20PermitUpgradeable {
 *     function initializeV2() reinitializer(2) public {
 *         __ERC20Permit_init("MyToken");
 *     }
 * }
 * ```
 *
 * TIP: To avoid leaving the proxy in an uninitialized state, the initializer function should be called as early as
 * possible by providing the encoded function call as the `_data` argument to {ERC1967Proxy-constructor}.
 *
 * CAUTION: When used with inheritance, manual care must be taken to not invoke a parent initializer twice, or to ensure
 * that all initializers are idempotent. This is not verified automatically as constructors are by Solidity.
 *
 * [CAUTION]
 * ====
 * Avoid leaving a contract uninitialized.
 *
 * An uninitialized contract can be taken over by an attacker. This applies to both a proxy and its implementation
 * contract, which may impact the proxy. To prevent the implementation contract from being used, you should invoke
 * the {_disableInitializers} function in the constructor to automatically lock it when it is deployed:
 *
 * [.hljs-theme-light.nopadding]
 * ```
 * /// @custom:oz-upgrades-unsafe-allow constructor
 * constructor() {
 *     _disableInitializers();
 * }
 * ```
 * ====
 */
abstract contract Initializable {
    /**
     * @dev Storage of the initializable contract.
     *
     * It's implemented on a custom ERC-7201 namespace to reduce the risk of storage collisions
     * when using with upgradeable contracts.
     *
     * @custom:storage-location erc7201:openzeppelin.storage.Initializable
     */
    struct InitializableStorage {
        /**
         * @dev Indicates that the contract has been initialized.
         */
        uint64 _initialized;
        /**
         * @dev Indicates that the contract is in the process of being initialized.
         */
        bool _initializing;
    }

    // keccak256(abi.encode(uint256(keccak256("openzeppelin.storage.Initializable")) - 1)) & ~bytes32(uint256(0xff))
    bytes32 private constant INITIALIZABLE_STORAGE = 0xf0c57e16840df040f15088dc2f81fe391c3923bec73e23a9662efc9c229c6a00;

    /**
     * @dev The contract is already initialized.
     */
    error InvalidInitialization();

    /**
     * @dev The contract is not initializing.
     */
    error NotInitializing();

    /**
     * @dev Triggered when the contract has been initialized or reinitialized.
     */
    event Initialized(uint64 version);

    /**
     * @dev A modifier that defines a protected initializer function that can be invoked at most once. In its scope,
     * `onlyInitializing` functions can be used to initialize parent contracts.
     *
     * Similar to `reinitializer(1)`, except that in the context of a constructor an `initializer` may be invoked any
     * number of times. This behavior in the constructor can be useful during testing and is not expected to be used in
     * production.
     *
     * Emits an {Initialized} event.
     */
    modifier initializer() {
        // solhint-disable-next-line var-name-mixedcase
        InitializableStorage storage $ = _getInitializableStorage();

        // Cache values to avoid duplicated sloads
        bool isTopLevelCall = !$._initializing;
        uint64 initialized = $._initialized;

        // Allowed calls:
        // - initialSetup: the contract is not in the initializing state and no previous version was
        //                 initialized
        // - construction: the contract is initialized at version 1 (no reinitialization) and the
        //                 current contract is just being deployed
        bool initialSetup = initialized == 0 && isTopLevelCall;
        bool construction = initialized == 1 && address(this).code.length == 0;

        if (!initialSetup && !construction) {
            revert InvalidInitialization();
        }
        $._initialized = 1;
        if (isTopLevelCall) {
            $._initializing = true;
        }
        _;
        if (isTopLevelCall) {
            $._initializing = false;
            emit Initialized(1);
        }
    }

    /**
     * @dev A modifier that defines a protected reinitializer function that can be invoked at most once, and only if the
     * contract hasn't been initialized to a greater version before. In its scope, `onlyInitializing` functions can be
     * used to initialize parent contracts.
     *
     * A reinitializer may be used after the original initialization step. This is essential to configure modules that
     * are added through upgrades and that require initialization.
     *
     * When `version` is 1, this modifier is similar to `initializer`, except that functions marked with `reinitializer`
     * cannot be nested. If one is invoked in the context of another, execution will revert.
     *
     * Note that versions can jump in increments greater than 1; this implies that if multiple reinitializers coexist in
     * a contract, executing them in the right order is up to the developer or operator.
     *
     * WARNING: Setting the version to 2**64 - 1 will prevent any future reinitialization.
     *
     * Emits an {Initialized} event.
     */
    modifier reinitializer(uint64 version) {
        // solhint-disable-next-line var-name-mixedcase
        InitializableStorage storage $ = _getInitializableStorage();

        if ($._initializing || $._initialized >= version) {
            revert InvalidInitialization();
        }
        $._initialized = version;
        $._initializing = true;
        _;
        $._initializing = false;
        emit Initialized(version);
    }

    /**
     * @dev Modifier to protect an initialization function so that it can only be invoked by functions with the
     * {initializer} and {reinitializer} modifiers, directly or indirectly.
     */
    modifier onlyInitializing() {
        _checkInitializing();
        _;
    }

    /**
     * @dev Reverts if the contract is not in an initializing state. See {onlyInitializing}.
     */
    function _checkInitializing() internal view virtual {
        if (!_isInitializing()) {
            revert NotInitializing();
        }
    }

    /**
     * @dev Locks the contract, preventing any future reinitialization. This cannot be part of an initializer call.
     * Calling this in the constructor of a contract will prevent that contract from being initialized or reinitialized
     * to any version. It is recommended to use this to lock implementation contracts that are designed to be called
     * through proxies.
     *
     * Emits an {Initialized} event the first time it is successfully executed.
     */
    function _disableInitializers() internal virtual {
        // solhint-disable-next-line var-name-mixedcase
        InitializableStorage storage $ = _getInitializableStorage();

        if ($._initializing) {
            revert InvalidInitialization();
        }
        if ($._initialized != type(uint64).max) {
            $._initialized = type(uint64).max;
            emit Initialized(type(uint64).max);
        }
    }

    /**
     * @dev Returns the highest version that has been initialized. See {reinitializer}.
     */
    function _getInitializedVersion() internal view returns (uint64) {
        return _getInitializableStorage()._initialized;
    }

    /**
     * @dev Returns `true` if the contract is currently initializing. See {onlyInitializing}.
     */
    function _isInitializing() internal view returns (bool) {
        return _getInitializableStorage()._initializing;
    }

    /**
     * @dev Pointer to storage slot. Allows integrators to override it with a custom storage location.
     *
     * NOTE: Consider following the ERC-7201 formula to derive storage locations.
     */
    function _initializableStorageSlot() internal pure virtual returns (bytes32) {
        return INITIALIZABLE_STORAGE;
    }

    /**
     * @dev Returns a pointer to the storage namespace.
     */
    // solhint-disable-next-line var-name-mixedcase
    function _getInitializableStorage() private pure returns (InitializableStorage storage $) {
        bytes32 slot = _initializableStorageSlot();
        assembly {
            $.slot := slot
        }
    }
}


// ===== @openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol =====



// ===== ../../interfaces/draft-IERC1822.sol =====
// OpenZeppelin Contracts (last updated v5.4.0) (interfaces/draft-IERC1822.sol)



/**
 * @dev ERC-1822: Universal Upgradeable Proxy Standard (UUPS) documents a method for upgradeability through a simplified
 * proxy whose upgrades are fully controlled by the current implementation.
 */
interface IERC1822Proxiable {
    /**
     * @dev Returns the storage slot that the proxiable contract assumes is being used to store the implementation
     * address.
     *
     * IMPORTANT: A proxy pointing at a proxiable contract should not be considered proxiable itself, because this risks
     * bricking a proxy that upgrades to it, by delegating to itself until out of gas. Thus it is critical that this
     * function revert if invoked through a proxy.
     */
    function proxiableUUID() external view returns (bytes32);
}


// ===== ../beacon/IBeacon.sol =====
// OpenZeppelin Contracts (last updated v5.4.0) (proxy/beacon/IBeacon.sol)



/**
 * @dev This is the interface that {BeaconProxy} expects of its beacon.
 */
interface IBeacon {
    /**
     * @dev Must return an address that can be used as a delegate call target.
     *
     * {UpgradeableBeacon} will check that this address is a contract.
     */
    function implementation() external view returns (address);
}


// ===== ../../interfaces/IERC1967.sol =====
// OpenZeppelin Contracts (last updated v5.4.0) (interfaces/IERC1967.sol)



/**
 * @dev ERC-1967: Proxy Storage Slots. This interface contains the events defined in the ERC.
 */
interface IERC1967 {
    /**
     * @dev Emitted when the implementation is upgraded.
     */
    event Upgraded(address indexed implementation);

    /**
     * @dev Emitted when the admin account has changed.
     */
    event AdminChanged(address previousAdmin, address newAdmin);

    /**
     * @dev Emitted when the beacon is changed.
     */
    event BeaconUpgraded(address indexed beacon);
}


// ===== ./Errors.sol =====
// OpenZeppelin Contracts (last updated v5.1.0) (utils/Errors.sol)



/**
 * @dev Collection of common custom errors used in multiple contracts
 *
 * IMPORTANT: Backwards compatibility is not guaranteed in future versions of the library.
 * It is recommended to avoid relying on the error API for critical functionality.
 *
 * _Available since v5.1._
 */
library Errors {
    /**
     * @dev The ETH balance of the account is not enough to perform the operation.
     */
    error InsufficientBalance(uint256 balance, uint256 needed);

    /**
     * @dev A call to an address target failed. The target may have reverted.
     */
    error FailedCall();

    /**
     * @dev The deployment failed.
     */
    error FailedDeployment();

    /**
     * @dev A necessary precompile is missing.
     */
    error MissingPrecompile(address);
}


// ===== ./LowLevelCall.sol =====
// OpenZeppelin Contracts (last updated v5.6.0) (utils/LowLevelCall.sol)



/**
 * @dev Library of low level call functions that implement different calling strategies to deal with the return data.
 *
 * WARNING: Using this library requires an advanced understanding of Solidity and how the EVM works. It is recommended
 * to use the {Address} library instead.
 */
library LowLevelCall {
    /// @dev Performs a Solidity function call using a low level `call` and ignoring the return data.
    function callNoReturn(address target, bytes memory data) internal returns (bool success) {
        return callNoReturn(target, 0, data);
    }

    /// @dev Same as {callNoReturn-address-bytes}, but allows specifying the value to be sent in the call.
    function callNoReturn(address target, uint256 value, bytes memory data) internal returns (bool success) {
        assembly ("memory-safe") {
            success := call(gas(), target, value, add(data, 0x20), mload(data), 0x00, 0x00)
        }
    }

    /// @dev Performs a Solidity function call using a low level `call` and returns the first 64 bytes of the result
    /// in the scratch space of memory. Useful for functions that return a tuple with two single-word values.
    ///
    /// WARNING: Do not assume that the results are zero if `success` is false. Memory can be already allocated
    /// and this function doesn't zero it out.
    function callReturn64Bytes(
        address target,
        bytes memory data
    ) internal returns (bool success, bytes32 result1, bytes32 result2) {
        return callReturn64Bytes(target, 0, data);
    }

    /// @dev Same as {callReturn64Bytes-address-bytes}, but allows specifying the value to be sent in the call.
    function callReturn64Bytes(
        address target,
        uint256 value,
        bytes memory data
    ) internal returns (bool success, bytes32 result1, bytes32 result2) {
        assembly ("memory-safe") {
            success := call(gas(), target, value, add(data, 0x20), mload(data), 0x00, 0x40)
            result1 := mload(0x00)
            result2 := mload(0x20)
        }
    }

    /// @dev Performs a Solidity function call using a low level `staticcall` and ignoring the return data.
    function staticcallNoReturn(address target, bytes memory data) internal view returns (bool success) {
        assembly ("memory-safe") {
            success := staticcall(gas(), target, add(data, 0x20), mload(data), 0x00, 0x00)
        }
    }

    /// @dev Performs a Solidity function call using a low level `staticcall` and returns the first 64 bytes of the result
    /// in the scratch space of memory. Useful for functions that return a tuple with two single-word values.
    ///
    /// WARNING: Do not assume that the results are zero if `success` is false. Memory can be already allocated
    /// and this function doesn't zero it out.
    function staticcallReturn64Bytes(
        address target,
        bytes memory data
    ) internal view returns (bool success, bytes32 result1, bytes32 result2) {
        assembly ("memory-safe") {
            success := staticcall(gas(), target, add(data, 0x20), mload(data), 0x00, 0x40)
            result1 := mload(0x00)
            result2 := mload(0x20)
        }
    }

    /// @dev Performs a Solidity function call using a low level `delegatecall` and ignoring the return data.
    function delegatecallNoReturn(address target, bytes memory data) internal returns (bool success) {
        assembly ("memory-safe") {
            success := delegatecall(gas(), target, add(data, 0x20), mload(data), 0x00, 0x00)
        }
    }

    /// @dev Performs a Solidity function call using a low level `delegatecall` and returns the first 64 bytes of the result
    /// in the scratch space of memory. Useful for functions that return a tuple with two single-word values.
    ///
    /// WARNING: Do not assume that the results are zero if `success` is false. Memory can be already allocated
    /// and this function doesn't zero it out.
    function delegatecallReturn64Bytes(
        address target,
        bytes memory data
    ) internal returns (bool success, bytes32 result1, bytes32 result2) {
        assembly ("memory-safe") {
            success := delegatecall(gas(), target, add(data, 0x20), mload(data), 0x00, 0x40)
            result1 := mload(0x00)
            result2 := mload(0x20)
        }
    }

    /// @dev Returns the size of the return data buffer.
    function returnDataSize() internal pure returns (uint256 size) {
        assembly ("memory-safe") {
            size := returndatasize()
        }
    }

    /// @dev Returns a buffer containing the return data from the last call.
    function returnData() internal pure returns (bytes memory result) {
        assembly ("memory-safe") {
            result := mload(0x40)
            mstore(result, returndatasize())
            returndatacopy(add(result, 0x20), 0x00, returndatasize())
            mstore(0x40, add(result, add(0x20, returndatasize())))
        }
    }

    /// @dev Revert with the return data from the last call.
    function bubbleRevert() internal pure {
        assembly ("memory-safe") {
            let fmp := mload(0x40)
            returndatacopy(fmp, 0x00, returndatasize())
            revert(fmp, returndatasize())
        }
    }

    function bubbleRevert(bytes memory returndata) internal pure {
        assembly ("memory-safe") {
            revert(add(returndata, 0x20), mload(returndata))
        }
    }
}


// ===== ../../utils/Address.sol =====
// OpenZeppelin Contracts (last updated v5.5.0) (utils/Address.sol)





/**
 * @dev Collection of functions related to the address type
 */
library Address {
    /**
     * @dev There's no code at `target` (it is not a contract).
     */
    error AddressEmptyCode(address target);

    /**
     * @dev Replacement for Solidity's `transfer`: sends `amount` wei to
     * `recipient`, forwarding all available gas and reverting on errors.
     *
     * https://eips.ethereum.org/EIPS/eip-1884[EIP1884] increases the gas cost
     * of certain opcodes, possibly making contracts go over the 2300 gas limit
     * imposed by `transfer`, making them unable to receive funds via
     * `transfer`. {sendValue} removes this limitation.
     *
     * https://consensys.net/diligence/blog/2019/09/stop-using-soliditys-transfer-now/[Learn more].
     *
     * IMPORTANT: because control is transferred to `recipient`, care must be
     * taken to not create reentrancy vulnerabilities. Consider using
     * {ReentrancyGuard} or the
     * https://solidity.readthedocs.io/en/v0.8.20/security-considerations.html#use-the-checks-effects-interactions-pattern[checks-effects-interactions pattern].
     */
    function sendValue(address payable recipient, uint256 amount) internal {
        if (address(this).balance < amount) {
            revert Errors.InsufficientBalance(address(this).balance, amount);
        }
        if (LowLevelCall.callNoReturn(recipient, amount, "")) {
            // call successful, nothing to do
            return;
        } else if (LowLevelCall.returnDataSize() > 0) {
            LowLevelCall.bubbleRevert();
        } else {
            revert Errors.FailedCall();
        }
    }

    /**
     * @dev Performs a Solidity function call using a low level `call`. A
     * plain `call` is an unsafe replacement for a function call: use this
     * function instead.
     *
     * If `target` reverts with a revert reason or custom error, it is bubbled
     * up by this function (like regular Solidity function calls). However, if
     * the call reverted with no returned reason, this function reverts with a
     * {Errors.FailedCall} error.
     *
     * Returns the raw returned data. To convert to the expected return value,
     * use https://solidity.readthedocs.io/en/latest/units-and-global-variables.html?highlight=abi.decode#abi-encoding-and-decoding-functions[`abi.decode`].
     *
     * Requirements:
     *
     * - `target` must be a contract.
     * - calling `target` with `data` must not revert.
     */
    function functionCall(address target, bytes memory data) internal returns (bytes memory) {
        return functionCallWithValue(target, data, 0);
    }

    /**
     * @dev Same as {xref-Address-functionCall-address-bytes-}[`functionCall`],
     * but also transferring `value` wei to `target`.
     *
     * Requirements:
     *
     * - the calling contract must have an ETH balance of at least `value`.
     * - the called Solidity function must be `payable`.
     */
    function functionCallWithValue(address target, bytes memory data, uint256 value) internal returns (bytes memory) {
        if (address(this).balance < value) {
            revert Errors.InsufficientBalance(address(this).balance, value);
        }
        bool success = LowLevelCall.callNoReturn(target, value, data);
        if (success && (LowLevelCall.returnDataSize() > 0 || target.code.length > 0)) {
            return LowLevelCall.returnData();
        } else if (success) {
            revert AddressEmptyCode(target);
        } else if (LowLevelCall.returnDataSize() > 0) {
            LowLevelCall.bubbleRevert();
        } else {
            revert Errors.FailedCall();
        }
    }

    /**
     * @dev Same as {xref-Address-functionCall-address-bytes-}[`functionCall`],
     * but performing a static call.
     */
    function functionStaticCall(address target, bytes memory data) internal view returns (bytes memory) {
        bool success = LowLevelCall.staticcallNoReturn(target, data);
        if (success && (LowLevelCall.returnDataSize() > 0 || target.code.length > 0)) {
            return LowLevelCall.returnData();
        } else if (success) {
            revert AddressEmptyCode(target);
        } else if (LowLevelCall.returnDataSize() > 0) {
            LowLevelCall.bubbleRevert();
        } else {
            revert Errors.FailedCall();
        }
    }

    /**
     * @dev Same as {xref-Address-functionCall-address-bytes-}[`functionCall`],
     * but performing a delegate call.
     */
    function functionDelegateCall(address target, bytes memory data) internal returns (bytes memory) {
        bool success = LowLevelCall.delegatecallNoReturn(target, data);
        if (success && (LowLevelCall.returnDataSize() > 0 || target.code.length > 0)) {
            return LowLevelCall.returnData();
        } else if (success) {
            revert AddressEmptyCode(target);
        } else if (LowLevelCall.returnDataSize() > 0) {
            LowLevelCall.bubbleRevert();
        } else {
            revert Errors.FailedCall();
        }
    }

    /**
     * @dev Tool to verify that a low level call to smart-contract was successful, and reverts if the target
     * was not a contract or bubbling up the revert reason (falling back to {Errors.FailedCall}) in case
     * of an unsuccessful call.
     *
     * NOTE: This function is DEPRECATED and may be removed in the next major release.
     */
    function verifyCallResultFromTarget(
        address target,
        bool success,
        bytes memory returndata
    ) internal view returns (bytes memory) {
        // only check if target is a contract if the call was successful and the return data is empty
        // otherwise we already know that it was a contract
        if (success && (returndata.length > 0 || target.code.length > 0)) {
            return returndata;
        } else if (success) {
            revert AddressEmptyCode(target);
        } else if (returndata.length > 0) {
            LowLevelCall.bubbleRevert(returndata);
        } else {
            revert Errors.FailedCall();
        }
    }

    /**
     * @dev Tool to verify that a low level call was successful, and reverts if it wasn't, either by bubbling the
     * revert reason or with a default {Errors.FailedCall} error.
     */
    function verifyCallResult(bool success, bytes memory returndata) internal pure returns (bytes memory) {
        if (success) {
            return returndata;
        } else if (returndata.length > 0) {
            LowLevelCall.bubbleRevert(returndata);
        } else {
            revert Errors.FailedCall();
        }
    }
}


// ===== ../../utils/StorageSlot.sol =====
// OpenZeppelin Contracts (last updated v5.1.0) (utils/StorageSlot.sol)
// This file was procedurally generated from scripts/generate/templates/StorageSlot.js.



/**
 * @dev Library for reading and writing primitive types to specific storage slots.
 *
 * Storage slots are often used to avoid storage conflict when dealing with upgradeable contracts.
 * This library helps with reading and writing to such slots without the need for inline assembly.
 *
 * The functions in this library return Slot structs that contain a `value` member that can be used to read or write.
 *
 * Example usage to set ERC-1967 implementation slot:
 * ```solidity
 * contract ERC1967 {
 *     // Define the slot. Alternatively, use the SlotDerivation library to derive the slot.
 *     bytes32 internal constant _IMPLEMENTATION_SLOT = 0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc;
 *
 *     function _getImplementation() internal view returns (address) {
 *         return StorageSlot.getAddressSlot(_IMPLEMENTATION_SLOT).value;
 *     }
 *
 *     function _setImplementation(address newImplementation) internal {
 *         require(newImplementation.code.length > 0);
 *         StorageSlot.getAddressSlot(_IMPLEMENTATION_SLOT).value = newImplementation;
 *     }
 * }
 * ```
 *
 * TIP: Consider using this library along with {SlotDerivation}.
 */
library StorageSlot {
    struct AddressSlot {
        address value;
    }

    struct BooleanSlot {
        bool value;
    }

    struct Bytes32Slot {
        bytes32 value;
    }

    struct Uint256Slot {
        uint256 value;
    }

    struct Int256Slot {
        int256 value;
    }

    struct StringSlot {
        string value;
    }

    struct BytesSlot {
        bytes value;
    }

    /**
     * @dev Returns an `AddressSlot` with member `value` located at `slot`.
     */
    function getAddressSlot(bytes32 slot) internal pure returns (AddressSlot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns a `BooleanSlot` with member `value` located at `slot`.
     */
    function getBooleanSlot(bytes32 slot) internal pure returns (BooleanSlot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns a `Bytes32Slot` with member `value` located at `slot`.
     */
    function getBytes32Slot(bytes32 slot) internal pure returns (Bytes32Slot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns a `Uint256Slot` with member `value` located at `slot`.
     */
    function getUint256Slot(bytes32 slot) internal pure returns (Uint256Slot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns a `Int256Slot` with member `value` located at `slot`.
     */
    function getInt256Slot(bytes32 slot) internal pure returns (Int256Slot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns a `StringSlot` with member `value` located at `slot`.
     */
    function getStringSlot(bytes32 slot) internal pure returns (StringSlot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns an `StringSlot` representation of the string storage pointer `store`.
     */
    function getStringSlot(string storage store) internal pure returns (StringSlot storage r) {
        assembly ("memory-safe") {
            r.slot := store.slot
        }
    }

    /**
     * @dev Returns a `BytesSlot` with member `value` located at `slot`.
     */
    function getBytesSlot(bytes32 slot) internal pure returns (BytesSlot storage r) {
        assembly ("memory-safe") {
            r.slot := slot
        }
    }

    /**
     * @dev Returns an `BytesSlot` representation of the bytes storage pointer `store`.
     */
    function getBytesSlot(bytes storage store) internal pure returns (BytesSlot storage r) {
        assembly ("memory-safe") {
            r.slot := store.slot
        }
    }
}


// ===== ../ERC1967/ERC1967Utils.sol =====
// OpenZeppelin Contracts (last updated v5.6.0) (proxy/ERC1967/ERC1967Utils.sol)







/**
 * @dev This library provides getters and event emitting update functions for
 * https://eips.ethereum.org/EIPS/eip-1967[ERC-1967] slots.
 */
library ERC1967Utils {
    /**
     * @dev Storage slot with the address of the current implementation.
     * This is the keccak-256 hash of "eip1967.proxy.implementation" subtracted by 1.
     */
    // solhint-disable-next-line private-vars-leading-underscore
    bytes32 internal constant IMPLEMENTATION_SLOT = 0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc;

    /**
     * @dev The `implementation` of the proxy is invalid.
     */
    error ERC1967InvalidImplementation(address implementation);

    /**
     * @dev The `admin` of the proxy is invalid.
     */
    error ERC1967InvalidAdmin(address admin);

    /**
     * @dev The `beacon` of the proxy is invalid.
     */
    error ERC1967InvalidBeacon(address beacon);

    /**
     * @dev An upgrade function sees `msg.value > 0` that may be lost.
     */
    error ERC1967NonPayable();

    /**
     * @dev Returns the current implementation address.
     */
    function getImplementation() internal view returns (address) {
        return StorageSlot.getAddressSlot(IMPLEMENTATION_SLOT).value;
    }

    /**
     * @dev Stores a new address in the ERC-1967 implementation slot.
     */
    function _setImplementation(address newImplementation) private {
        if (newImplementation.code.length == 0) {
            revert ERC1967InvalidImplementation(newImplementation);
        }
        StorageSlot.getAddressSlot(IMPLEMENTATION_SLOT).value = newImplementation;
    }

    /**
     * @dev Performs implementation upgrade with additional setup call if data is nonempty.
     * This function is payable only if the setup call is performed, otherwise `msg.value` is rejected
     * to avoid stuck value in the contract.
     *
     * Emits an {IERC1967-Upgraded} event.
     */
    function upgradeToAndCall(address newImplementation, bytes memory data) internal {
        _setImplementation(newImplementation);
        emit IERC1967.Upgraded(newImplementation);

        if (data.length > 0) {
            Address.functionDelegateCall(newImplementation, data);
        } else {
            _checkNonPayable();
        }
    }

    /**
     * @dev Storage slot with the admin of the contract.
     * This is the keccak-256 hash of "eip1967.proxy.admin" subtracted by 1.
     */
    // solhint-disable-next-line private-vars-leading-underscore
    bytes32 internal constant ADMIN_SLOT = 0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103;

    /**
     * @dev Returns the current admin.
     *
     * TIP: To get this value clients can read directly from the storage slot shown below (specified by ERC-1967) using
     * the https://ethereum.org/developers/docs/apis/json-rpc/#eth_getstorageat[`eth_getStorageAt`] RPC call.
     * `0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103`
     */
    function getAdmin() internal view returns (address) {
        return StorageSlot.getAddressSlot(ADMIN_SLOT).value;
    }

    /**
     * @dev Stores a new address in the ERC-1967 admin slot.
     */
    function _setAdmin(address newAdmin) private {
        if (newAdmin == address(0)) {
            revert ERC1967InvalidAdmin(address(0));
        }
        StorageSlot.getAddressSlot(ADMIN_SLOT).value = newAdmin;
    }

    /**
     * @dev Changes the admin of the proxy.
     *
     * Emits an {IERC1967-AdminChanged} event.
     */
    function changeAdmin(address newAdmin) internal {
        emit IERC1967.AdminChanged(getAdmin(), newAdmin);
        _setAdmin(newAdmin);
    }

    /**
     * @dev The storage slot of the UpgradeableBeacon contract which defines the implementation for this proxy.
     * This is the keccak-256 hash of "eip1967.proxy.beacon" subtracted by 1.
     */
    // solhint-disable-next-line private-vars-leading-underscore
    bytes32 internal constant BEACON_SLOT = 0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50;

    /**
     * @dev Returns the current beacon.
     */
    function getBeacon() internal view returns (address) {
        return StorageSlot.getAddressSlot(BEACON_SLOT).value;
    }

    /**
     * @dev Stores a new beacon in the ERC-1967 beacon slot.
     */
    function _setBeacon(address newBeacon) private {
        if (newBeacon.code.length == 0) {
            revert ERC1967InvalidBeacon(newBeacon);
        }

        StorageSlot.getAddressSlot(BEACON_SLOT).value = newBeacon;

        address beaconImplementation = IBeacon(newBeacon).implementation();
        if (beaconImplementation.code.length == 0) {
            revert ERC1967InvalidImplementation(beaconImplementation);
        }
    }

    /**
     * @dev Change the beacon and trigger a setup call if data is nonempty.
     * This function is payable only if the setup call is performed, otherwise `msg.value` is rejected
     * to avoid stuck value in the contract.
     *
     * Emits an {IERC1967-BeaconUpgraded} event.
     *
     * CAUTION: Invoking this function has no effect on an instance of {BeaconProxy} since v5, since
     * it uses an immutable beacon without looking at the value of the ERC-1967 beacon slot for
     * efficiency.
     */
    function upgradeBeaconToAndCall(address newBeacon, bytes memory data) internal {
        _setBeacon(newBeacon);
        emit IERC1967.BeaconUpgraded(newBeacon);

        if (data.length > 0) {
            Address.functionDelegateCall(IBeacon(newBeacon).implementation(), data);
        } else {
            _checkNonPayable();
        }
    }

    /**
     * @dev Reverts if `msg.value` is not zero. It can be used to avoid `msg.value` stuck in the contract
     * if an upgrade doesn't perform an initialization call.
     */
    function _checkNonPayable() private {
        if (msg.value > 0) {
            revert ERC1967NonPayable();
        }
    }
}


// ===== @openzeppelin/contracts/proxy/utils/UUPSUpgradeable.sol =====
// OpenZeppelin Contracts (last updated v5.5.0) (proxy/utils/UUPSUpgradeable.sol)





/**
 * @dev An upgradeability mechanism designed for UUPS proxies. The functions included here can perform an upgrade of an
 * {ERC1967Proxy}, when this contract is set as the implementation behind such a proxy.
 *
 * A security mechanism ensures that an upgrade does not turn off upgradeability accidentally, although this risk is
 * reinstated if the upgrade retains upgradeability but removes the security mechanism, e.g. by replacing
 * `UUPSUpgradeable` with a custom implementation of upgrades.
 *
 * The {_authorizeUpgrade} function must be overridden to include access restriction to the upgrade mechanism.
 *
 * @custom:stateless
 */
abstract contract UUPSUpgradeable is IERC1822Proxiable {
    /// @custom:oz-upgrades-unsafe-allow state-variable-immutable
    address private immutable __self = address(this);

    /**
     * @dev The version of the upgrade interface of the contract. If this getter is missing, both `upgradeTo(address)`
     * and `upgradeToAndCall(address,bytes)` are present, and `upgradeTo` must be used if no function should be called,
     * while `upgradeToAndCall` will invoke the `receive` function if the second argument is the empty byte string.
     * If the getter returns `"5.0.0"`, only `upgradeToAndCall(address,bytes)` is present, and the second argument must
     * be the empty byte string if no function should be called, making it impossible to invoke the `receive` function
     * during an upgrade.
     */
    string public constant UPGRADE_INTERFACE_VERSION = "5.0.0";

    /**
     * @dev The call is from an unauthorized context.
     */
    error UUPSUnauthorizedCallContext();

    /**
     * @dev The storage `slot` is unsupported as a UUID.
     */
    error UUPSUnsupportedProxiableUUID(bytes32 slot);

    /**
     * @dev Check that the execution is being performed through a delegatecall call and that the execution context is
     * a proxy contract with an implementation (as defined in ERC-1967) pointing to self. This should only be the case
     * for UUPS and transparent proxies that are using the current contract as their implementation. Execution of a
     * function through ERC-1167 minimal proxies (clones) would not normally pass this test, but is not guaranteed to
     * fail.
     */
    modifier onlyProxy() {
        _checkProxy();
        _;
    }

    /**
     * @dev Check that the execution is not being performed through a delegate call. This allows a function to be
     * callable on the implementing contract but not through proxies.
     */
    modifier notDelegated() {
        _checkNotDelegated();
        _;
    }

    /**
     * @dev Implementation of the ERC-1822 {proxiableUUID} function. This returns the storage slot used by the
     * implementation. It is used to validate the implementation's compatibility when performing an upgrade.
     *
     * IMPORTANT: A proxy pointing at a proxiable contract should not be considered proxiable itself, because this risks
     * bricking a proxy that upgrades to it, by delegating to itself until out of gas. Thus it is critical that this
     * function revert if invoked through a proxy. This is guaranteed by the `notDelegated` modifier.
     */
    function proxiableUUID() external view notDelegated returns (bytes32) {
        return ERC1967Utils.IMPLEMENTATION_SLOT;
    }

    /**
     * @dev Upgrade the implementation of the proxy to `newImplementation`, and subsequently execute the function call
     * encoded in `data`.
     *
     * Calls {_authorizeUpgrade}.
     *
     * Emits an {Upgraded} event.
     *
     * @custom:oz-upgrades-unsafe-allow-reachable delegatecall
     */
    function upgradeToAndCall(address newImplementation, bytes memory data) public payable virtual onlyProxy {
        _authorizeUpgrade(newImplementation);
        _upgradeToAndCallUUPS(newImplementation, data);
    }

    /**
     * @dev Reverts if the execution is not performed via delegatecall or the execution
     * context is not of a proxy with an ERC-1967 compliant implementation pointing to self.
     */
    function _checkProxy() internal view virtual {
        if (
            address(this) == __self || // Must be called through delegatecall
            ERC1967Utils.getImplementation() != __self // Must be called through an active proxy
        ) {
            revert UUPSUnauthorizedCallContext();
        }
    }

    /**
     * @dev Reverts if the execution is performed via delegatecall.
     * See {notDelegated}.
     */
    function _checkNotDelegated() internal view virtual {
        if (address(this) != __self) {
            // Must not be called through delegatecall
            revert UUPSUnauthorizedCallContext();
        }
    }

    /**
     * @dev Function that should revert when `msg.sender` is not authorized to upgrade the contract. Called by
     * {upgradeToAndCall}.
     *
     * Normally, this function will use an xref:access.adoc[access control] modifier such as {Ownable-onlyOwner}.
     *
     * ```solidity
     * function _authorizeUpgrade(address) internal onlyOwner {}
     * ```
     */
    function _authorizeUpgrade(address newImplementation) internal virtual;

    /**
     * @dev Performs an implementation upgrade with a security check for UUPS proxies, and additional setup call.
     *
     * As a security check, {proxiableUUID} is invoked in the new implementation, and the return value
     * is expected to be the implementation slot in ERC-1967.
     *
     * Emits an {IERC1967-Upgraded} event.
     */
    function _upgradeToAndCallUUPS(address newImplementation, bytes memory data) private {
        try IERC1822Proxiable(newImplementation).proxiableUUID() returns (bytes32 slot) {
            if (slot != ERC1967Utils.IMPLEMENTATION_SLOT) {
                revert UUPSUnsupportedProxiableUUID(slot);
            }
            ERC1967Utils.upgradeToAndCall(newImplementation, data);
        } catch {
            // The implementation is not UUPS
            revert ERC1967Utils.ERC1967InvalidImplementation(newImplementation);
        }
    }
}


// ===== @openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol =====



// ===== ../IERC20.sol =====
// OpenZeppelin Contracts (last updated v5.4.0) (token/ERC20/IERC20.sol)



/**
 * @dev Interface of the ERC-20 standard as defined in the ERC.
 */
interface IERC20 {
    /**
     * @dev Emitted when `value` tokens are moved from one account (`from`) to
     * another (`to`).
     *
     * Note that `value` may be zero.
     */
    event Transfer(address indexed from, address indexed to, uint256 value);

    /**
     * @dev Emitted when the allowance of a `spender` for an `owner` is set by
     * a call to {approve}. `value` is the new allowance.
     */
    event Approval(address indexed owner, address indexed spender, uint256 value);

    /**
     * @dev Returns the value of tokens in existence.
     */
    function totalSupply() external view returns (uint256);

    /**
     * @dev Returns the value of tokens owned by `account`.
     */
    function balanceOf(address account) external view returns (uint256);

    /**
     * @dev Moves a `value` amount of tokens from the caller's account to `to`.
     *
     * Returns a boolean value indicating whether the operation succeeded.
     *
     * Emits a {Transfer} event.
     */
    function transfer(address to, uint256 value) external returns (bool);

    /**
     * @dev Returns the remaining number of tokens that `spender` will be
     * allowed to spend on behalf of `owner` through {transferFrom}. This is
     * zero by default.
     *
     * This value changes when {approve} or {transferFrom} are called.
     */
    function allowance(address owner, address spender) external view returns (uint256);

    /**
     * @dev Sets a `value` amount of tokens as the allowance of `spender` over the
     * caller's tokens.
     *
     * Returns a boolean value indicating whether the operation succeeded.
     *
     * IMPORTANT: Beware that changing an allowance with this method brings the risk
     * that someone may use both the old and the new allowance by unfortunate
     * transaction ordering. One possible solution to mitigate this race
     * condition is to first reduce the spender's allowance to 0 and set the
     * desired value afterwards:
     * https://github.com/ethereum/EIPs/issues/20#issuecomment-263524729
     *
     * Emits an {Approval} event.
     */
    function approve(address spender, uint256 value) external returns (bool);

    /**
     * @dev Moves a `value` amount of tokens from `from` to `to` using the
     * allowance mechanism. `value` is then deducted from the caller's
     * allowance.
     *
     * Returns a boolean value indicating whether the operation succeeded.
     *
     * Emits a {Transfer} event.
     */
    function transferFrom(address from, address to, uint256 value) external returns (bool);
}


// ===== ./IERC20.sol =====
// OpenZeppelin Contracts (last updated v5.4.0) (interfaces/IERC20.sol)


// ===== ../utils/introspection/IERC165.sol =====
// OpenZeppelin Contracts (last updated v5.4.0) (utils/introspection/IERC165.sol)



/**
 * @dev Interface of the ERC-165 standard, as defined in the
 * https://eips.ethereum.org/EIPS/eip-165[ERC].
 *
 * Implementers can declare support of contract interfaces, which can then be
 * queried by others ({ERC165Checker}).
 *
 * For an implementation, see {ERC165}.
 */
interface IERC165 {
    /**
     * @dev Returns true if this contract implements the interface defined by
     * `interfaceId`. See the corresponding
     * https://eips.ethereum.org/EIPS/eip-165#how-interfaces-are-identified[ERC section]
     * to learn more about how these ids are created.
     *
     * This function call must use less than 30 000 gas.
     */
    function supportsInterface(bytes4 interfaceId) external view returns (bool);
}


// ===== ./IERC165.sol =====
// OpenZeppelin Contracts (last updated v5.4.0) (interfaces/IERC165.sol)


// ===== ../../../interfaces/IERC1363.sol =====
// OpenZeppelin Contracts (last updated v5.4.0) (interfaces/IERC1363.sol)





/**
 * @title IERC1363
 * @dev Interface of the ERC-1363 standard as defined in the https://eips.ethereum.org/EIPS/eip-1363[ERC-1363].
 *
 * Defines an extension interface for ERC-20 tokens that supports executing code on a recipient contract
 * after `transfer` or `transferFrom`, or code on a spender contract after `approve`, in a single transaction.
 */
interface IERC1363 is IERC20, IERC165 {
    /*
     * Note: the ERC-165 identifier for this interface is 0xb0202a11.
     * 0xb0202a11 ===
     *   bytes4(keccak256('transferAndCall(address,uint256)')) ^
     *   bytes4(keccak256('transferAndCall(address,uint256,bytes)')) ^
     *   bytes4(keccak256('transferFromAndCall(address,address,uint256)')) ^
     *   bytes4(keccak256('transferFromAndCall(address,address,uint256,bytes)')) ^
     *   bytes4(keccak256('approveAndCall(address,uint256)')) ^
     *   bytes4(keccak256('approveAndCall(address,uint256,bytes)'))
     */

    /**
     * @dev Moves a `value` amount of tokens from the caller's account to `to`
     * and then calls {IERC1363Receiver-onTransferReceived} on `to`.
     * @param to The address which you want to transfer to.
     * @param value The amount of tokens to be transferred.
     * @return A boolean value indicating whether the operation succeeded unless throwing.
     */
    function transferAndCall(address to, uint256 value) external returns (bool);

    /**
     * @dev Moves a `value` amount of tokens from the caller's account to `to`
     * and then calls {IERC1363Receiver-onTransferReceived} on `to`.
     * @param to The address which you want to transfer to.
     * @param value The amount of tokens to be transferred.
     * @param data Additional data with no specified format, sent in call to `to`.
     * @return A boolean value indicating whether the operation succeeded unless throwing.
     */
    function transferAndCall(address to, uint256 value, bytes calldata data) external returns (bool);

    /**
     * @dev Moves a `value` amount of tokens from `from` to `to` using the allowance mechanism
     * and then calls {IERC1363Receiver-onTransferReceived} on `to`.
     * @param from The address which you want to send tokens from.
     * @param to The address which you want to transfer to.
     * @param value The amount of tokens to be transferred.
     * @return A boolean value indicating whether the operation succeeded unless throwing.
     */
    function transferFromAndCall(address from, address to, uint256 value) external returns (bool);

    /**
     * @dev Moves a `value` amount of tokens from `from` to `to` using the allowance mechanism
     * and then calls {IERC1363Receiver-onTransferReceived} on `to`.
     * @param from The address which you want to send tokens from.
     * @param to The address which you want to transfer to.
     * @param value The amount of tokens to be transferred.
     * @param data Additional data with no specified format, sent in call to `to`.
     * @return A boolean value indicating whether the operation succeeded unless throwing.
     */
    function transferFromAndCall(address from, address to, uint256 value, bytes calldata data) external returns (bool);

    /**
     * @dev Sets a `value` amount of tokens as the allowance of `spender` over the
     * caller's tokens and then calls {IERC1363Spender-onApprovalReceived} on `spender`.
     * @param spender The address which will spend the funds.
     * @param value The amount of tokens to be spent.
     * @return A boolean value indicating whether the operation succeeded unless throwing.
     */
    function approveAndCall(address spender, uint256 value) external returns (bool);

    /**
     * @dev Sets a `value` amount of tokens as the allowance of `spender` over the
     * caller's tokens and then calls {IERC1363Spender-onApprovalReceived} on `spender`.
     * @param spender The address which will spend the funds.
     * @param value The amount of tokens to be spent.
     * @param data Additional data with no specified format, sent in call to `spender`.
     * @return A boolean value indicating whether the operation succeeded unless throwing.
     */
    function approveAndCall(address spender, uint256 value, bytes calldata data) external returns (bool);
}


// ===== @openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol =====
// OpenZeppelin Contracts (last updated v5.5.0) (token/ERC20/utils/SafeERC20.sol)





/**
 * @title SafeERC20
 * @dev Wrappers around ERC-20 operations that throw on failure (when the token
 * contract returns false). Tokens that return no value (and instead revert or
 * throw on failure) are also supported, non-reverting calls are assumed to be
 * successful.
 * To use this library you can add a `using SafeERC20 for IERC20;` statement to your contract,
 * which allows you to call the safe operations as `token.safeTransfer(...)`, etc.
 */
library SafeERC20 {
    /**
     * @dev An operation with an ERC-20 token failed.
     */
    error SafeERC20FailedOperation(address token);

    /**
     * @dev Indicates a failed `decreaseAllowance` request.
     */
    error SafeERC20FailedDecreaseAllowance(address spender, uint256 currentAllowance, uint256 requestedDecrease);

    /**
     * @dev Transfer `value` amount of `token` from the calling contract to `to`. If `token` returns no value,
     * non-reverting calls are assumed to be successful.
     */
    function safeTransfer(IERC20 token, address to, uint256 value) internal {
        if (!_safeTransfer(token, to, value, true)) {
            revert SafeERC20FailedOperation(address(token));
        }
    }

    /**
     * @dev Transfer `value` amount of `token` from `from` to `to`, spending the approval given by `from` to the
     * calling contract. If `token` returns no value, non-reverting calls are assumed to be successful.
     */
    function safeTransferFrom(IERC20 token, address from, address to, uint256 value) internal {
        if (!_safeTransferFrom(token, from, to, value, true)) {
            revert SafeERC20FailedOperation(address(token));
        }
    }

    /**
     * @dev Variant of {safeTransfer} that returns a bool instead of reverting if the operation is not successful.
     */
    function trySafeTransfer(IERC20 token, address to, uint256 value) internal returns (bool) {
        return _safeTransfer(token, to, value, false);
    }

    /**
     * @dev Variant of {safeTransferFrom} that returns a bool instead of reverting if the operation is not successful.
     */
    function trySafeTransferFrom(IERC20 token, address from, address to, uint256 value) internal returns (bool) {
        return _safeTransferFrom(token, from, to, value, false);
    }

    /**
     * @dev Increase the calling contract's allowance toward `spender` by `value`. If `token` returns no value,
     * non-reverting calls are assumed to be successful.
     *
     * IMPORTANT: If the token implements ERC-7674 (ERC-20 with temporary allowance), and if the "client"
     * smart contract uses ERC-7674 to set temporary allowances, then the "client" smart contract should avoid using
     * this function. Performing a {safeIncreaseAllowance} or {safeDecreaseAllowance} operation on a token contract
     * that has a non-zero temporary allowance (for that particular owner-spender) will result in unexpected behavior.
     */
    function safeIncreaseAllowance(IERC20 token, address spender, uint256 value) internal {
        uint256 oldAllowance = token.allowance(address(this), spender);
        forceApprove(token, spender, oldAllowance + value);
    }

    /**
     * @dev Decrease the calling contract's allowance toward `spender` by `requestedDecrease`. If `token` returns no
     * value, non-reverting calls are assumed to be successful.
     *
     * IMPORTANT: If the token implements ERC-7674 (ERC-20 with temporary allowance), and if the "client"
     * smart contract uses ERC-7674 to set temporary allowances, then the "client" smart contract should avoid using
     * this function. Performing a {safeIncreaseAllowance} or {safeDecreaseAllowance} operation on a token contract
     * that has a non-zero temporary allowance (for that particular owner-spender) will result in unexpected behavior.
     */
    function safeDecreaseAllowance(IERC20 token, address spender, uint256 requestedDecrease) internal {
        unchecked {
            uint256 currentAllowance = token.allowance(address(this), spender);
            if (currentAllowance < requestedDecrease) {
                revert SafeERC20FailedDecreaseAllowance(spender, currentAllowance, requestedDecrease);
            }
            forceApprove(token, spender, currentAllowance - requestedDecrease);
        }
    }

    /**
     * @dev Set the calling contract's allowance toward `spender` to `value`. If `token` returns no value,
     * non-reverting calls are assumed to be successful. Meant to be used with tokens that require the approval
     * to be set to zero before setting it to a non-zero value, such as USDT.
     *
     * NOTE: If the token implements ERC-7674, this function will not modify any temporary allowance. This function
     * only sets the "standard" allowance. Any temporary allowance will remain active, in addition to the value being
     * set here.
     */
    function forceApprove(IERC20 token, address spender, uint256 value) internal {
        if (!_safeApprove(token, spender, value, false)) {
            if (!_safeApprove(token, spender, 0, true)) revert SafeERC20FailedOperation(address(token));
            if (!_safeApprove(token, spender, value, true)) revert SafeERC20FailedOperation(address(token));
        }
    }

    /**
     * @dev Performs an {ERC1363} transferAndCall, with a fallback to the simple {ERC20} transfer if the target has no
     * code. This can be used to implement an {ERC721}-like safe transfer that relies on {ERC1363} checks when
     * targeting contracts.
     *
     * Reverts if the returned value is other than `true`.
     */
    function transferAndCallRelaxed(IERC1363 token, address to, uint256 value, bytes memory data) internal {
        if (to.code.length == 0) {
            safeTransfer(token, to, value);
        } else if (!token.transferAndCall(to, value, data)) {
            revert SafeERC20FailedOperation(address(token));
        }
    }

    /**
     * @dev Performs an {ERC1363} transferFromAndCall, with a fallback to the simple {ERC20} transferFrom if the target
     * has no code. This can be used to implement an {ERC721}-like safe transfer that relies on {ERC1363} checks when
     * targeting contracts.
     *
     * Reverts if the returned value is other than `true`.
     */
    function transferFromAndCallRelaxed(
        IERC1363 token,
        address from,
        address to,
        uint256 value,
        bytes memory data
    ) internal {
        if (to.code.length == 0) {
            safeTransferFrom(token, from, to, value);
        } else if (!token.transferFromAndCall(from, to, value, data)) {
            revert SafeERC20FailedOperation(address(token));
        }
    }

    /**
     * @dev Performs an {ERC1363} approveAndCall, with a fallback to the simple {ERC20} approve if the target has no
     * code. This can be used to implement an {ERC721}-like safe transfer that rely on {ERC1363} checks when
     * targeting contracts.
     *
     * NOTE: When the recipient address (`to`) has no code (i.e. is an EOA), this function behaves as {forceApprove}.
     * Oppositely, when the recipient address (`to`) has code, this function only attempts to call {ERC1363-approveAndCall}
     * once without retrying, and relies on the returned value to be true.
     *
     * Reverts if the returned value is other than `true`.
     */
    function approveAndCallRelaxed(IERC1363 token, address to, uint256 value, bytes memory data) internal {
        if (to.code.length == 0) {
            forceApprove(token, to, value);
        } else if (!token.approveAndCall(to, value, data)) {
            revert SafeERC20FailedOperation(address(token));
        }
    }

    /**
     * @dev Imitates a Solidity `token.transfer(to, value)` call, relaxing the requirement on the return value: the
     * return value is optional (but if data is returned, it must not be false).
     *
     * @param token The token targeted by the call.
     * @param to The recipient of the tokens
     * @param value The amount of token to transfer
     * @param bubble Behavior switch if the transfer call reverts: bubble the revert reason or return a false boolean.
     */
    function _safeTransfer(IERC20 token, address to, uint256 value, bool bubble) private returns (bool success) {
        bytes4 selector = IERC20.transfer.selector;

        assembly ("memory-safe") {
            let fmp := mload(0x40)
            mstore(0x00, selector)
            mstore(0x04, and(to, shr(96, not(0))))
            mstore(0x24, value)
            success := call(gas(), token, 0, 0x00, 0x44, 0x00, 0x20)
            // if call success and return is true, all is good.
            // otherwise (not success or return is not true), we need to perform further checks
            if iszero(and(success, eq(mload(0x00), 1))) {
                // if the call was a failure and bubble is enabled, bubble the error
                if and(iszero(success), bubble) {
                    returndatacopy(fmp, 0x00, returndatasize())
                    revert(fmp, returndatasize())
                }
                // if the return value is not true, then the call is only successful if:
                // - the token address has code
                // - the returndata is empty
                success := and(success, and(iszero(returndatasize()), gt(extcodesize(token), 0)))
            }
            mstore(0x40, fmp)
        }
    }

    /**
     * @dev Imitates a Solidity `token.transferFrom(from, to, value)` call, relaxing the requirement on the return
     * value: the return value is optional (but if data is returned, it must not be false).
     *
     * @param token The token targeted by the call.
     * @param from The sender of the tokens
     * @param to The recipient of the tokens
     * @param value The amount of token to transfer
     * @param bubble Behavior switch if the transfer call reverts: bubble the revert reason or return a false boolean.
     */
    function _safeTransferFrom(
        IERC20 token,
        address from,
        address to,
        uint256 value,
        bool bubble
    ) private returns (bool success) {
        bytes4 selector = IERC20.transferFrom.selector;

        assembly ("memory-safe") {
            let fmp := mload(0x40)
            mstore(0x00, selector)
            mstore(0x04, and(from, shr(96, not(0))))
            mstore(0x24, and(to, shr(96, not(0))))
            mstore(0x44, value)
            success := call(gas(), token, 0, 0x00, 0x64, 0x00, 0x20)
            // if call success and return is true, all is good.
            // otherwise (not success or return is not true), we need to perform further checks
            if iszero(and(success, eq(mload(0x00), 1))) {
                // if the call was a failure and bubble is enabled, bubble the error
                if and(iszero(success), bubble) {
                    returndatacopy(fmp, 0x00, returndatasize())
                    revert(fmp, returndatasize())
                }
                // if the return value is not true, then the call is only successful if:
                // - the token address has code
                // - the returndata is empty
                success := and(success, and(iszero(returndatasize()), gt(extcodesize(token), 0)))
            }
            mstore(0x40, fmp)
            mstore(0x60, 0)
        }
    }

    /**
     * @dev Imitates a Solidity `token.approve(spender, value)` call, relaxing the requirement on the return value:
     * the return value is optional (but if data is returned, it must not be false).
     *
     * @param token The token targeted by the call.
     * @param spender The spender of the tokens
     * @param value The amount of token to transfer
     * @param bubble Behavior switch if the transfer call reverts: bubble the revert reason or return a false boolean.
     */
    function _safeApprove(IERC20 token, address spender, uint256 value, bool bubble) private returns (bool success) {
        bytes4 selector = IERC20.approve.selector;

        assembly ("memory-safe") {
            let fmp := mload(0x40)
            mstore(0x00, selector)
            mstore(0x04, and(spender, shr(96, not(0))))
            mstore(0x24, value)
            success := call(gas(), token, 0, 0x00, 0x44, 0x00, 0x20)
            // if call success and return is true, all is good.
            // otherwise (not success or return is not true), we need to perform further checks
            if iszero(and(success, eq(mload(0x00), 1))) {
                // if the call was a failure and bubble is enabled, bubble the error
                if and(iszero(success), bubble) {
                    returndatacopy(fmp, 0x00, returndatasize())
                    revert(fmp, returndatasize())
                }
                // if the return value is not true, then the call is only successful if:
                // - the token address has code
                // - the returndata is empty
                success := and(success, and(iszero(returndatasize()), gt(extcodesize(token), 0)))
            }
            mstore(0x40, fmp)
        }
    }
}


// ===== contracts/spot/SpotDF.sol (2.0) =====
/* ─────────────────────────────────────────────────────────────────────────────
   SpotDF.sol · VERSION 2.0 (upgrade UUPS) — El contrato que opera la seccion Spot de
   DecFreedom y las compras/ventas desde las graficas de Analisis. Red: BNB Smart Chain.

   ░░ QUE HACE ░░
   Posiciones LONG y SHORT sobre cualquier moneda de la grafica, pagando con CUALQUIER
   activo que el usuario tenga en su wallet de BSC (BNB, USDT o cualquier token con ruta):
     · LONG X: el pago se convierte a USDT, con el USDT se compra X y X va a la wallet del
       usuario. Al cerrar, X se vende por USDT: la ganancia es en USDT.
     · SHORT X: el pago se convierte a USDT y el USDT va a la wallet del usuario como
       colateral; se guarda cuanta X compraria ese USDT hoy (la referencia). Al cerrar se
       compra X con ese USDT: si X bajo, se compra MAS X que la referencia y esa diferencia
       es la ganancia, EN la moneda (asi un short sirve para acumular mas de esa moneda).
   Una sola firma por operacion (dos solo la PRIMERA vez que se usa un token, por el
   approve que exige el propio token; con BNB siempre es una).

   ░░ 2.0: PancakeSwap V2 **y** V3 ░░
   En cada swap el contrato cotiza V2 (getAmountsOut) y V3 (QuoterV2) con las rutas
   candidatas que recibe y EJECUTA LA QUE DEVUELVE MAS (= menor impacto en el precio),
   on chain, en la misma transaccion. El minimo de salida (minOut) que fija el usuario se
   exige siempre: elegir ruta nunca puede dar un llenado peor que el aceptado.
   cotizarMejor(...) e impacto(...) permiten al front avisar antes de operar cuando una
   moneda tiene poca liquidez (desplazamiento de precio) y recomendar el precio de venta.
   V3 viene ENCENDIDO al hacer el upgrade (direcciones oficiales de PancakeSwap V3 en BSC
   como valores por defecto; setV3 para cambiarlas o apagarlo).

   ░░ QUE SE QUITA EN 2.0 ░░ (decision de producto: no hay nada que dispare cierres
   automaticos sin un keeper, y no habra keeper ni Cloudflare)
     · Ordenes limite, take profit y stop loss automaticos: FUERA. Quien quiere comprar
       compra y quien quiere tomar ganancia vende, con su firma.
     · Keeper: FUERA. Solo el dueño de una posicion puede cerrarla.
     · Comision de apertura para la wallet keeper: FUERA.
     · Comision del 1% sobre la ganancia: FUERA. Spot NO cobra NADA: ni al abrir ni al cerrar.
       Todo lo que sale del swap va integro a la wallet del usuario. (El 1% existia para
       sostener el keeper; sin keeper no tiene razon de ser.)

   ░░ STORAGE ░░ append only y CON LA BASE CORRECTA. El proxy en produccion fue escrito por un
   SpotDF 1.x compilado con OpenZeppelin 5 (Initializable y UUPS con almacenamiento por espacios de
   nombres ERC-7201): las variables del contrato EMPIEZAN EN EL SLOT 0 (esOwner=0, ownersList=1,
   owner1=2, owner2=3, ... router=10, wbnb=11, usdt=12, feeBps=13, stakingBps=14, posiciones=17,
   posDe=18, ... ordenesLim=25, ordenesLimDe=26, ordenesLimAbiertas=27). Leido slot a slot de la
   cadena el 19 dic 2026 (pruebas/layout-vivo.md). Por eso esta version se compila con OZ 5: una
   build con OZ 4.9 (gaps de 50 slots) corre las variables al slot 101 y lee ceros (eso rompio el
   primer intento de 2.0: router/usdt a cero). Las variables de lo retirado (esKeeper, walletKeeper,
   feeAperturaWei, ordenesLim*, floorOut, feeBps, stakingBps, staking, contabilidad, oraculo,
   comisionBNB, cierresGanadores) quedan como LEGADO. Lo nuevo (routerV3, quoterV3, v3Apagado) va
   al final: slots 28 y 29, y despues un __gap.

   ░░ NO CUSTODIAL ░░ Los fondos del usuario SIEMPRE viven en SU wallet. El contrato nunca
   guarda capital entre operaciones: entra de la wallet y sale a la wallet en la misma tx.
   Anti-gap: todo swap exige minOut y deadline. Nunca deja aprobaciones abiertas hacia los
   routers: aprueba lo justo de cada swap y lo deja en cero.

   Compilacion (CLAUDE.md): solc 0.8.24, optimizer runs=1, evmVersion shanghai, bytecodeHash
   none, OpenZeppelin 5.x (contracts-upgradeable 5.6.1). Upgrade en Remix: desplegar esta
   implementacion (Deploy with Proxy DESMARCADO, sin inicializar) y en el proxy -> upgradeToAndCall(impl, 0x).

   AVISO: maneja ordenes de pago de usuarios por allowance. Exige auditoria profesional
   independiente y pruebas en testnet de BSC antes de mainnet con dinero real.
   ───────────────────────────────────────────────────────────────────────────── */

interface IRouterV2 {
    function WETH() external pure returns (address);
    function getAmountsOut(uint256 amountIn, address[] calldata path) external view returns (uint256[] memory amounts);
    function swapExactETHForTokensSupportingFeeOnTransferTokens(uint256 amountOutMin, address[] calldata path, address to, uint256 deadline) external payable;
    function swapExactTokensForTokensSupportingFeeOnTransferTokens(uint256 amountIn, uint256 amountOutMin, address[] calldata path, address to, uint256 deadline) external;
    function swapExactTokensForETHSupportingFeeOnTransferTokens(uint256 amountIn, uint256 amountOutMin, address[] calldata path, address to, uint256 deadline) external;
}
/* PancakeSwap V3 (periferia oficial): SwapRouter.exactInput y QuoterV2.quoteExactInput.
   path V3 = token(20 bytes) | fee(3 bytes) | token(20 bytes) [ | fee | token ... ] */
interface IRouterV3 {
    struct ExactInputParams { bytes path; address recipient; uint256 deadline; uint256 amountIn; uint256 amountOutMinimum; }
    function exactInput(ExactInputParams calldata params) external payable returns (uint256 amountOut);
}
interface IQuoterV3 {
    function quoteExactInput(bytes memory path, uint256 amountIn) external returns (uint256 amountOut, uint160[] memory sqrtPriceX96AfterList, uint32[] memory initializedTicksCrossedList, uint256 gasEstimate);
}
interface IWBNB { function deposit() external payable; }

contract SpotDF is Initializable, UUPSUpgradeable {
    using SafeERC20 for IERC20;

    /* ─────────── Roles e interconexion (molde de TerminalSwap) ─────────── */
    mapping(address => bool) public esOwner;
    address[] private ownersList;
    address public owner1;
    address public owner2;
    address public owner1Propuesto;
    address public owner2Propuesto;
    mapping(address => bool) public esKeeper;   // LEGADO 1.x (sin uso en 2.0: no hay keeper). No borrar: layout.
    address public staking;                       // LEGADO 1.x (sin uso en 2.0: no hay comision). No borrar: layout.
    address public contabilidad;                  // LEGADO 1.x (sin uso)
    address public oraculo;                       // LEGADO 1.x (sin uso)
    address public router;                        // PancakeSwap V2 Router
    address public wbnb;                          // leido del router al inicializar
    address public usdt;                          // base de cuenta de las posiciones

    /* ─────────── LEGADO 1.x · Comision (sin uso en 2.0: Spot no cobra nada; no borrar: layout) ─────────── */
    uint256 public constant BPS = 10000;
    uint256 public feeBps;                         // LEGADO (siempre se ignora)
    uint256 public stakingBps;                     // LEGADO (siempre se ignora)

    mapping(address => uint256) public saldoRetirable; // pull: BNB devuelto que una wallet no pudo recibir
    bool public pausado;
    bool private _entrada;

    /* ─────────── Posiciones (solo registro; los fondos viven en la wallet del usuario) ─────────── */
    struct Pos {
        address user;      // dueño (en su wallet estan los fondos)
        address coin;      // moneda operada (la de la grafica)
        bool    esShort;   // false = long, true = short
        uint256 qty;       // long: cantidad de coin del usuario comprometida (en su wallet)
        uint256 costo;     // long: USDT invertido (base de coste). short: USDT colateral (en su wallet)
        uint256 refQty;    // short: cantidad de coin de referencia (lo que el USDT compraba al abrir)
        uint256 floorOut;  // LEGADO 1.x (sin uso en 2.0). No borrar: layout del struct.
        uint40  t;         // apertura
        bool    abierta;
    }
    Pos[] public posiciones;                       // id = indice
    mapping(address => uint256[]) public posDe;    // wallet => ids
    uint256 public abiertasTotal;

    /* Parametros para abrir (1.x, solo V2). Se mantiene tal cual. */
    struct Abrir {
        address coin; address input; uint256 pagar;
        address[] rutaAUsdt; uint256 minUsdt;
        address[] rutaCoin; uint256 minCoin;
        uint256 floorOut; uint256 deadline;
    }

    /* ─────────── Estadisticas ─────────── */
    uint256 public comisionBNB;    // LEGADO 1.x (ya no se cobra comision)
    uint256 public cierresGanadores; // cierres con ganancia (solo estadistica)
    uint256 public operaciones;

    /* ─────────── LEGADO 1.x · Fase B (sin uso en 2.0; no borrar: layout) ─────────── */
    address public walletKeeper;   // LEGADO: ya no se cobra comision de apertura
    uint256 public feeAperturaWei; // LEGADO: la 2.0 lo ignora (abrir es gratis)

    /* ─────────── LEGADO 1.x · Ordenes limite (sin uso en 2.0; no borrar: layout) ─────────── */
    struct OrdenLim {
        address user;
        address coin;
        address input;      // == usdt
        uint256 pagar;      // USDT a usar como capital
        bool    esShort;
        uint256 minSalida;  // piso del usuario: long = min coin a recibir; short = min refQty
        uint256 floorOut;   // piso de cierre por keeper de la posicion resultante
        uint40  expira;     // vencimiento de la orden
        bool    activa;
    }
    OrdenLim[] public ordenesLim;
    mapping(address => uint256[]) public ordenesLimDe;
    uint256 public ordenesLimAbiertas;

    /* ─────────── 2.0 · PancakeSwap V3 (nuevas; consumen __gap, nada se mueve) ─────────── */
    address public routerV3;       // SwapRouter V3 (0 = usar V3_ROUTER_BSC)
    address public quoterV3;       // QuoterV2 V3   (0 = usar V3_QUOTER_BSC)
    bool    public v3Apagado;      // false por defecto = V3 ENCENDIDO desde el upgrade
    // Oficiales de PancakeSwap V3 en BNB Smart Chain (pancake-v3-contracts/projects/v3-periphery/deployments/bscMainnet.json)
    address public constant V3_ROUTER_BSC = 0x1b81D678ffb9C0263b24A97847620C99d213eB14;
    address public constant V3_QUOTER_BSC = 0xB048Bbc1Ee6b733FFfCFb9e9CeF7375518e25997;
    uint8 internal constant VENUE_NINGUNO = 0; uint8 internal constant VENUE_V2 = 2; uint8 internal constant VENUE_V3 = 3;   // venue: 0 ninguna, 2 = V2, 3 = V3

    /* Rutas candidatas de un swap from->to. v2: una ruta PancakeSwap V2 (puede ir vacia).
       v3: hasta 2 paths codificados de V3 (pueden ir vacios). El contrato cotiza todas y ejecuta la mejor. */
    struct Rutas { address[] v2; bytes[] v3; }
    /* Parametros para abrir en 2.0 (igual que Abrir pero con Rutas). */
    struct Abrir2 {
        address coin; address input; uint256 pagar;
        Rutas aUsdt; uint256 minUsdt;
        Rutas aCoin; uint256 minCoin;
        uint256 floorOut; uint256 deadline;
    }

    /* ─────────── Eventos ─────────── */
    event Abierta(uint256 indexed id, address indexed user, address indexed coin, bool esShort, uint256 costoUsdt, uint256 qty, uint256 refQty);
    event Cerrada(uint256 indexed id, address indexed user, address indexed coin, bool esShort, uint256 salida, uint256 ganancia, uint256 feeCobrado, address porQuien);   // feeCobrado siempre 0 en 2.0 (se conserva la forma del evento)
    event Devuelto(address indexed user, uint256 bnb);   // BNB sobrante devuelto al usuario (p. ej. un front viejo que aun manda la comision de apertura)
    event Abandonada(uint256 indexed id, address indexed user);
    event OwnerCambiado(address indexed quien, bool esOwner);
    event OwnerPropuesto(uint8 cual, address propuesto);
    event ParamCambiado(string nombre, address valor);
    event Pausa(bool pausado);
    event Retiro(address indexed quien, uint256 monto);
    event SwapPor(uint8 venue, address indexed from, address indexed to, uint256 entrada, uint256 salida);   // 2.0: por donde salio cada swap
    event V3Config(address routerV3, address quoterV3, bool apagado);

    error NoAutorizado(); error Reentrada(); error Pausado(); error Params(); error Cantidad(); error Ruta(); error Vencido(); error NoAbierta();

    modifier soloOwner() { if (!esOwner[msg.sender]) revert NoAutorizado(); _; }
    modifier noReentrada() { if (_entrada) revert Reentrada(); _entrada = true; _; _entrada = false; }
    modifier activo() { if (pausado) revert Pausado(); _; }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() { _disableInitializers(); }

    /* Spot 2.0 no cobra comision alguna: no se conecta a Staking. (La variable `staking` queda en cero; es legado de layout.) */
    function initialize(address _owner1, address _owner2, address _contabilidad, address _oraculo, address _router, address _usdt) external initializer {
        if (_owner1 == address(0) || _owner2 == address(0) || _router == address(0) || _usdt == address(0)) revert Params();
        owner1 = _owner1; owner2 = _owner2;
        contabilidad = _contabilidad; oraculo = _oraculo;
        router = _router; usdt = _usdt;
        wbnb = IRouterV2(_router).WETH();
        _addOwner(_owner1); _addOwner(_owner2);
    }

    function _authorizeUpgrade(address) internal override soloOwner {}

    /* ═══════════════════════════════════════════════════════════════════════════
       1.x · ABRIR / CERRAR por V2 (sin cambios de comportamiento). Internamente usan el
       mismo motor que 2.0 con Rutas = { v2: ruta, v3: [] }, asi no hay dos codigos distintos.
       ═══════════════════════════════════════════════════════════════════════════ */
    function abrirLong(Abrir calldata q) external payable activo noReentrada returns (uint256 id) { return _abrir(_a2(q), false); }
    function abrirShort(Abrir calldata q) external payable activo noReentrada returns (uint256 id) { return _abrir(_a2(q), true); }
    /** Abrir (1.x) -> Abrir2 con rutas solo V2. */
    function _a2(Abrir calldata q) internal pure returns (Abrir2 memory a) {
        a.coin = q.coin; a.input = q.input; a.pagar = q.pagar; a.minUsdt = q.minUsdt; a.minCoin = q.minCoin; a.floorOut = q.floorOut; a.deadline = q.deadline;
        a.aUsdt = _soloV2(q.rutaAUsdt); a.aCoin = _soloV2(q.rutaCoin);
    }
    function cerrar(uint256 id, address[] calldata ruta, uint256 minOut, uint256 deadline) external noReentrada {
        _cerrar(id, _soloV2(ruta), minOut, deadline);
    }

    /* ═══════════════════════════════════════════════════════════════════════════
       2.0 · ABRIR / CERRAR eligiendo V2 o V3 (la ruta con MAS salida gana).
       ═══════════════════════════════════════════════════════════════════════════ */
    function abrirLong2(Abrir2 calldata q) external payable activo noReentrada returns (uint256 id) { return _abrir(q, false); }
    function abrirShort2(Abrir2 calldata q) external payable activo noReentrada returns (uint256 id) { return _abrir(q, true); }
    function cerrar2(uint256 id, Rutas calldata r, uint256 minOut, uint256 deadline) external noReentrada {
        _cerrar(id, r, minOut, deadline);
    }

    /* ─────────── Motor comun ─────────── */
    function _abrir(Abrir2 memory q, bool esShort) internal returns (uint256 id) {
        if (q.coin == address(0) || q.coin == usdt) revert Params();
        if (block.timestamp > q.deadline) revert Vencido();
        uint256 bnbCap = 0;
        if (q.input == address(0)) { bnbCap = msg.value; }                       // paga con BNB: todo el msg.value es capital (abrir es gratis)
        else if (msg.value > 0) { _enviarSeguro(msg.sender, msg.value); emit Devuelto(msg.sender, msg.value); }   // un front viejo aun manda la comision: se devuelve
        uint256 enUsdt = _recibirComoUsdt(q.input, q.pagar, q.aUsdt, q.minUsdt, q.deadline, bnbCap);
        if (enUsdt == 0) revert Cantidad();
        if (!esShort) {
            uint256 qty = _swapToken(usdt, q.coin, enUsdt, q.minCoin, q.aCoin, q.deadline);
            if (qty == 0) revert Cantidad();
            IERC20(q.coin).safeTransfer(msg.sender, qty);       // la moneda va a la WALLET del usuario (no custodia)
            id = _registrarPara(msg.sender, q.coin, false, qty, enUsdt, 0, q.floorOut);
        } else {
            (uint256 refQty, ) = _mejor(enUsdt, usdt, q.coin, q.aCoin);   // referencia: lo que ese USDT compraria HOY por la mejor ruta
            if (refQty == 0) revert Cantidad();
            IERC20(usdt).safeTransfer(msg.sender, enUsdt);     // el USDT (colateral) va a la WALLET del usuario
            id = _registrarPara(msg.sender, q.coin, true, 0, enUsdt, refQty, q.floorOut);
        }
    }

    /* Cierra una posicion: SOLO su dueño. minOut lo fija el usuario (anti-gap). Rutas: long = coin->USDT;
       short = USDT->coin. Tira los fondos de la wallet del usuario (approve previo), hace el swap por la mejor
       ruta y devuelve el resultado a la misma wallet, todo en una tx. */
    function _cerrar(uint256 id, Rutas memory r, uint256 minOut, uint256 deadline) internal {
        if (id >= posiciones.length) revert Params();
        Pos storage p = posiciones[id];
        if (!p.abierta) revert NoAbierta();
        if (block.timestamp > deadline) revert Vencido();
        if (msg.sender != p.user) revert NoAutorizado();     // 2.0: SOLO el dueño cierra (no hay keeper)
        p.abierta = false;                                   // efecto antes de interaccion
        abiertasTotal -= 1; operaciones += 1;
        if (!p.esShort) _cerrarLong(id, p, r, minOut, deadline);
        else            _cerrarShort(id, p, r, minOut, deadline);
    }

    function _cerrarLong(uint256 id, Pos storage p, Rutas memory r, uint256 minOut, uint256 deadline) internal {
        uint256 antes = IERC20(p.coin).balanceOf(address(this));
        IERC20(p.coin).safeTransferFrom(p.user, address(this), p.qty);   // desde la wallet del usuario (approve previo)
        uint256 tengo = IERC20(p.coin).balanceOf(address(this)) - antes;
        if (tengo == 0) revert Cantidad();
        uint256 proceeds = _swapToken(p.coin, usdt, tengo, minOut, r, deadline);
        uint256 ganancia = proceeds > p.costo ? (proceeds - p.costo) : 0;
        if (ganancia > 0) cierresGanadores += 1;
        IERC20(usdt).safeTransfer(p.user, proceeds);          // TODO el USDT al usuario: sin comision
        emit Cerrada(id, p.user, p.coin, false, proceeds, ganancia, 0, msg.sender);
    }

    function _cerrarShort(uint256 id, Pos storage p, Rutas memory r, uint256 minOut, uint256 deadline) internal {
        IERC20(usdt).safeTransferFrom(p.user, address(this), p.costo);   // el colateral, desde la wallet del usuario
        uint256 nuevaQty = _swapToken(usdt, p.coin, p.costo, minOut, r, deadline);
        uint256 ganancia = nuevaQty > p.refQty ? (nuevaQty - p.refQty) : 0;   // ganancia EN la moneda
        if (ganancia > 0) cierresGanadores += 1;
        IERC20(p.coin).safeTransfer(p.user, nuevaQty);        // TODA la moneda al usuario: sin comision
        emit Cerrada(id, p.user, p.coin, true, nuevaQty, ganancia, 0, msg.sender);
    }

    /** El usuario descarta una posicion SIN mover fondos. Solo limpia el registro. */
    function abandonar(uint256 id) external {
        Pos storage p = posiciones[id];
        if (msg.sender != p.user) revert NoAutorizado();
        if (!p.abierta) revert NoAbierta();
        p.abierta = false; abiertasTotal -= 1;
        emit Abandonada(id, msg.sender);
    }

    /* ═══════════════════════════════════════════════════════════════════════════
       2.0 · Cotizacion y eleccion de ruta (V2 vs V3)
       ═══════════════════════════════════════════════════════════════════════════ */
    function _rV3() internal view returns (address) { return routerV3 == address(0) ? V3_ROUTER_BSC : routerV3; }
    function _qV3() internal view returns (address) { return quoterV3 == address(0) ? V3_QUOTER_BSC : quoterV3; }

    function _soloV2(address[] calldata ruta) internal pure returns (Rutas memory r) { r.v2 = ruta; r.v3 = new bytes[](0); }

    /** Extremos (primer y ultimo token) de un path V3; revierte si el formato no es token(20)+k*(fee3+token20). */
    function _extremosV3(bytes memory p) internal pure returns (address a, address b) {
        uint256 n = p.length;
        if (n < 43 || (n - 20) % 23 != 0 || n > 20 + 23 * 3) revert Ruta();
        assembly {
            a := shr(96, mload(add(p, 32)))
            b := shr(96, mload(add(add(p, 32), sub(n, 20))))
        }
    }

    /** Cotiza TODAS las rutas candidatas y devuelve la mejor salida y por donde (2 = V2, 3 = V3, 0 = ninguna).
        Lectura por eth_call desde el front/keeper; dentro de una tx la usa el propio swap. NO es view porque
        el QuoterV2 de V3 simula el swap (revert-and-catch) y Solidity no lo deja declarar view. */
    function _mejor(uint256 amountIn, address from, address to, Rutas memory r) internal returns (uint256 mejorOut, uint8 venue) {
        (mejorOut, venue, ) = _mejorIdx(amountIn, from, to, r);
    }
    function _mejorIdx(uint256 amountIn, address from, address to, Rutas memory r) internal returns (uint256 mejorOut, uint8 venue, uint256 idxV3) {
        if (amountIn == 0) return (0, VENUE_NINGUNO, 0);
        if (r.v2.length >= 2) {
            if (r.v2.length > 4 || r.v2[0] != from || r.v2[r.v2.length - 1] != to) revert Ruta();
            try IRouterV2(router).getAmountsOut(amountIn, r.v2) returns (uint256[] memory a) {
                uint256 o = a[a.length - 1];
                if (o > mejorOut) { mejorOut = o; venue = VENUE_V2; }
            } catch {}
        }
        if (!v3Apagado && r.v3.length > 0) {
            if (r.v3.length > 2) revert Ruta();
            address q = _qV3();
            for (uint256 i = 0; i < r.v3.length; i++) {
                if (r.v3[i].length == 0) continue;
                (address a0, address a1) = _extremosV3(r.v3[i]);
                if (a0 != from || a1 != to) revert Ruta();
                try IQuoterV3(q).quoteExactInput{gas: 600000}(r.v3[i], amountIn) returns (uint256 o, uint160[] memory, uint32[] memory, uint256) {
                    if (o > mejorOut) { mejorOut = o; venue = VENUE_V3; idxV3 = i; }
                } catch {}
            }
        }
    }

    /** Para el front/keeper (eth_call): mejor salida y por donde. */
    function cotizarMejor(uint256 amountIn, address from, address to, Rutas calldata r) external returns (uint256 salida, uint8 venue) {
        return _mejor(amountIn, from, to, r);
    }
    /** Desplazamiento de precio (bps) de una compra de `amountIn` frente al precio marginal (1/1000 de esa
        cantidad), por la MEJOR ruta de cada tamaño. 100 = 1 %. Es lo que la interfaz muestra como aviso de
        liquidez antes de operar. Devuelve tambien la salida y el venue de la compra grande. */
    function impacto(uint256 amountIn, address from, address to, Rutas calldata r) external returns (uint256 bps, uint256 salida, uint8 venue) {
        (salida, venue) = _mejor(amountIn, from, to, r);
        uint256 chico = amountIn / 1000; if (chico == 0) chico = 1;
        (uint256 oChico, ) = _mejor(chico, from, to, r);
        if (salida == 0 || oChico == 0) return (BPS, salida, venue);                  // sin liquidez util = 100 %
        // precio grande = amountIn/salida ; precio chico = chico/oChico ; bps = (pGrande/pChico - 1) * 10000
        uint256 num = amountIn * oChico; uint256 den = salida * chico;
        bps = num > den ? (num - den) * BPS / den : 0;
    }

    /* ═══════════════════════════════════════════════════════════════════════════
       Internos de fondos
       ═══════════════════════════════════════════════════════════════════════════ */

    /** Recibe el pago del usuario (BNB o token, con approve previo si es token) y lo deja en USDT dentro del
        contrato SOLO durante esta tx. Elige V2 o V3 para la conversion. Devuelve el USDT obtenido (medido). */
    function _recibirComoUsdt(address input, uint256 pagar, Rutas memory r, uint256 minUsdt, uint256 deadline, uint256 bnbIn) internal returns (uint256) {
        uint256 antes = IERC20(usdt).balanceOf(address(this));
        if (input == address(0)) {
            if (bnbIn == 0) revert Cantidad();
            (uint256 out, uint8 venue, uint256 ix) = _mejorIdx(bnbIn, wbnb, usdt, r);
            if (venue == VENUE_V2) {
                IRouterV2(router).swapExactETHForTokensSupportingFeeOnTransferTokens{value: bnbIn}(minUsdt, r.v2, address(this), deadline);
            } else if (venue == VENUE_V3) {
                IWBNB(wbnb).deposit{value: bnbIn}();                       // V3 no acepta BNB nativo: se envuelve a WBNB
                _swapV3(wbnb, bnbIn, minUsdt, r.v3[ix], deadline);
            } else revert Ruta();
            emit SwapPor(venue, wbnb, usdt, bnbIn, out);
        } else if (input == usdt) {
            if (pagar == 0) revert Cantidad();
            IERC20(usdt).safeTransferFrom(msg.sender, address(this), pagar);
        } else {
            if (pagar == 0) revert Cantidad();
            uint256 antesIn = IERC20(input).balanceOf(address(this));
            IERC20(input).safeTransferFrom(msg.sender, address(this), pagar);
            uint256 rec = IERC20(input).balanceOf(address(this)) - antesIn;
            if (rec == 0) revert Cantidad();
            _swapToken(input, usdt, rec, minUsdt, r, deadline);
        }
        uint256 got = IERC20(usdt).balanceOf(address(this)) - antes;
        if (got < minUsdt) revert Cantidad();
        return got;
    }

    /** Swap token->token (el contrato ya tiene `amount`) por la MEJOR ruta (V2 o V3), midiendo la salida real. */
    function _swapToken(address from, address to, uint256 amount, uint256 minOut, Rutas memory r, uint256 deadline) internal returns (uint256) {
        if (amount == 0) revert Cantidad();
        (, uint8 venue, uint256 ix) = _mejorIdx(amount, from, to, r);
        uint256 antes = IERC20(to).balanceOf(address(this));
        if (venue == VENUE_V2) {
            IERC20(from).forceApprove(router, amount);
            IRouterV2(router).swapExactTokensForTokensSupportingFeeOnTransferTokens(amount, minOut, r.v2, address(this), deadline);
            IERC20(from).forceApprove(router, 0);
        } else if (venue == VENUE_V3) {
            _swapV3(from, amount, minOut, r.v3[ix], deadline);
        } else revert Ruta();
        uint256 got = IERC20(to).balanceOf(address(this)) - antes;
        if (got < minOut) revert Cantidad();
        emit SwapPor(venue, from, to, amount, got);
        return got;
    }

    /** Ejecuta un exactInput en PancakeSwap V3 con aprobacion justa y vuelta a cero. */
    function _swapV3(address from, uint256 amount, uint256 minOut, bytes memory path, uint256 deadline) internal {
        if (path.length == 0) revert Ruta();
        address rv3 = _rV3();
        IERC20(from).forceApprove(rv3, amount);
        IRouterV3(rv3).exactInput(IRouterV3.ExactInputParams({ path: path, recipient: address(this), deadline: deadline, amountIn: amount, amountOutMinimum: minOut }));
        IERC20(from).forceApprove(rv3, 0);
    }

    function _registrarPara(address user, address coin, bool esShort, uint256 qty, uint256 costo, uint256 refQty, uint256 floorOut) internal returns (uint256 id) {
        id = posiciones.length;
        posiciones.push(Pos({ user: user, coin: coin, esShort: esShort, qty: qty, costo: costo, refQty: refQty, floorOut: floorOut, t: uint40(block.timestamp), abierta: true }));
        posDe[user].push(id);
        abiertasTotal += 1; operaciones += 1;
        emit Abierta(id, user, coin, esShort, costo, qty, refQty);
    }

    function _enviarSeguro(address a, uint256 m) internal {
        if (m == 0 || a == address(0)) return;
        (bool ok,) = payable(a).call{value: m, gas: 30000}("");
        if (!ok) saldoRetirable[a] += m;
    }

    function retirar() external noReentrada {
        uint256 m = saldoRetirable[msg.sender];
        if (m == 0) revert Cantidad();
        saldoRetirable[msg.sender] = 0;
        (bool ok,) = payable(msg.sender).call{value: m}("");
        require(ok, "retiro");
        emit Retiro(msg.sender, m);
    }

    /* ═══════════ Lecturas ═══════════ */
    function posicionInfo(uint256 id) external view returns (Pos memory) { return posiciones[id]; }
    function posicionesDe(address w) external view returns (uint256[] memory) { return posDe[w]; }
    function totalPosiciones() external view returns (uint256) { return posiciones.length; }

    /* ═══════════ Owners (molde exacto de TerminalSwap) ═══════════ */
    function owners() external view returns (address[] memory) { return ownersList; }
    function addOwner(address a) external soloOwner { _addOwner(a); }
    function removeOwner(address a) external soloOwner {
        if (!esOwner[a] || a == owner1 || a == owner2) revert Params();
        esOwner[a] = false;
        for (uint256 k = 0; k < ownersList.length; k++) if (ownersList[k] == a) { ownersList[k] = ownersList[ownersList.length - 1]; ownersList.pop(); break; }
        emit OwnerCambiado(a, false);
    }
    function _addOwner(address a) internal { if (a == address(0)) revert Params(); if (!esOwner[a]) { esOwner[a] = true; ownersList.push(a); emit OwnerCambiado(a, true); } }
    function setOwner1(address a) external soloOwner { if (a == address(0)) revert Params(); owner1 = a; _addOwner(a); emit ParamCambiado("owner1", a); }
    function setOwner2(address a) external soloOwner { if (a == address(0)) revert Params(); owner2 = a; _addOwner(a); emit ParamCambiado("owner2", a); }
    function proponerOwner1(address a) external soloOwner { if (a == address(0)) revert Params(); owner1Propuesto = a; emit OwnerPropuesto(1, a); }
    function aceptarOwner1() external { if (msg.sender != owner1Propuesto) revert NoAutorizado(); owner1 = msg.sender; _addOwner(msg.sender); owner1Propuesto = address(0); emit ParamCambiado("owner1", msg.sender); }
    function proponerOwner2(address a) external soloOwner { if (a == address(0)) revert Params(); owner2Propuesto = a; emit OwnerPropuesto(2, a); }
    function aceptarOwner2() external { if (msg.sender != owner2Propuesto) revert NoAutorizado(); owner2 = msg.sender; _addOwner(msg.sender); owner2Propuesto = address(0); emit ParamCambiado("owner2", msg.sender); }

    /* ═══════════ Parametros ═══════════ */
    function setRouter(address a) external soloOwner { if (a == address(0)) revert Params(); router = a; wbnb = IRouterV2(a).WETH(); emit ParamCambiado("router", a); }
    function setUsdt(address a) external soloOwner { if (a == address(0)) revert Params(); usdt = a; emit ParamCambiado("usdt", a); }
    /** 2.0: direcciones de V3 (0 = oficiales de BSC) e interruptor. apagado=true vuelve al comportamiento 1.x (solo V2). */
    function setV3(address _routerV3, address _quoterV3, bool apagado) external soloOwner { routerV3 = _routerV3; quoterV3 = _quoterV3; v3Apagado = apagado; emit V3Config(_routerV3, _quoterV3, apagado); }
    function pausar(bool v) external soloOwner { pausado = v; emit Pausa(v); }

    /* El pago de un abrir llega como msg.value a abrir*, no por aqui. Asi nada de BNB se atasca.
       Se permite una llamada VACIA sin valor: en OpenZeppelin 4.9 upgradeToAndCall(impl, 0x) SIEMPRE hace
       un delegatecall vacio a la nueva implementacion; con la 1.x eso caia aqui y revertia (Cantidad), asi que
       el upgrade por Remix fallaba. Recibir 0 BNB no tiene ningun efecto. (OZ 5 no hace ese
       delegatecall con data vacia, pero se mantiene por compatibilidad.) */
    receive() external payable { if (msg.value > 0) revert Cantidad(); }   // 2.0: ningun BNB entra por aqui (no hay comision que convertir)

    uint256[20] private __gap;   // reserva para futuras versiones (OZ 5: las bases no ocupan slots; las variables van desde el 0)
}
