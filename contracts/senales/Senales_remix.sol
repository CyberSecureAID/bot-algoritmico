// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

// ===== @openzeppelin/contracts-upgradeable@5.0.2/proxy/utils/Initializable.sol =====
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


// ===== @openzeppelin/contracts-upgradeable@5.0.2/proxy/utils/UUPSUpgradeable.sol =====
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


// ===== @openzeppelin/contracts-upgradeable@5.0.2/utils/ReentrancyGuardUpgradeable.sol =====
// OpenZeppelin Contracts (last updated v5.0.0) (utils/ReentrancyGuard.sol)



/**
 * @dev Contract module that helps prevent reentrant calls to a function.
 *
 * Inheriting from `ReentrancyGuard` will make the {nonReentrant} modifier
 * available, which can be applied to functions to make sure there are no nested
 * (reentrant) calls to them.
 *
 * Note that because there is a single `nonReentrant` guard, functions marked as
 * `nonReentrant` may not call one another. This can be worked around by making
 * those functions `private`, and then adding `external` `nonReentrant` entry
 * points to them.
 *
 * TIP: If you would like to learn more about reentrancy and alternative ways
 * to protect against it, check out our blog post
 * https://blog.openzeppelin.com/reentrancy-after-istanbul/[Reentrancy After Istanbul].
 */
abstract contract ReentrancyGuardUpgradeable is Initializable {
    // Booleans are more expensive than uint256 or any type that takes up a full
    // word because each write operation emits an extra SLOAD to first read the
    // slot's contents, replace the bits taken up by the boolean, and then write
    // back. This is the compiler's defense against contract upgrades and
    // pointer aliasing, and it cannot be disabled.

    // The values being non-zero value makes deployment a bit more expensive,
    // but in exchange the refund on every call to nonReentrant will be lower in
    // amount. Since refunds are capped to a percentage of the total
    // transaction's gas, it is best to keep them low in cases like this one, to
    // increase the likelihood of the full refund coming into effect.
    uint256 private constant NOT_ENTERED = 1;
    uint256 private constant ENTERED = 2;

    /// @custom:storage-location erc7201:openzeppelin.storage.ReentrancyGuard
    struct ReentrancyGuardStorage {
        uint256 _status;
    }

    // keccak256(abi.encode(uint256(keccak256("openzeppelin.storage.ReentrancyGuard")) - 1)) & ~bytes32(uint256(0xff))
    bytes32 private constant ReentrancyGuardStorageLocation = 0x9b779b17422d0df92223018b32b4d1fa46e071723d6817e2486d003becc55f00;

    function _getReentrancyGuardStorage() private pure returns (ReentrancyGuardStorage storage $) {
        assembly {
            $.slot := ReentrancyGuardStorageLocation
        }
    }

    /**
     * @dev Unauthorized reentrant call.
     */
    error ReentrancyGuardReentrantCall();

    function __ReentrancyGuard_init() internal onlyInitializing {
        __ReentrancyGuard_init_unchained();
    }

    function __ReentrancyGuard_init_unchained() internal onlyInitializing {
        ReentrancyGuardStorage storage $ = _getReentrancyGuardStorage();
        $._status = NOT_ENTERED;
    }

    /**
     * @dev Prevents a contract from calling itself, directly or indirectly.
     * Calling a `nonReentrant` function from another `nonReentrant`
     * function is not supported. It is possible to prevent this from happening
     * by making the `nonReentrant` function external, and making it call a
     * `private` function that does the actual work.
     */
    modifier nonReentrant() {
        _nonReentrantBefore();
        _;
        _nonReentrantAfter();
    }

    function _nonReentrantBefore() private {
        ReentrancyGuardStorage storage $ = _getReentrancyGuardStorage();
        // On the first call to nonReentrant, _status will be NOT_ENTERED
        if ($._status == ENTERED) {
            revert ReentrancyGuardReentrantCall();
        }

        // Any calls to nonReentrant after this point will fail
        $._status = ENTERED;
    }

    function _nonReentrantAfter() private {
        ReentrancyGuardStorage storage $ = _getReentrancyGuardStorage();
        // By storing the original value once again, a refund is triggered (see
        // https://eips.ethereum.org/EIPS/eip-2200)
        $._status = NOT_ENTERED;
    }

    /**
     * @dev Returns true if the reentrancy guard is currently set to "entered", which indicates there is a
     * `nonReentrant` function in the call stack.
     */
    function _reentrancyGuardEntered() internal view returns (bool) {
        ReentrancyGuardStorage storage $ = _getReentrancyGuardStorage();
        return $._status == ENTERED;
    }
}


// ===== @openzeppelin/contracts@5.0.2/token/ERC20/IERC20.sol =====
// OpenZeppelin Contracts (last updated v5.0.0) (token/ERC20/IERC20.sol)



/**
 * @dev Interface of the ERC20 standard as defined in the EIP.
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


// ===== ../extensions/IERC20Permit.sol =====
// OpenZeppelin Contracts (last updated v5.0.0) (token/ERC20/extensions/IERC20Permit.sol)



/**
 * @dev Interface of the ERC20 Permit extension allowing approvals to be made via signatures, as defined in
 * https://eips.ethereum.org/EIPS/eip-2612[EIP-2612].
 *
 * Adds the {permit} method, which can be used to change an account's ERC20 allowance (see {IERC20-allowance}) by
 * presenting a message signed by the account. By not relying on {IERC20-approve}, the token holder account doesn't
 * need to send a transaction, and thus is not required to hold Ether at all.
 *
 * ==== Security Considerations
 *
 * There are two important considerations concerning the use of `permit`. The first is that a valid permit signature
 * expresses an allowance, and it should not be assumed to convey additional meaning. In particular, it should not be
 * considered as an intention to spend the allowance in any specific way. The second is that because permits have
 * built-in replay protection and can be submitted by anyone, they can be frontrun. A protocol that uses permits should
 * take this into consideration and allow a `permit` call to fail. Combining these two aspects, a pattern that may be
 * generally recommended is:
 *
 * ```solidity
 * function doThingWithPermit(..., uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s) public {
 *     try token.permit(msg.sender, address(this), value, deadline, v, r, s) {} catch {}
 *     doThing(..., value);
 * }
 *
 * function doThing(..., uint256 value) public {
 *     token.safeTransferFrom(msg.sender, address(this), value);
 *     ...
 * }
 * ```
 *
 * Observe that: 1) `msg.sender` is used as the owner, leaving no ambiguity as to the signer intent, and 2) the use of
 * `try/catch` allows the permit to fail and makes the code tolerant to frontrunning. (See also
 * {SafeERC20-safeTransferFrom}).
 *
 * Additionally, note that smart contract wallets (such as Argent or Safe) are not able to produce permit signatures, so
 * contracts should have entry points that don't rely on permit.
 */
interface IERC20Permit {
    /**
     * @dev Sets `value` as the allowance of `spender` over ``owner``'s tokens,
     * given ``owner``'s signed approval.
     *
     * IMPORTANT: The same issues {IERC20-approve} has related to transaction
     * ordering also apply here.
     *
     * Emits an {Approval} event.
     *
     * Requirements:
     *
     * - `spender` cannot be the zero address.
     * - `deadline` must be a timestamp in the future.
     * - `v`, `r` and `s` must be a valid `secp256k1` signature from `owner`
     * over the EIP712-formatted function arguments.
     * - the signature must use ``owner``'s current nonce (see {nonces}).
     *
     * For more information on the signature format, see the
     * https://eips.ethereum.org/EIPS/eip-2612#specification[relevant EIP
     * section].
     *
     * CAUTION: See Security Considerations above.
     */
    function permit(
        address owner,
        address spender,
        uint256 value,
        uint256 deadline,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external;

    /**
     * @dev Returns the current nonce for `owner`. This value must be
     * included whenever a signature is generated for {permit}.
     *
     * Every successful call to {permit} increases ``owner``'s nonce by one. This
     * prevents a signature from being used multiple times.
     */
    function nonces(address owner) external view returns (uint256);

    /**
     * @dev Returns the domain separator used in the encoding of the signature for {permit}, as defined by {EIP712}.
     */
    // solhint-disable-next-line func-name-mixedcase
    function DOMAIN_SEPARATOR() external view returns (bytes32);
}


// ===== @openzeppelin/contracts@5.0.2/token/ERC20/utils/SafeERC20.sol =====
// OpenZeppelin Contracts (last updated v5.0.0) (token/ERC20/utils/SafeERC20.sol)






/**
 * @title SafeERC20
 * @dev Wrappers around ERC20 operations that throw on failure (when the token
 * contract returns false). Tokens that return no value (and instead revert or
 * throw on failure) are also supported, non-reverting calls are assumed to be
 * successful.
 * To use this library you can add a `using SafeERC20 for IERC20;` statement to your contract,
 * which allows you to call the safe operations as `token.safeTransfer(...)`, etc.
 */
library SafeERC20 {
    using Address for address;

    /**
     * @dev An operation with an ERC20 token failed.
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
        _callOptionalReturn(token, abi.encodeCall(token.transfer, (to, value)));
    }

    /**
     * @dev Transfer `value` amount of `token` from `from` to `to`, spending the approval given by `from` to the
     * calling contract. If `token` returns no value, non-reverting calls are assumed to be successful.
     */
    function safeTransferFrom(IERC20 token, address from, address to, uint256 value) internal {
        _callOptionalReturn(token, abi.encodeCall(token.transferFrom, (from, to, value)));
    }

    /**
     * @dev Increase the calling contract's allowance toward `spender` by `value`. If `token` returns no value,
     * non-reverting calls are assumed to be successful.
     */
    function safeIncreaseAllowance(IERC20 token, address spender, uint256 value) internal {
        uint256 oldAllowance = token.allowance(address(this), spender);
        forceApprove(token, spender, oldAllowance + value);
    }

    /**
     * @dev Decrease the calling contract's allowance toward `spender` by `requestedDecrease`. If `token` returns no
     * value, non-reverting calls are assumed to be successful.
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
     */
    function forceApprove(IERC20 token, address spender, uint256 value) internal {
        bytes memory approvalCall = abi.encodeCall(token.approve, (spender, value));

        if (!_callOptionalReturnBool(token, approvalCall)) {
            _callOptionalReturn(token, abi.encodeCall(token.approve, (spender, 0)));
            _callOptionalReturn(token, approvalCall);
        }
    }

    /**
     * @dev Imitates a Solidity high-level call (i.e. a regular function call to a contract), relaxing the requirement
     * on the return value: the return value is optional (but if data is returned, it must not be false).
     * @param token The token targeted by the call.
     * @param data The call data (encoded using abi.encode or one of its variants).
     */
    function _callOptionalReturn(IERC20 token, bytes memory data) private {
        // We need to perform a low level call here, to bypass Solidity's return data size checking mechanism, since
        // we're implementing it ourselves. We use {Address-functionCall} to perform this call, which verifies that
        // the target address contains contract code and also asserts for success in the low-level call.

        bytes memory returndata = address(token).functionCall(data);
        if (returndata.length != 0 && !abi.decode(returndata, (bool))) {
            revert SafeERC20FailedOperation(address(token));
        }
    }

    /**
     * @dev Imitates a Solidity high-level call (i.e. a regular function call to a contract), relaxing the requirement
     * on the return value: the return value is optional (but if data is returned, it must not be false).
     * @param token The token targeted by the call.
     * @param data The call data (encoded using abi.encode or one of its variants).
     *
     * This is a variant of {_callOptionalReturn} that silents catches all reverts and returns a bool instead.
     */
    function _callOptionalReturnBool(IERC20 token, bytes memory data) private returns (bool) {
        // We need to perform a low level call here, to bypass Solidity's return data size checking mechanism, since
        // we're implementing it ourselves. We cannot use {Address-functionCall} here since this should return false
        // and not revert is the subcall reverts.

        (bool success, bytes memory returndata) = address(token).call(data);
        return success && (returndata.length == 0 || abi.decode(returndata, (bool))) && address(token).code.length > 0;
    }
}


// ===== contracts/senales/Senales.sol =====
/*═══════════════════════════════════════════════════════════════════════════
  Senales v2.1 — mercado de señales de trading de DecFreedom (BSC · BNB o USDT)
  v2.1 (28 dic 2026): analistas de la CASA. El owner los da de alta sin licencia (son de la plataforma, no tienen
  clave privada) y la parte del analista de cada cobro va a los owners. Storage: solo se añade `esCasa` al final.
  ═══════════════════════════════════════════════════════════════════════════
  Decisiones del dueño (26 y 28 dic 2026). Qué hace, y nada más:

  LICENCIA DEL ANALISTA · 22 USD por SEMESTRE (180 días), múltiplos permitidos.
    Reparto en la misma transacción: 2 USD a quien lo refirió o, si no entró por
    referido, al contrato de STAKING (fondo mensual de quienes pagan servicios);
    20 USD a owner1 y owner2 (10 y 10). Si no hay referido ni staking, esos 2 USD
    van a los owners: el cobro nunca se traba.

  PLANES DEL SEGUIDOR · cada analista fija SUS precios en USD, con mínimos de plataforma:
    plan 0 = una señal suelta (acceso permanente a ESA señal, por su id)   mín. 3 USD
    plan 1 = mensual (30 días, todas sus señales)                          mín. 15 USD
    plan 2 = anual (365 días, todas sus señales)                           mín. 99 USD
    Reparto en la misma transacción, no custodial:
      75 % al analista · 10 % a quien refirió al pagador o, sin referido, al STAKING ·
      15 % owners (7,5 y 7,5). Todo parametrizable por el owner; la plataforma nunca
      más del 30 % (tope grabado en código).

  REFERIDOS · sticky y perpetuos: se fijan una vez (la primera vez que la wallet paga
    con un referidor válido), sin auto referido, y cobran en cada pago futuro.

  MONEDA · BNB (address(0)) o USDT de BSC, al cambio del OraculoPrecios. El staking
    recibe su parte por depositarRecompensaBNB / depositarRecompensa (lo único que
    entra en su fondo mensual).

  CONTABILIDAD · reporta el USD BRUTO del pago (para que el pagador pese igual que en
    cualquier otro servicio en las recompensas del staking), con el desglose de lo
    que fue a staking y a owners.

  SELLO · sellarSenal(hash): evento con hash y hora (gas mínimo); ranking verificable.
  OWNERS · dos, cambiables en dos pasos (proponer / aceptar), solo un owner propone.
  PROXY UUPS (OpenZeppelin 5) · upgrade inmediato por el owner, SIN espera de 48 h.
  SIN KEEPER · nadie firma ni custodia: el front lee por RPC, el worker solo LEE.

  Seguridad: pragma fijo, no reentrada, pausa, bloqueo de analista abusivo, envíos
  con gas acotado y saldo retirable de respaldo (nunca traban el pago), tope de alias,
  storage append-only con __gap.
═══════════════════════════════════════════════════════════════════════════*/






interface IOraculoS { function precioUSD(address token) external view returns (uint256); }   // USD por 1 token (18 dec); address(0) = BNB
interface IContabilidadS { function reportar(address wallet, bytes32 servicio, uint256 generadoUSD, uint256 aStakingUSD, uint256 aOwnersUSD) external; }
interface IStakingS {
    function depositarRecompensaBNB(uint16 bpsAStakers) external payable;
    function depositarRecompensa(address token, uint256 monto, uint16 bpsAStakers) external;
}

contract Senales is Initializable, UUPSUpgradeable, ReentrancyGuardUpgradeable {
    using SafeERC20 for IERC20;

    bytes32 public constant CLAVE_CONT       = keccak256("senales");
    uint256 public constant BPS              = 10000;
    uint256 public constant PLAT_MAX_BPS     = 3000;       // la plataforma (referido/staking + owners) nunca más del 30 %
    uint256 public constant MAX_USD          = 100000e18;  // tope sano de cualquier precio: 100.000 USD
    uint256 public constant DIAS_MES         = 30;
    uint256 public constant DIAS_ANIO        = 365;
    uint256 public constant DIAS_LICENCIA    = 180;        // un semestre
    uint256 public constant MAX_PERIODOS     = 24;         // tope de periodos por transacción
    uint256 public constant MAX_LIC_PERIODOS = 4;          // 4 semestres = 2 años
    uint256 public constant MAX_ALIAS        = 48;
    uint8   public constant PLAN_SENAL = 0; uint8 public constant PLAN_MES = 1; uint8 public constant PLAN_ANIO = 2;

    /*──────── Storage (APPEND ONLY: nunca reordenar ni cambiar tipos) ────────*/
    address public owner1;
    address public owner2;
    address public owner1Propuesto;
    address public owner2Propuesto;
    mapping(address => bool) public esOwner;

    address public oraculo;
    address public contabilidad;
    address public staking;
    address public usdt;                                   // única stablecoin aceptada (18 dec en BSC)
    bool    public pausado;

    uint256 public analistaBps;                            // 7500 = 75 % de cada suscripción al analista
    uint256 public refBps;                                 // 1000 = 10 % a referido o staking; el resto (1500) a owners
    uint256 public licenciaUSD;                            // 22 USD por semestre
    uint256 public licenciaRefUSD;                         // 2 USD de la licencia a referido o staking
    uint256[3] public minUSD;                              // mínimos de plataforma por plan (señal, mes, año)

    struct Analista {
        uint256 precioSenalUSD;   // plan 0 (0 = no vende señales sueltas)
        uint256 precioMesUSD;     // plan 1 (>0 siempre: es la marca de "registrado")
        uint256 precioAnioUSD;    // plan 2 (0 = no ofrece anual)
        uint64  desde;
        uint64  licenciaExpira;
        uint32  nSenales;         // señales selladas
        bool    activo;           // el analista puede pausar sus ventas
        bool    bloqueado;        // el owner puede bloquear a un analista abusivo
        string  alias_;
    }
    mapping(address => Analista) public analistas;
    address[] public listaAnalistas;

    mapping(address => mapping(address => uint256)) public expira;                              // analista => suscriptor => vencimiento
    mapping(address => mapping(bytes32 => mapping(address => bool))) public accesoSenal;        // analista => idSenal => suscriptor
    mapping(address => uint256) public nSuscriptores;                                           // histórico de suscriptores distintos
    mapping(address => mapping(address => bool)) private _yaContado;
    mapping(address => mapping(address => uint256)) public ingresoAnalista;                     // analista => token => cobrado
    mapping(address => uint256) public ingresoPlataforma;                                       // token => ingreso owners
    uint256 public pagosTotales;

    mapping(address => address) public referidoDe;                                              // wallet => quién la trajo (una sola vez)
    mapping(address => uint256) public refContar;                                               // referidor => wallets traídas
    mapping(address => mapping(address => uint256)) public ganadoRef;                           // referidor => token => ganado
    mapping(address => mapping(address => uint256)) public saldoRetirable;                      // destino => token => lo que no pudo recibir

    /*── v2.1 (append only) ──*/
    mapping(address => bool) public esCasa;                                                    // analista de la casa: sin licencia, su parte va a los owners
    uint256[29] private __gap;

    /*──────── Eventos ────────*/
    event AnalistaAlta(address indexed analista, uint256 pSenal, uint256 pMes, uint256 pAnio, string alias_);
    event AnalistaCasa(address indexed analista, bool casa);
    event AnalistaPrecios(address indexed analista, uint256 pSenal, uint256 pMes, uint256 pAnio);
    event AnalistaPerfil(address indexed analista, string alias_);
    event AnalistaActivo(address indexed analista, bool activo);
    event AnalistaBloqueado(address indexed analista, bool bloqueado);
    event LicenciaPagada(address indexed analista, address token, uint256 periodos, uint256 pagado, uint256 expira);
    event Suscripcion(address indexed suscriptor, address indexed analista, uint8 plan, bytes32 idSenal, address token, uint256 periodos, uint256 pagado, uint256 expira);
    event Repartido(address indexed pagador, address indexed analista, address token, uint256 aAnalista, uint256 aReferido, uint256 aStaking, uint256 aOwners);
    event SenalSellada(address indexed analista, uint256 indexed id, bytes32 hash, uint64 cuando);
    event ReferidoFijado(address indexed wallet, address indexed referidor);
    event OwnerPropuesto(uint8 indexed cual, address propuesto);
    event OwnerCambiado(uint8 indexed cual, address anterior, address nuevo);
    event Conexion(string cual, address direccion);
    event Reparto(uint256 analistaBps, uint256 refBps);
    event Minimos(uint256 senal, uint256 mes, uint256 anio);
    event LicenciaPrecio(uint256 licenciaUSD, uint256 refUSD);
    event Pausa(bool pausado);
    event Retiro(address indexed quien, address token, uint256 monto);

    /*──────── Errores ────────*/
    error NoAutorizado(); error Params(); error Pausado(); error NoAnalista(); error PrecioRango();
    error Oraculo(); error PagoInsuf(); error Inactivo(); error Cantidad(); error YaRegistrado();
    error LicenciaVencida(); error Token(); error PlanNoDisponible();

    modifier soloOwner() { if (!esOwner[msg.sender]) revert NoAutorizado(); _; }
    modifier activo() { if (pausado) revert Pausado(); _; }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() { _disableInitializers(); }

    function initialize(address _owner1, address _owner2, address _oraculo, address _contabilidad, address _staking, address _usdt) external initializer {
        if (_owner1 == address(0) || _owner2 == address(0) || _oraculo == address(0)) revert Params();
        __UUPSUpgradeable_init();
        __ReentrancyGuard_init();
        owner1 = _owner1; owner2 = _owner2;
        esOwner[_owner1] = true; esOwner[_owner2] = true;
        oraculo = _oraculo; contabilidad = _contabilidad; staking = _staking; usdt = _usdt;
        analistaBps = 7500; refBps = 1000;
        licenciaUSD = 22e18; licenciaRefUSD = 2e18;
        minUSD = [uint256(3e18), 15e18, 99e18];
        emit OwnerCambiado(1, address(0), _owner1);
        emit OwnerCambiado(2, address(0), _owner2);
    }

    function _authorizeUpgrade(address) internal override soloOwner {}

    /*═══════════ Analistas ═══════════*/

    /** Alta: paga la licencia (`semestres` x 22 USD) en `token` (0 = BNB, o USDT) y fija precios y alias.
        `referidor` = quien lo invitó (0x0 si no). pMes obligatorio; pSenal/pAnio en 0 = plan no ofrecido. */
    function registrarAnalista(uint256 pSenal, uint256 pMes, uint256 pAnio, string calldata alias_, uint256 semestres, address token, address referidor)
        external payable activo nonReentrant
    {
        Analista storage a = analistas[msg.sender];
        if (a.precioMesUSD != 0) revert YaRegistrado();
        _validarPrecios(pSenal, pMes, pAnio);
        uint256 la = bytes(alias_).length; if (la == 0 || la > MAX_ALIAS) revert Params();
        _fijarRef(msg.sender, referidor);
        if (semestres == 0 || semestres > MAX_LIC_PERIODOS) revert Cantidad();
        a.desde = uint64(block.timestamp);
        a.licenciaExpira = uint64(block.timestamp + DIAS_LICENCIA * semestres * 86400);
        a.precioSenalUSD = pSenal; a.precioMesUSD = pMes; a.precioAnioUSD = pAnio; a.activo = true; a.alias_ = alias_;
        listaAnalistas.push(msg.sender);
        emit AnalistaAlta(msg.sender, pSenal, pMes, pAnio, alias_);
        _cobrarLicencia(a.licenciaExpira, semestres, token);
    }

    /** v2.1 · Alta de analistas de la CASA (solo owner, en lote). Sin licencia (no caduca), activos, y en cada cobro la
        parte del analista va a los owners. Las direcciones son identificadores sin clave: nunca reciben fondos. */
    function registrarAnalistasCasa(address[] calldata dirs, uint256[3][] calldata precios, string[] calldata alias_) external soloOwner {
        uint256 n = dirs.length; if (n == 0 || precios.length != n || alias_.length != n) revert Params();
        for (uint256 i = 0; i < n; i++) {
            address d = dirs[i]; if (d == address(0)) revert Params();
            Analista storage a = analistas[d];
            if (a.precioMesUSD != 0) revert YaRegistrado();
            _validarPrecios(precios[i][0], precios[i][1], precios[i][2]);
            uint256 la = bytes(alias_[i]).length; if (la == 0 || la > MAX_ALIAS) revert Params();
            a.desde = uint64(block.timestamp);
            a.licenciaExpira = type(uint64).max;
            a.precioSenalUSD = precios[i][0]; a.precioMesUSD = precios[i][1]; a.precioAnioUSD = precios[i][2]; a.activo = true; a.alias_ = alias_[i];
            esCasa[d] = true;
            listaAnalistas.push(d);
            emit AnalistaAlta(d, precios[i][0], precios[i][1], precios[i][2], alias_[i]);
            emit AnalistaCasa(d, true);
        }
    }
    /** v2.1 · El owner ajusta precios, alias o pausa de un analista de la casa (no tiene clave propia). */
    function setAnalistaCasa(address analista, uint256 pSenal, uint256 pMes, uint256 pAnio, string calldata alias_, bool activo_) external soloOwner {
        if (!esCasa[analista]) revert NoAnalista();
        _validarPrecios(pSenal, pMes, pAnio);
        uint256 la = bytes(alias_).length; if (la == 0 || la > MAX_ALIAS) revert Params();
        Analista storage a = analistas[analista];
        a.precioSenalUSD = pSenal; a.precioMesUSD = pMes; a.precioAnioUSD = pAnio; a.alias_ = alias_; a.activo = activo_;
        emit AnalistaPrecios(analista, pSenal, pMes, pAnio);
        emit AnalistaPerfil(analista, alias_);
        emit AnalistaActivo(analista, activo_);
    }

    /** Renovar/extender la licencia: suma semestres al vencimiento actual (o a hoy si ya venció). */
    function renovarLicencia(uint256 semestres, address token, address referidor) external payable activo nonReentrant {
        Analista storage a = analistas[msg.sender];
        if (a.precioMesUSD == 0) revert NoAnalista();
        if (semestres == 0 || semestres > MAX_LIC_PERIODOS) revert Cantidad();
        _fijarRef(msg.sender, referidor);
        uint256 base = a.licenciaExpira; if (base < block.timestamp) base = block.timestamp;
        a.licenciaExpira = uint64(base + DIAS_LICENCIA * semestres * 86400);
        _cobrarLicencia(a.licenciaExpira, semestres, token);
    }

    function setPreciosAnalista(uint256 pSenal, uint256 pMes, uint256 pAnio) external {
        if (analistas[msg.sender].precioMesUSD == 0) revert NoAnalista();
        _validarPrecios(pSenal, pMes, pAnio);
        Analista storage a = analistas[msg.sender];
        a.precioSenalUSD = pSenal; a.precioMesUSD = pMes; a.precioAnioUSD = pAnio;
        emit AnalistaPrecios(msg.sender, pSenal, pMes, pAnio);
    }
    function setPerfil(string calldata alias_) external {
        if (analistas[msg.sender].precioMesUSD == 0) revert NoAnalista();
        uint256 la = bytes(alias_).length; if (la == 0 || la > MAX_ALIAS) revert Params();
        analistas[msg.sender].alias_ = alias_;
        emit AnalistaPerfil(msg.sender, alias_);
    }
    function setActivoAnalista(bool v) external {
        if (analistas[msg.sender].precioMesUSD == 0) revert NoAnalista();
        analistas[msg.sender].activo = v;
        emit AnalistaActivo(msg.sender, v);
    }

    /** Sello de una señal: evento con hash y hora. Requiere licencia vigente. Devuelve el id correlativo. */
    function sellarSenal(bytes32 hash) external returns (uint256 id) {
        Analista storage a = analistas[msg.sender];
        if (a.precioMesUSD == 0) revert NoAnalista();
        if (a.bloqueado || !a.activo) revert Inactivo();
        if (a.licenciaExpira <= block.timestamp) revert LicenciaVencida();
        id = a.nSenales;
        unchecked { a.nSenales = uint32(id + 1); }
        emit SenalSellada(msg.sender, id, hash, uint64(block.timestamp));
    }

    function _validarPrecios(uint256 pSenal, uint256 pMes, uint256 pAnio) internal view {
        if (pMes < minUSD[PLAN_MES] || pMes > MAX_USD) revert PrecioRango();
        if (pSenal != 0 && (pSenal < minUSD[PLAN_SENAL] || pSenal > MAX_USD)) revert PrecioRango();
        if (pAnio != 0 && (pAnio < minUSD[PLAN_ANIO] || pAnio > MAX_USD)) revert PrecioRango();
    }

    /*═══════════ Referidos ═══════════*/

    /** Fija el referidor de quien llama sin pagar nada (p. ej. al entrar por un enlace). Una sola vez. */
    function registrarReferido(address referidor) external { _fijarRef(msg.sender, referidor); }

    function _fijarRef(address wallet, address referidor) internal {
        if (referidoDe[wallet] != address(0)) return;
        if (referidor == address(0) || referidor == wallet) return;
        referidoDe[wallet] = referidor;
        unchecked { refContar[referidor] += 1; }
        emit ReferidoFijado(wallet, referidor);
    }

    /*═══════════ Lecturas ═══════════*/

    function numAnalistas() external view returns (uint256) { return listaAnalistas.length; }
    function esAnalista(address a) public view returns (bool) { return analistas[a].precioMesUSD != 0; }
    function licenciaValida(address a) public view returns (bool) { return analistas[a].licenciaExpira > block.timestamp; }
    function diasLicencia(address a) external view returns (uint256) {
        uint256 e = analistas[a].licenciaExpira;
        return e > block.timestamp ? (e - block.timestamp + 86399) / 86400 : 0;
    }
    function preciosDe(address a) external view returns (uint256 pSenal, uint256 pMes, uint256 pAnio) {
        Analista storage x = analistas[a]; return (x.precioSenalUSD, x.precioMesUSD, x.precioAnioUSD);
    }

    /** USD (18 dec) del plan de un analista. 0 si no lo ofrece o no existe. */
    function precioPlanUSD(address analista, uint8 plan) public view returns (uint256) {
        Analista storage a = analistas[analista];
        if (plan == PLAN_SENAL) return a.precioSenalUSD;
        if (plan == PLAN_MES)   return a.precioMesUSD;
        if (plan == PLAN_ANIO)  return a.precioAnioUSD;
        return 0;
    }
    /** Precio de UN periodo del plan en unidades del token (wei de BNB si token = 0). 0 si no cotiza o no se ofrece. */
    function precioPlanToken(address analista, uint8 plan, address token) public view returns (uint256) {
        return _cotizarView(precioPlanUSD(analista, plan), token);
    }
    /** Precio de UN semestre de licencia en unidades del token. */
    function precioLicenciaToken(address token) public view returns (uint256) { return _cotizarView(licenciaUSD, token); }
    /* compatibilidad con el front anterior (BNB) */
    function precioWei(address analista) external view returns (uint256) { return precioPlanToken(analista, PLAN_MES, address(0)); }
    function precioLicenciaWei() external view returns (uint256) { return precioLicenciaToken(address(0)); }

    /** ¿Puede ver AHORA todas las señales del analista (plan mensual/anual vigente)? El analista y los owners siempre. */
    function tieneAcceso(address suscriptor, address analista) public view returns (bool) {
        if (suscriptor == analista || esOwner[suscriptor]) return true;
        return expira[analista][suscriptor] > block.timestamp;
    }
    /** ¿Puede ver ESA señal (plan vigente o señal suelta comprada)? */
    function tieneAccesoSenal(address suscriptor, address analista, bytes32 idSenal) external view returns (bool) {
        return tieneAcceso(suscriptor, analista) || accesoSenal[analista][idSenal][suscriptor];
    }
    function segundosRestantes(address suscriptor, address analista) public view returns (uint256) {
        uint256 e = expira[analista][suscriptor];
        return e > block.timestamp ? e - block.timestamp : 0;
    }
    function diasRestantes(address suscriptor, address analista) external view returns (uint256) {
        uint256 s = segundosRestantes(suscriptor, analista);
        return s == 0 ? 0 : (s + 86399) / 86400;
    }

    /** Página del libro de analistas para el front (tupla por analista). */
    struct Ficha { address addr; uint256 pSenal; uint256 pMes; uint256 pAnio; uint256 subs; uint32 senales; bool activa; string alias_; }
    function pagina(uint256 desde, uint256 n) external view returns (Ficha[] memory f) {
        uint256 len = listaAnalistas.length;
        if (desde >= len) return f;
        uint256 fin = desde + n; if (fin > len) fin = len;
        f = new Ficha[](fin - desde);
        for (uint256 i; i < f.length; i++) {
            address w = listaAnalistas[desde + i]; Analista storage a = analistas[w];
            f[i] = Ficha(w, a.precioSenalUSD, a.precioMesUSD, a.precioAnioUSD, nSuscriptores[w], a.nSenales,
                         a.activo && !a.bloqueado && a.licenciaExpira > block.timestamp, a.alias_);
        }
    }

    /*═══════════ Cobro: suscripción y señal suelta ═══════════*/

    /** Plan 1 (mensual) o 2 (anual), `periodos` veces, pagando en `token` (0 = BNB con msg.value; USDT con approve previo). */
    function suscribir(address analista, uint8 plan, uint256 periodos, address token, address referidor) external payable activo nonReentrant {
        if (plan != PLAN_MES && plan != PLAN_ANIO) revert Params();
        if (periodos == 0 || periodos > MAX_PERIODOS) revert Cantidad();
        _preCobroSub(analista);
        uint256 unit = precioPlanToken(analista, plan, token);
        if (unit == 0) revert PlanNoDisponible();
        uint256 cobro = unit * periodos;
        _fijarRef(msg.sender, referidor);

        uint256 base = expira[analista][msg.sender]; if (base < block.timestamp) base = block.timestamp;
        uint256 nuevo = base + (plan == PLAN_MES ? DIAS_MES : DIAS_ANIO) * periodos * 86400;
        expira[analista][msg.sender] = nuevo;
        _contarSub(analista);

        _cobrarYRepartir(analista, plan, bytes32(0), token, periodos, cobro, nuevo);
    }

    /** Señal suelta: acceso permanente a la señal `idSenal` de ese analista (plan 0). */
    function comprarSenal(address analista, bytes32 idSenal, address token, address referidor) external payable activo nonReentrant {
        if (idSenal == bytes32(0)) revert Params();
        _preCobroSub(analista);
        uint256 cobro = precioPlanToken(analista, PLAN_SENAL, token);
        if (cobro == 0) revert PlanNoDisponible();
        _fijarRef(msg.sender, referidor);
        accesoSenal[analista][idSenal][msg.sender] = true;
        _contarSub(analista);
        _cobrarYRepartir(analista, PLAN_SENAL, idSenal, token, 1, cobro, 0);
    }

    function _preCobroSub(address analista) internal view {
        Analista storage a = analistas[analista];
        if (a.precioMesUSD == 0) revert NoAnalista();
        if (!a.activo || a.bloqueado) revert Inactivo();
        if (a.licenciaExpira <= block.timestamp) revert LicenciaVencida();   // sala sin licencia: no se vende
        if (analista == msg.sender) revert Params();
    }
    function _contarSub(address analista) internal {
        if (!_yaContado[analista][msg.sender]) { _yaContado[analista][msg.sender] = true; unchecked { nSuscriptores[analista] += 1; } }
    }

    /** Recibe el pago y reparte: analista / referido-o-staking / owners. */
    function _cobrarYRepartir(address analista, uint8 plan, bytes32 idSenal, address token, uint256 periodos, uint256 cobro, uint256 nuevo) internal {
        _recibir(token, cobro);
        emit Suscripcion(msg.sender, analista, plan, idSenal, token, periodos, cobro, nuevo);
        unchecked { pagosTotales += periodos; }
        _repartirSub(analista, token, cobro);
        _devolverPico(token, cobro);
    }
    function _repartirSub(address analista, address token, uint256 cobro) internal {
        uint256 aAna = cobro * analistaBps / BPS;
        uint256 aRef = cobro * refBps / BPS;
        uint256 aOwn = cobro - aAna - aRef;
        if (esCasa[analista]) { aOwn += aAna; aAna = 0; }   // v2.1: analista de la casa → su parte es de la plataforma
        (uint256 pagadoRef, uint256 aStk, uint256 sobrante) = _refOStaking(msg.sender, token, aRef);
        aOwn += sobrante;
        unchecked { ingresoAnalista[analista][token] += aAna; ingresoPlataforma[token] += aOwn; }
        _enviar(token, analista, aAna);
        _pagarOwners(token, aOwn);
        emit Repartido(msg.sender, analista, token, aAna, pagadoRef, aStk, aOwn);
        _reportar(msg.sender, token, cobro, aStk, aOwn);
    }

    /*═══════════ Cobro: licencia ═══════════*/

    function _cobrarLicencia(uint256 expiraLic, uint256 semestres, address token) internal {
        uint256 unit = precioLicenciaToken(token);
        if (unit == 0) revert Oraculo();
        uint256 cobro = unit * semestres;
        _recibir(token, cobro);
        emit LicenciaPagada(msg.sender, token, semestres, cobro, expiraLic);
        unchecked { pagosTotales += semestres; }
        _repartirLic(token, cobro);
        _devolverPico(token, cobro);
    }
    function _repartirLic(address token, uint256 cobro) internal {
        uint256 refParte = cobro * licenciaRefUSD / licenciaUSD;
        (uint256 pagadoRef, uint256 aStk, uint256 sobrante) = _refOStaking(msg.sender, token, refParte);
        uint256 aOwners = cobro - refParte + sobrante;
        unchecked { ingresoPlataforma[token] += aOwners; }
        _pagarOwners(token, aOwners);
        emit Repartido(msg.sender, address(0), token, 0, pagadoRef, aStk, aOwners);
        _reportar(msg.sender, token, cobro, aStk, aOwners);
    }

    /*═══════════ Motor de pagos ═══════════*/

    /** La parte de referido va al referidor del pagador; si no tiene, al staking (por depósito de recompensa).
        Devuelve (pagado al referido, depositado en staking, lo que no se pudo colocar y va a owners). */
    function _refOStaking(address pagador, address token, uint256 monto) internal returns (uint256 pagadoRef, uint256 aStk, uint256 sobrante) {
        if (monto == 0) return (0, 0, 0);
        address ref = referidoDe[pagador];
        if (ref != address(0)) {
            _enviar(token, ref, monto);
            unchecked { ganadoRef[ref][token] += monto; }
            return (monto, 0, 0);
        }
        if (staking != address(0)) {
            if (token == address(0)) {
                (bool ok,) = staking.call{value: monto, gas: 300000}(abi.encodeWithSelector(IStakingS.depositarRecompensaBNB.selector, uint16(BPS)));
                if (ok) return (0, monto, 0);
            } else {
                IERC20(token).forceApprove(staking, monto);
                try IStakingS(staking).depositarRecompensa{gas: 300000}(token, monto, uint16(BPS)) { return (0, monto, 0); } catch {}
                IERC20(token).forceApprove(staking, 0);
            }
        }
        return (0, 0, monto);   // sin referido ni staking que acepte: a owners (el cobro no se traba)
    }

    function _recibir(address token, uint256 cobro) internal {
        if (token == address(0)) { if (msg.value < cobro) revert PagoInsuf(); return; }
        if (token != usdt || usdt == address(0)) revert Token();
        if (msg.value != 0) revert Params();
        uint256 antes = IERC20(token).balanceOf(address(this));
        IERC20(token).safeTransferFrom(msg.sender, address(this), cobro);
        if (IERC20(token).balanceOf(address(this)) - antes < cobro) revert PagoInsuf();   // sin fee-on-transfer
    }
    function _devolverPico(address token, uint256 cobro) internal {
        if (token == address(0) && msg.value > cobro) _enviar(address(0), msg.sender, msg.value - cobro);
    }
    function _pagarOwners(address token, uint256 monto) internal {
        uint256 o1 = monto / 2;
        _enviar(token, owner1, o1);
        _enviar(token, owner2, monto - o1);
    }
    /** Envío que nunca revierte el flujo: si el destino no puede recibir, queda retirable. */
    function _enviar(address token, address a, uint256 m) internal {
        if (m == 0 || a == address(0)) return;
        if (token == address(0)) {
            (bool ok,) = payable(a).call{value: m, gas: 30000}("");
            if (!ok) saldoRetirable[a][token] += m;
        } else {
            try IERC20(token).transfer(a, m) returns (bool ok) { if (!ok) saldoRetirable[a][token] += m; }
            catch { saldoRetirable[a][token] += m; }
        }
    }
    function retirar(address token) external nonReentrant {
        uint256 m = saldoRetirable[msg.sender][token];
        if (m == 0) revert Cantidad();
        saldoRetirable[msg.sender][token] = 0;
        if (token == address(0)) { (bool ok,) = payable(msg.sender).call{value: m}(""); require(ok, "retiro"); }
        else IERC20(token).safeTransfer(msg.sender, m);
        emit Retiro(msg.sender, token, m);
    }

    /** Contabilidad: USD bruto del pago (peso del pagador en recompensas) y desglose staking / owners. Nunca traba el cobro. */
    function _reportar(address wallet, address token, uint256 bruto, uint256 aStk, uint256 aOwn) internal {
        if (contabilidad == address(0)) return;
        uint256 p;
        try IOraculoS(oraculo).precioUSD(token) returns (uint256 x) { p = x; } catch { return; }
        if (p == 0) return;
        try IContabilidadS(contabilidad).reportar(wallet, CLAVE_CONT, bruto * p / 1e18, aStk * p / 1e18, aOwn * p / 1e18) {} catch {}
    }

    function _cotizarView(uint256 usd, address token) internal view returns (uint256) {
        if (usd == 0 || oraculo == address(0)) return 0;
        if (token != address(0) && (token != usdt || usdt == address(0))) return 0;
        try IOraculoS(oraculo).precioUSD(token) returns (uint256 p) {
            if (p == 0) return 0;
            return usd * 1e18 / p;
        } catch { return 0; }
    }

    /*═══════════ Administración (solo owners, efecto inmediato) ═══════════*/
    function setReparto(uint256 _analistaBps, uint256 _refBps) external soloOwner {
        if (_analistaBps + _refBps > BPS || BPS - _analistaBps > PLAT_MAX_BPS) revert Params();
        analistaBps = _analistaBps; refBps = _refBps; emit Reparto(_analistaBps, _refBps);
    }
    function setMinimos(uint256 senal, uint256 mes, uint256 anio) external soloOwner {
        if (mes == 0 || mes > MAX_USD || senal > MAX_USD || anio > MAX_USD) revert Params();
        minUSD = [senal, mes, anio]; emit Minimos(senal, mes, anio);
    }
    function setLicencia(uint256 _licenciaUSD, uint256 _refUSD) external soloOwner {
        if (_licenciaUSD == 0 || _licenciaUSD > MAX_USD || _refUSD > _licenciaUSD) revert Params();
        licenciaUSD = _licenciaUSD; licenciaRefUSD = _refUSD; emit LicenciaPrecio(_licenciaUSD, _refUSD);
    }
    function setStaking(address a) external soloOwner { staking = a; emit Conexion("staking", a); }
    function setOraculo(address a) external soloOwner { if (a == address(0)) revert Params(); oraculo = a; emit Conexion("oraculo", a); }
    function setContabilidad(address a) external soloOwner { contabilidad = a; emit Conexion("contabilidad", a); }
    function setUsdt(address a) external soloOwner { usdt = a; emit Conexion("usdt", a); }
    function setPausa(bool p) external soloOwner { pausado = p; emit Pausa(p); }
    function setAnalistaBloqueado(address analista, bool v) external soloOwner { analistas[analista].bloqueado = v; emit AnalistaBloqueado(analista, v); }

    function proponerOwner(uint8 cual, address propuesto) external soloOwner {
        if (propuesto == address(0) || (cual != 1 && cual != 2)) revert Params();
        if (cual == 1) owner1Propuesto = propuesto; else owner2Propuesto = propuesto;
        emit OwnerPropuesto(cual, propuesto);
    }
    function aceptarOwner(uint8 cual) external {
        if (cual == 1) {
            if (msg.sender != owner1Propuesto) revert NoAutorizado();
            address ant = owner1; owner1 = msg.sender; owner1Propuesto = address(0);
            if (ant != owner2) esOwner[ant] = false; esOwner[msg.sender] = true;
            emit OwnerCambiado(1, ant, msg.sender);
        } else if (cual == 2) {
            if (msg.sender != owner2Propuesto) revert NoAutorizado();
            address ant = owner2; owner2 = msg.sender; owner2Propuesto = address(0);
            if (ant != owner1) esOwner[ant] = false; esOwner[msg.sender] = true;
            emit OwnerCambiado(2, ant, msg.sender);
        } else revert Params();
    }

    receive() external payable {}
}
