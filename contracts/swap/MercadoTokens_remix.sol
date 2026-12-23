// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

// ===== @openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol =====
// OpenZeppelin Contracts (last updated v5.0.0) (proxy/utils/Initializable.sol)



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
        // - construction: the contract is initialized at version 1 (no reininitialization) and the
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
     * @dev Returns a pointer to the storage namespace.
     */
    // solhint-disable-next-line var-name-mixedcase
    function _getInitializableStorage() private pure returns (InitializableStorage storage $) {
        assembly {
            $.slot := INITIALIZABLE_STORAGE
        }
    }
}


// ===== @openzeppelin/contracts/interfaces/draft-IERC1822.sol =====
// OpenZeppelin Contracts (last updated v5.0.0) (interfaces/draft-IERC1822.sol)



/**
 * @dev ERC1822: Universal Upgradeable Proxy Standard (UUPS) documents a method for upgradeability through a simplified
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
// OpenZeppelin Contracts (last updated v5.0.0) (proxy/beacon/IBeacon.sol)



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


// ===== ../../utils/Address.sol =====
// OpenZeppelin Contracts (last updated v5.0.0) (utils/Address.sol)



/**
 * @dev Collection of functions related to the address type
 */
library Address {
    /**
     * @dev The ETH balance of the account is not enough to perform the operation.
     */
    error AddressInsufficientBalance(address account);

    /**
     * @dev There's no code at `target` (it is not a contract).
     */
    error AddressEmptyCode(address target);

    /**
     * @dev A call to an address target failed. The target may have reverted.
     */
    error FailedInnerCall();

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
            revert AddressInsufficientBalance(address(this));
        }

        (bool success, ) = recipient.call{value: amount}("");
        if (!success) {
            revert FailedInnerCall();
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
     * {FailedInnerCall} error.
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
            revert AddressInsufficientBalance(address(this));
        }
        (bool success, bytes memory returndata) = target.call{value: value}(data);
        return verifyCallResultFromTarget(target, success, returndata);
    }

    /**
     * @dev Same as {xref-Address-functionCall-address-bytes-}[`functionCall`],
     * but performing a static call.
     */
    function functionStaticCall(address target, bytes memory data) internal view returns (bytes memory) {
        (bool success, bytes memory returndata) = target.staticcall(data);
        return verifyCallResultFromTarget(target, success, returndata);
    }

    /**
     * @dev Same as {xref-Address-functionCall-address-bytes-}[`functionCall`],
     * but performing a delegate call.
     */
    function functionDelegateCall(address target, bytes memory data) internal returns (bytes memory) {
        (bool success, bytes memory returndata) = target.delegatecall(data);
        return verifyCallResultFromTarget(target, success, returndata);
    }

    /**
     * @dev Tool to verify that a low level call to smart-contract was successful, and reverts if the target
     * was not a contract or bubbling up the revert reason (falling back to {FailedInnerCall}) in case of an
     * unsuccessful call.
     */
    function verifyCallResultFromTarget(
        address target,
        bool success,
        bytes memory returndata
    ) internal view returns (bytes memory) {
        if (!success) {
            _revert(returndata);
        } else {
            // only check if target is a contract if the call was successful and the return data is empty
            // otherwise we already know that it was a contract
            if (returndata.length == 0 && target.code.length == 0) {
                revert AddressEmptyCode(target);
            }
            return returndata;
        }
    }

    /**
     * @dev Tool to verify that a low level call was successful, and reverts if it wasn't, either by bubbling the
     * revert reason or with a default {FailedInnerCall} error.
     */
    function verifyCallResult(bool success, bytes memory returndata) internal pure returns (bytes memory) {
        if (!success) {
            _revert(returndata);
        } else {
            return returndata;
        }
    }

    /**
     * @dev Reverts with returndata if present. Otherwise reverts with {FailedInnerCall}.
     */
    function _revert(bytes memory returndata) private pure {
        // Look for revert reason and bubble it up if present
        if (returndata.length > 0) {
            // The easiest way to bubble the revert reason is using memory via assembly
            /// @solidity memory-safe-assembly
            assembly {
                let returndata_size := mload(returndata)
                revert(add(32, returndata), returndata_size)
            }
        } else {
            revert FailedInnerCall();
        }
    }
}


// ===== ../../utils/StorageSlot.sol =====
// OpenZeppelin Contracts (last updated v5.0.0) (utils/StorageSlot.sol)
// This file was procedurally generated from scripts/generate/templates/StorageSlot.js.



/**
 * @dev Library for reading and writing primitive types to specific storage slots.
 *
 * Storage slots are often used to avoid storage conflict when dealing with upgradeable contracts.
 * This library helps with reading and writing to such slots without the need for inline assembly.
 *
 * The functions in this library return Slot structs that contain a `value` member that can be used to read or write.
 *
 * Example usage to set ERC1967 implementation slot:
 * ```solidity
 * contract ERC1967 {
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
        /// @solidity memory-safe-assembly
        assembly {
            r.slot := slot
        }
    }

    /**
     * @dev Returns an `BooleanSlot` with member `value` located at `slot`.
     */
    function getBooleanSlot(bytes32 slot) internal pure returns (BooleanSlot storage r) {
        /// @solidity memory-safe-assembly
        assembly {
            r.slot := slot
        }
    }

    /**
     * @dev Returns an `Bytes32Slot` with member `value` located at `slot`.
     */
    function getBytes32Slot(bytes32 slot) internal pure returns (Bytes32Slot storage r) {
        /// @solidity memory-safe-assembly
        assembly {
            r.slot := slot
        }
    }

    /**
     * @dev Returns an `Uint256Slot` with member `value` located at `slot`.
     */
    function getUint256Slot(bytes32 slot) internal pure returns (Uint256Slot storage r) {
        /// @solidity memory-safe-assembly
        assembly {
            r.slot := slot
        }
    }

    /**
     * @dev Returns an `StringSlot` with member `value` located at `slot`.
     */
    function getStringSlot(bytes32 slot) internal pure returns (StringSlot storage r) {
        /// @solidity memory-safe-assembly
        assembly {
            r.slot := slot
        }
    }

    /**
     * @dev Returns an `StringSlot` representation of the string storage pointer `store`.
     */
    function getStringSlot(string storage store) internal pure returns (StringSlot storage r) {
        /// @solidity memory-safe-assembly
        assembly {
            r.slot := store.slot
        }
    }

    /**
     * @dev Returns an `BytesSlot` with member `value` located at `slot`.
     */
    function getBytesSlot(bytes32 slot) internal pure returns (BytesSlot storage r) {
        /// @solidity memory-safe-assembly
        assembly {
            r.slot := slot
        }
    }

    /**
     * @dev Returns an `BytesSlot` representation of the bytes storage pointer `store`.
     */
    function getBytesSlot(bytes storage store) internal pure returns (BytesSlot storage r) {
        /// @solidity memory-safe-assembly
        assembly {
            r.slot := store.slot
        }
    }
}


// ===== @openzeppelin/contracts/proxy/ERC1967/ERC1967Utils.sol =====
// OpenZeppelin Contracts (last updated v5.0.0) (proxy/ERC1967/ERC1967Utils.sol)






/**
 * @dev This abstract contract provides getters and event emitting update functions for
 * https://eips.ethereum.org/EIPS/eip-1967[EIP1967] slots.
 */
library ERC1967Utils {
    // We re-declare ERC-1967 events here because they can't be used directly from IERC1967.
    // This will be fixed in Solidity 0.8.21. At that point we should remove these events.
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
     * @dev Stores a new address in the EIP1967 implementation slot.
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
        emit Upgraded(newImplementation);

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
     * TIP: To get this value clients can read directly from the storage slot shown below (specified by EIP1967) using
     * the https://eth.wiki/json-rpc/API#eth_getstorageat[`eth_getStorageAt`] RPC call.
     * `0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103`
     */
    function getAdmin() internal view returns (address) {
        return StorageSlot.getAddressSlot(ADMIN_SLOT).value;
    }

    /**
     * @dev Stores a new address in the EIP1967 admin slot.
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
        emit AdminChanged(getAdmin(), newAdmin);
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
     * @dev Stores a new beacon in the EIP1967 beacon slot.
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
        emit BeaconUpgraded(newBeacon);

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


// ===== @openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol =====
// OpenZeppelin Contracts (last updated v5.0.0) (proxy/utils/UUPSUpgradeable.sol)






/**
 * @dev An upgradeability mechanism designed for UUPS proxies. The functions included here can perform an upgrade of an
 * {ERC1967Proxy}, when this contract is set as the implementation behind such a proxy.
 *
 * A security mechanism ensures that an upgrade does not turn off upgradeability accidentally, although this risk is
 * reinstated if the upgrade retains upgradeability but removes the security mechanism, e.g. by replacing
 * `UUPSUpgradeable` with a custom implementation of upgrades.
 *
 * The {_authorizeUpgrade} function must be overridden to include access restriction to the upgrade mechanism.
 */
abstract contract UUPSUpgradeable is Initializable, IERC1822Proxiable {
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
     * a proxy contract with an implementation (as defined in ERC1967) pointing to self. This should only be the case
     * for UUPS and transparent proxies that are using the current contract as their implementation. Execution of a
     * function through ERC1167 minimal proxies (clones) would not normally pass this test, but is not guaranteed to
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

    function __UUPSUpgradeable_init() internal onlyInitializing {
    }

    function __UUPSUpgradeable_init_unchained() internal onlyInitializing {
    }
    /**
     * @dev Implementation of the ERC1822 {proxiableUUID} function. This returns the storage slot used by the
     * implementation. It is used to validate the implementation's compatibility when performing an upgrade.
     *
     * IMPORTANT: A proxy pointing at a proxiable contract should not be considered proxiable itself, because this risks
     * bricking a proxy that upgrades to it, by delegating to itself until out of gas. Thus it is critical that this
     * function revert if invoked through a proxy. This is guaranteed by the `notDelegated` modifier.
     */
    function proxiableUUID() external view virtual notDelegated returns (bytes32) {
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
     * context is not of a proxy with an ERC1967-compliant implementation pointing to self.
     * See {_onlyProxy}.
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
     * is expected to be the implementation slot in ERC1967.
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


// ===== contracts/swap/MercadoTokens.sol =====
/*═══════════════════════════════════════════════════════════════════════
  MercadoTokens — Listado libre de tokens (sin liquidez) para vender en el swap.
  ═══════════════════════════════════════════════════════════════════════
  · v2.1 (dic 2026): el owner YA NO puede tocar fondos de usuarios. `rescatar*`
    solo mueve el SOBRANTE (lo que no pertenece a ningún listado), calculado
    on chain con `deudaBNB` y `enVentaPorToken`.
  · Cualquiera lista SU token: paga $25 en BNB, envía los tokens al contrato,
    pone precio y elige recibir en BNB o USDT. Nombre, símbolo y contrato son
    obligatorios (sirven de búsqueda).
  · Los compradores pagan (BNB o USDT según el listado) y reciben los tokens.
    El pago se acumula a nombre del vendedor dentro del contrato.
  · El vendedor retira cuando quiere: GANANCIAS (con 5% de comisión, repartida
    1% staking / 2% owner1 / 2% owner2) y TOKENS sobrantes (sin comisión).
  · Ganancia no retirada en 2 AÑOS pasa al staking (recompensa a los stakers).
    Los tokens NO caducan: siempre son del vendedor.
  · Estos tokens NO se operan en futuros ni spot: solo se intercambian aquí.
    El usuario es responsable; la plataforma no los respalda.
  · UUPS. Multi-owner vía Tarifas. No custodia el capital de trading de nadie:
    solo retiene lo que cada vendedor depositó a la venta y sus ganancias.
═══════════════════════════════════════════════════════════════════════*/



interface IERC20M {
    function balanceOf(address) external view returns (uint256);
    function transfer(address,uint256) external returns (bool);
    function transferFrom(address,address,uint256) external returns (bool);
    function decimals() external view returns (uint8);
}
interface IWBNBM { function deposit() external payable; }
interface IStakingM { function depositarRecompensa(address,uint256,uint16) external; }
interface ITarifasM { function esAdmin(address) external view returns (bool); }
interface IOraculoM { function precioUSD(address) external view returns (uint256); }
interface IContabilidad { function reportar(address wallet, bytes32 servicio, uint256 generadoUSD, uint256 aStakingUSD, uint256 aOwnersUSD) external; function tocarWallet(address wallet) external; }
interface IFactoryM { function getPair(address,address) external view returns (address); }
interface IPairM { function getReserves() external view returns (uint112,uint112,uint32); function token0() external view returns (address); }
interface IERC20Dec { function decimals() external view returns (uint8); }

library SafeM {
    function _c(address t, bytes memory d) private { (bool ok, bytes memory r)=t.call(d); require(ok && (r.length==0||abi.decode(r,(bool))), "erc20"); }
    function sTransfer(address t,address to,uint256 v) internal { _c(t,abi.encodeWithSelector(IERC20M.transfer.selector,to,v)); }
    function sFrom(address t,address f,address to,uint256 v) internal { _c(t,abi.encodeWithSelector(IERC20M.transferFrom.selector,f,to,v)); }
}

contract MercadoTokens is Initializable, UUPSUpgradeable {
    using SafeM for address;

    address public constant WBNB = 0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c;
    address public constant USDT_TK = 0x55d398326f99059fF775485246999027B3197955;
    address public constant FACTORY = 0xcA143Ce32Fe78f1f7019d7d551a6402fC5350c73; // PancakeSwap V2
    uint256 public constant BPS  = 10000;
    uint256 public constant DOS_ANuOS = 730 days;
    uint256 public constant CANDADO = 30 days;   // el vendedor no retira ganancias hasta 30 días tras listar

    address public owner;
    address public ownerPendiente;
    address public owner2;
    address public tarifas;
    address public staking;
    address public oraculo;
    uint256 public costoListadoUSD;   // 1200 = $12.00 (2 decimales)
    uint256 public comisionRetiroBps; // 300 = 3%
    bool    public pausado;
    uint256 private _lock;

    struct Listado {
        address vendedor;
        address token;        // contrato del token a la venta
        string  nombre;       // obligatorio (búsqueda)
        string  simbolo;      // obligatorio (búsqueda)
        string  logo;         // URL del logo (Firebase); opcional
        uint256 precio;       // precio por 1 token, en wei de BNB
        uint256 enVenta;      // tokens que quedan a la venta (en unidades del token)
        uint256 ganancia;     // ganancia acumulada del vendedor (en la moneda de pago)
        uint64  creado;
        uint64  ultimoRetiro; // para la regla de 2 años
        bool    activo;
    }

    // id incremental por listado
    uint256 public totalListados;
    mapping(uint256 => Listado) public listados;
    mapping(address => uint256[]) public listadosDe;      // listados por vendedor
    mapping(address => uint256[]) public listadosPorToken; // listados por contrato de token

    function _esAdmin(address a) internal view returns (bool) {
        return a == owner || a == owner2 || (tarifas != address(0) && ITarifasM(tarifas).esAdmin(a));
    }
    modifier soloOwner() { require(_esAdmin(msg.sender), "no owner"); _; }
    modifier noReentrada() { require(_lock==1); _lock=2; _; _lock=1; }

    event Listado_(uint256 indexed id, address indexed vendedor, address indexed token, string nombre, string simbolo, uint256 precio);
    event Comprado(uint256 indexed id, address indexed comprador, uint256 cantidadToken, uint256 pagado);
    event Devuelto(uint256 indexed id, address indexed comprador, uint256 cantidadToken, uint256 bnbDevuelto);
    event GananciaRetirada(uint256 indexed id, address indexed vendedor, uint256 bruto, uint256 comision, uint256 neto);
    event TokensRetirados(uint256 indexed id, address indexed vendedor, uint256 cantidad);
    event GananciaAlStaking(uint256 indexed id, uint256 monto);
    event ListadoCerrado(uint256 indexed id);
    event Param(string que, address v);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() { _disableInitializers(); }

    function initialize(address _tarifas, address _staking, address _oraculo, address _owner2) public initializer {
        owner = msg.sender; owner2 = _owner2;
        tarifas=_tarifas; staking=_staking; oraculo=_oraculo;
        costoListadoUSD = 2500;      // $25
        comisionRetiroBps = 500;     // 5%
        maxLiquidezUSD = 250000e18;  // $250k: por encima, no se puede listar
        _lock = 1;
    }
    function _authorizeUpgrade(address) internal override soloOwner {}

    /* ─────────── Precio del listado en BNB (desde el oráculo) ─────────── */
    function costoListadoBNB() public view returns (uint256) {
        if (oraculo == address(0)) return 0;
        uint256 pBNB = IOraculoM(oraculo).precioUSD(address(0)); // USD por 1 BNB (18 dec)
        if (pBNB == 0) return 0;
        return (costoListadoUSD * 1e18 * 1e18) / (100 * pBNB);
    }


    /* Liquidez REAL del token en PancakeSwap (la mayor entre su par con WBNB y con USDT),
       valorada en USD (18 dec). Se usa para bloquear monedas ya establecidas. */
    function liquidezUSD(address token) public view returns (uint256) {
        uint256 lWbnb = _liqPar(token, WBNB, true);
        uint256 lUsdt = _liqPar(token, USDT_TK, false);
        return lWbnb >= lUsdt ? lWbnb : lUsdt;
    }
    /* Liquidez de un par (token/ref). refEsBNB=true → la reserva ref se valora con el
       precio de BNB del oráculo; false → ref es USDT ($1). Devuelve el valor en USD de
       la reserva del lado 'ref' (que representa la mitad del pool), 18 dec. */
    function _liqPar(address token, address ref, bool refEsBNB) internal view returns (uint256) {
        address par = IFactoryM(FACTORY).getPair(token, ref);
        if (par == address(0)) return 0;
        (uint112 r0, uint112 r1,) = IPairM(par).getReserves();
        address t0 = IPairM(par).token0();
        uint256 reservaRef = (t0 == ref) ? uint256(r0) : uint256(r1);
        if (reservaRef == 0) return 0;
        if (refEsBNB) {
            uint256 pBNB = 0;
            try IOraculoM(oraculo).precioUSD(address(0)) returns (uint256 p) { pBNB = p; } catch {}
            if (pBNB == 0) return 0;
            // reservaRef está en wei de WBNB (18 dec). USD = reservaRef * pBNB / 1e18. Es media pool → x2.
            return (reservaRef * pBNB / 1e18) * 2;
        } else {
            // USDT tiene 18 dec en BSC y vale $1. Media pool → x2.
            return reservaRef * 2;
        }
    }

    /* ─────────── Listar un token ─────────── */
    /** El vendedor paga $12 en BNB (msg.value), envía `cantidad` de su token
        (debe haber hecho approve antes), y define nombre/símbolo/precio/moneda. */
    struct ListarIn {
        address token; string nombre; string simbolo; string logo;
        uint256 cantidad; uint256 precio;
    }
    function listar(ListarIn calldata p) external payable noReentrada returns (uint256 id) {
        require(!pausado, "pausado");
        require(p.token != address(0) && p.cantidad > 0 && p.precio > 0, "datos");
        require(bytes(p.nombre).length > 0 && bytes(p.simbolo).length > 0, "nombre/simbolo");
        require(!prohibido[p.token], "token no permitido");
        // Filtro de liquidez: si el token está establecido (mucha liquidez) y NO es un
        // permitido especial, se bloquea. Los permitidos (USDT.z) sí pasan.
        if (!permitidoConLiquidez[p.token]) {
            require(liquidezUSD(p.token) <= maxLiquidezUSD, "token con demasiada liquidez");
        }
        uint256 recibido = _cobrarYTraer(p.token, p.cantidad);
        id = ++totalListados;
        Listado storage L = listados[id];
        // Nombre/símbolo ANCLADO para tokens especiales (ej. USDT.z): no se puede falsear.
        string memory nom = p.nombre;
        string memory sim = p.simbolo;
        if (bytes(nombreAnclado[p.token]).length > 0) nom = nombreAnclado[p.token];
        if (bytes(simboloAnclado[p.token]).length > 0) sim = simboloAnclado[p.token];
        L.vendedor = msg.sender; L.token = p.token; L.nombre = nom; L.simbolo = sim; L.logo = p.logo;
        L.precio = p.precio; L.enVenta = recibido;
        enVentaPorToken[p.token] += recibido;
        L.creado = uint64(block.timestamp); L.ultimoRetiro = uint64(block.timestamp); L.activo = true;
        listadosDe[msg.sender].push(id);
        listadosPorToken[p.token].push(id);
        emit Listado_(id, msg.sender, p.token, nom, sim, p.precio);
        // Reportar a Contabilidad: el listado generó costoListadoUSD (si no es admin, que paga).
        { uint256 gen = _esAdmin(msg.sender) ? 0 : costoListadoUSD * 1e16; // USD 2dec → 18dec
          _reportar(msg.sender, gen, gen/5, gen - gen/5); }
    }
    /** Cobra el listado en BNB, trae los tokens del vendedor, devuelve lo recibido. */
    function _cobrarYTraer(address token, uint256 cantidad) internal returns (uint256 recibido) {
        // Los owner/admin listan GRATIS (no pagan los $25). El resto sí paga.
        if (!_esAdmin(msg.sender)) {
            uint256 costo = costoListadoBNB();
            require(costo > 0 && msg.value >= costo, "paga el listado en BNB");
            _repartirBNB(costo);
            if (msg.value > costo) { (bool ok,)=payable(msg.sender).call{value: msg.value - costo}(""); require(ok); }
        } else {
            // si un admin envió BNB por error, se lo devolvemos
            if (msg.value > 0) { (bool ok,)=payable(msg.sender).call{value: msg.value}(""); require(ok); }
        }
        uint256 antes = IERC20M(token).balanceOf(address(this));
        token.sFrom(msg.sender, address(this), cantidad);
        recibido = IERC20M(token).balanceOf(address(this)) - antes;
        require(recibido > 0, "sin tokens");
    }

    /* ─────────── Comprar tokens de un listado ─────────── */
    /** `cantidadToken` = cuántos tokens quiere comprar. Paga precio*cantidad en
        la moneda del listado (BNB por msg.value, o USDT por transferFrom). */
    function comprar(uint256 id, uint256 cantidadToken) external payable noReentrada {
        require(!pausado, "pausado");
        Listado storage L = listados[id];
        require(L.activo, "inactivo");
        require(cantidadToken > 0 && cantidadToken <= L.enVenta, "cantidad");
        uint8 dt = _dec(L.token);
        uint256 coste = (L.precio * cantidadToken) / (10 ** dt);
        require(coste > 0, "coste 0");
        require(msg.value >= coste, "BNB insuficiente");
        if (msg.value > coste) { (bool ok,)=payable(msg.sender).call{value: msg.value - coste}(""); require(ok); }
        L.ganancia += coste; deudaBNB += coste;
        L.enVenta -= cantidadToken; enVentaPorToken[L.token] -= cantidadToken;
        pagadoPor[id][msg.sender] += coste;
        compradoPor[id][msg.sender] += cantidadToken;
        L.token.sTransfer(msg.sender, cantidadToken);
        emit Comprado(id, msg.sender, cantidadToken, coste);
        // Reportar la compra: marca la wallet del comprador como usuario activo (volumen movido).
        { if (contabilidad != address(0)) { try IContabilidad(contabilidad).tocarWallet(msg.sender) {} catch {} } }
    }

    /* ─────────── Seguridad 1: el comprador puede DEVOLVER lo que compró ───────────
       Solo la wallet que compró puede devolver, y solo hasta la cantidad que
       compró. Recupera EXACTAMENTE el BNB que pagó (proporcional a lo que devuelve).
       El vendedor recupera sus tokens de vuelta al inventario. */
    function devolver(uint256 id, uint256 cantidadToken) external noReentrada {
        Listado storage L = listados[id];
        require(cantidadToken > 0, "cantidad");
        uint256 comprado = compradoPor[id][msg.sender];
        require(comprado >= cantidadToken, "no compraste tanto");
        // Traer los tokens PRIMERO y medir lo REALMENTE recibido (soporta fee-on-transfer).
        uint256 antes = IERC20M(L.token).balanceOf(address(this));
        L.token.sFrom(msg.sender, address(this), cantidadToken);
        uint256 recibido = IERC20M(L.token).balanceOf(address(this)) - antes;
        require(recibido > 0 && recibido <= comprado, "sin tokens");
        // El BNB a devolver se calcula sobre lo REALMENTE recibido (no sobre cantidadToken).
        uint256 pagado = pagadoPor[id][msg.sender];
        uint256 aDevolver = (pagado * recibido) / comprado;
        require(aDevolver > 0 && aDevolver <= L.ganancia, "sin fondos para devolver");
        // actualizar contadores con lo recibido
        compradoPor[id][msg.sender] = comprado - recibido;
        pagadoPor[id][msg.sender] = pagado - aDevolver;
        L.ganancia -= aDevolver; deudaBNB -= aDevolver;
        L.enVenta += recibido; enVentaPorToken[L.token] += recibido;   // vuelve al inventario del vendedor
        // pagar el BNB de vuelta al comprador
        (bool ok,)=payable(msg.sender).call{value: aDevolver}(""); require(ok);
        emit Devuelto(id, msg.sender, recibido, aDevolver);
    }


    /* ─────────── Retirar ganancias (3% comisión) ─────────── */
    function retirarGanancia(uint256 id) external noReentrada {
        Listado storage L = listados[id];
        require(L.vendedor == msg.sender, "no vendedor");
        require(block.timestamp >= uint256(L.creado) + CANDADO, "fondos bloqueados 30 dias");
        uint256 bruto = L.ganancia;
        require(bruto > 0, "sin ganancia");
        L.ganancia = 0; deudaBNB -= bruto;
        L.ultimoRetiro = uint64(block.timestamp);
        uint256 com = (bruto * comisionRetiroBps) / BPS;
        uint256 neto = bruto - com;
        _repartirComision(com);
        (bool ok,)=payable(msg.sender).call{value: neto}(""); require(ok);
        emit GananciaRetirada(id, msg.sender, bruto, com, neto);
    }

    /* ─────────── Retirar tokens sobrantes (sin comisión) ─────────── */
    function retirarTokens(uint256 id, uint256 cantidad) external noReentrada {
        Listado storage L = listados[id];
        require(L.vendedor == msg.sender, "no vendedor");
        require(cantidad > 0 && cantidad <= L.enVenta, "cantidad");
        L.enVenta -= cantidad; enVentaPorToken[L.token] -= cantidad;
        L.token.sTransfer(msg.sender, cantidad);
        if (L.enVenta == 0 && L.ganancia == 0) { L.activo = false; emit ListadoCerrado(id); }
        emit TokensRetirados(id, msg.sender, cantidad);
    }

    /* ─────────── Cerrar un listado ya vacío (0 tokens y 0 ganancia) ─────────── */
    function cerrar(uint256 id) external {
        Listado storage L = listados[id];
        require(L.vendedor == msg.sender, "no vendedor");
        require(L.activo && L.enVenta == 0 && L.ganancia == 0, "aun tiene tokens o ganancia");
        L.activo = false; emit ListadoCerrado(id);
    }

    /* ─────────── Reponer tokens a un listado existente (sin pagar de nuevo) ─────────── */
    function reponer(uint256 id, uint256 cantidad) external noReentrada {
        Listado storage L = listados[id];
        require(L.vendedor == msg.sender, "no vendedor");
        require(L.activo && cantidad > 0, "datos");
        uint256 antes = IERC20M(L.token).balanceOf(address(this));
        L.token.sFrom(msg.sender, address(this), cantidad);
        uint256 recibido = IERC20M(L.token).balanceOf(address(this)) - antes;
        L.enVenta += recibido; enVentaPorToken[L.token] += recibido;
    }

    /* ─────────── Cambiar precio / logo del listado ─────────── */
    function setPrecio(uint256 id, uint256 precio) external { Listado storage L=listados[id]; require(L.vendedor==msg.sender,"no vendedor"); require(precio>0,"precio"); L.precio=precio; }
    function setLogo(uint256 id, string calldata logo) external { Listado storage L=listados[id]; require(L.vendedor==msg.sender,"no vendedor"); L.logo=logo; }

    /* ─────────── Regla de 2 años: cualquiera puede barrer ganancias viejas al staking ─────────── */
    /** Si el vendedor no retira su ganancia en 2 años, pasa al staking. Los
        tokens NO se tocan (siempre son suyos). Lo puede disparar cualquiera. */
    function barrerGananciaVieja(uint256 id) external noReentrada {
        Listado storage L = listados[id];
        require(L.ganancia > 0, "sin ganancia");
        require(block.timestamp >= uint256(L.ultimoRetiro) + DOS_ANuOS, "aun no");
        require(staking != address(0), "sin staking");
        uint256 monto = L.ganancia; L.ganancia = 0; deudaBNB -= monto; L.ultimoRetiro = uint64(block.timestamp);
        // la ganancia vieja va al staking (envuelta a WBNB) como recompensa
        IWBNBM(WBNB).deposit{value: monto}(); _depositarStaking(WBNB, monto);
        emit GananciaAlStaking(id, monto);
    }

    /* ─────────── Búsqueda / lecturas (para el frontend) ─────────── */
    function listadosDeVendedor(address v) external view returns (uint256[] memory) { return listadosDe[v]; }
    function listadosDeToken(address t) external view returns (uint256[] memory) { return listadosPorToken[t]; }
    function ver(uint256 id) external view returns (Listado memory) { return listados[id]; }
    /** Página de listados activos (para explorar). desde/hasta por id. */
    function pagina(uint256 desde, uint256 hasta) external view returns (Listado[] memory arr) {
        if (hasta > totalListados) hasta = totalListados;
        if (desde < 1) desde = 1;
        uint256 n = hasta >= desde ? (hasta - desde + 1) : 0;
        arr = new Listado[](n);
        for (uint256 i = 0; i < n; i++) arr[i] = listados[desde + i];
    }


    /** Segundos que faltan para que el vendedor pueda retirar ganancias (0 = ya puede). */
    function faltaCandado(uint256 id) external view returns (uint256) {
        uint256 fin = uint256(listados[id].creado) + CANDADO;
        return block.timestamp >= fin ? 0 : fin - block.timestamp;
    }

    /* ── Reporta actividad a la Contabilidad (nunca rompe el flujo principal) ── */
    function _reportar(address wallet, uint256 generadoUSD, uint256 aStakingUSD, uint256 aOwnersUSD) internal {
        if (contabilidad == address(0)) return;
        try IContabilidad(contabilidad).reportar(wallet, keccak256("mercadotokens"), generadoUSD, aStakingUSD, aOwnersUSD) {} catch {}
    }

    /* ─────────── Internas de pago/comisión ─────────── */
    function _dec(address token) internal view returns (uint8) { try IERC20M(token).decimals() returns (uint8 d) { return d; } catch { return 18; } }
    function _pagar(address a, uint256 monto) internal {
        if (monto == 0) return;
        (bool ok,)=payable(a).call{value: monto}(""); require(ok);
    }
    function _repartirBNB(uint256 monto) internal {
        // el $25 del listado: 1/5 staking (=$5), resto 50/50 a los dos owners ($10 c/u)
        uint256 aStaking = monto / 5;
        uint256 resto = monto - aStaking;
        if (aStaking > 0 && staking != address(0)) { IWBNBM(WBNB).deposit{value: aStaking}(); _depositarStaking(WBNB, aStaking); }
        else resto = monto;
        uint256 mitad = resto / 2;
        if (mitad > 0) { (bool o1,)=payable(owner).call{value: mitad}(""); require(o1); }
        uint256 r = resto - mitad;
        address d2 = owner2 == address(0) ? owner : owner2;
        if (r > 0) { (bool o2,)=payable(d2).call{value: r}(""); require(o2); }
    }
    function _repartirComision(uint256 com) internal {
        if (com == 0) return;
        // 5%: 1% staking, 2% owner1, 2% owner2 → del total: 1/5 staking, 2/5 y 2/5.
        uint256 aStaking = com / 5;
        uint256 rest = com - aStaking;
        uint256 aOwner1 = rest / 2;
        uint256 aOwner2 = rest - aOwner1;
        if (aStaking > 0 && staking != address(0)) { IWBNBM(WBNB).deposit{value: aStaking}(); _depositarStaking(WBNB, aStaking); }
        else { aOwner1 += aStaking; }
        _pagar(owner, aOwner1);
        _pagar(owner2 == address(0) ? owner : owner2, aOwner2);
    }
    function _depositarStaking(address token, uint256 monto) internal {
        // aprobar y depositar como recompensa (bpsAStakers=10000). Si falla, no revierte el flujo.
        // approve + depositarRecompensa
        (bool ok1,) = token.call(abi.encodeWithSignature("approve(address,uint256)", staking, monto));
        ok1;
        (bool ok2,) = staking.call(abi.encodeWithSignature("depositarRecompensa(address,uint256,uint16)", token, monto, uint16(10000)));
        ok2;
    }

    /* ─────────── Owner (panel) ─────────── */
    function setOwner2(address a) external soloOwner { owner2 = a; emit Param("owner2", a); }
    function setStaking(address a) external soloOwner { staking = a; emit Param("staking", a); }
    function setOraculo(address a) external soloOwner { oraculo = a; emit Param("oraculo", a); }
    function setCostoListado(uint256 usd2dec) external soloOwner { require(usd2dec <= 10000, "max $100"); costoListadoUSD = usd2dec; }
    function setComisionRetiro(uint256 bps) external soloOwner { require(bps <= 1000, "max 10%"); comisionRetiroBps = bps; }
    function setPausado(bool p) external soloOwner { pausado = p; }
    function setContabilidad(address a) external soloOwner { contabilidad = a; }
    /* Marca/desmarca un token como prohibido de listar (monedas conocidas). */
    function setProhibido(address token, bool v) external soloOwner { prohibido[token] = v; }
    function setProhibidos(address[] calldata toks, bool v) external soloOwner { for (uint256 i=0;i<toks.length;i++) prohibido[toks[i]] = v; }
    function setMaxLiquidez(uint256 usd18) external soloOwner { maxLiquidezUSD = usd18; }
    /* Permite un token aunque tenga liquidez, y ancla su nombre/símbolo (anti-fraude). */
    function permitirConLiquidez(address token, bool v, string calldata nombre, string calldata simbolo) external soloOwner {
        permitidoConLiquidez[token] = v;
        nombreAnclado[token] = nombre;
        simboloAnclado[token] = simbolo;
    }

    /* Cambio de owner en dos pasos (el nuevo debe aceptar). */
    function transferirOwner(address n) external soloOwner { require(n != address(0)); ownerPendiente = n; emit Param("ownerPendiente", n); }
    function aceptarOwner() external { require(msg.sender == ownerPendiente); owner = ownerPendiente; ownerPendiente = address(0); emit Param("owner", owner); }

    /* Rescate v2.1: SOLO el sobrante que no pertenece a nadie (BNB o tokens enviados
       por error). Lo que es de los usuarios está contabilizado en `deudaBNB` (ganancias
       pendientes) y `enVentaPorToken` (tokens a la venta) y el contrato se niega a tocarlo. */
    function sobranteBNB() public view returns (uint256) { uint256 b = address(this).balance; return b > deudaBNB ? b - deudaBNB : 0; }
    function sobranteToken(address token) public view returns (uint256) { uint256 b = IERC20M(token).balanceOf(address(this)); uint256 d = enVentaPorToken[token]; return b > d ? b - d : 0; }
    function rescatarBNB(address para, uint256 monto) external soloOwner noReentrada { require(para != address(0)); require(monto <= sobranteBNB(), "fondos de usuarios"); (bool ok,)=payable(para).call{value: monto}(""); require(ok); }
    function rescatarToken(address token, address para, uint256 monto) external soloOwner noReentrada { require(para != address(0)); require(monto <= sobranteToken(token), "tokens de usuarios"); token.sTransfer(para, monto); }

    /* Migración a v2.1: suma lo que ya es de los usuarios en los listados existentes
       para que los contadores arranquen correctos. Se ejecuta UNA vez (reinitializer). */
    function initializeV2() external reinitializer(2) soloOwner {
        uint256 d = 0;
        for (uint256 i = 1; i <= totalListados; i++) {
            Listado storage L = listados[i];
            d += L.ganancia;
            enVentaPorToken[L.token] += L.enVenta;
        }
        deudaBNB = d;
    }

    receive() external payable {}
    // Seguridad (añadidos AL FINAL para no romper el storage en el upgrade):
    mapping(uint256 => mapping(address => uint256)) public pagadoPor;   // BNB pagado por wallet en el listado
    mapping(uint256 => mapping(address => uint256)) public compradoPor; // tokens comprados por wallet en el listado
    // Tokens PROHIBIDOS de listar manualmente (por si acaso). Anti-estafa.
    mapping(address => bool) public prohibido;
    // Límite de liquidez: si un token supera esto en PancakeSwap, NO se puede listar.
    uint256 public maxLiquidezUSD;   // en USD con 18 decimales (250000e18 = $250k)
    // Tokens PERMITIDOS aunque tengan liquidez (excepciones), con nombre/símbolo ANCLADO.
    mapping(address => bool)   public permitidoConLiquidez;
    mapping(address => string) public nombreAnclado;   // nombre forzado (ej. "USDT.z")
    mapping(address => string) public simboloAnclado;  // símbolo forzado (ej. "USDT.z")
    address public contabilidad;   // el "contable" central (reporta actividad). 0 = desactivado. (AL FINAL: no rompe storage)
    // v2.1 (AL FINAL): lo que pertenece a los usuarios. El owner no puede tocarlo.
    uint256 public deudaBNB;                          // suma de todas las ganancias pendientes de los vendedores (wei)
    mapping(address => uint256) public enVentaPorToken; // tokens a la venta por contrato de token
    uint256[29] private __gap;
}
