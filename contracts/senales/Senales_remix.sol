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


// ===== contracts/senales/Senales.sol =====
/*═══════════════════════════════════════════════════════════════════════════
  Senales — mercado de señales de trading de DecFreedom (BSC, BNB)
  ═══════════════════════════════════════════════════════════════════════════
  Qué hace (y nada más):
  · Para dar de alta como ANALISTA hay que pagar una LICENCIA: 22 USD por SEMESTRE
    (180 días), convertidos a BNB por el OraculoPrecios. Se puede pagar varios
    semestres de golpe (múltiplos). Reparto de la licencia EN LA MISMA TRANSACCIÓN:
        · 2 USD (la parte `licenciaRefUSD`): si el analista entró por un enlace de
          REFERIDO, van a quien lo refirió; si no, van al contrato de STAKING. Si no
          hay referido NI staking fijado, esa parte se suma a los owners (no se traba).
        · 20 USD restantes: owner1 y owner2 al 50% (10 y 10).
    El analista fija SU propio precio mensual en USD (mínimo 1 USD) y lo cambia cuando
    quiere. La plataforma NO avala sus señales: lo deja claro el alta y el aviso.
  · Un usuario se SUSCRIBE a un analista pagando en BNB. 30 días; renovar suma días;
    múltiplos compran varios periodos. Reparto EN LA MISMA TRANSACCIÓN, no custodial:
        75% al analista al instante, 25% a la plataforma (owner1/owner2 50/50).
  · tieneAcceso(suscriptor, analista) es la pregunta del front: con acceso, el worker
    de lectura le entrega la señal completa; sin acceso, solo ve la tarjeta recortada.
  · Sin licencia vigente un analista no puede sellar señales ni recibir nuevas subs
    (sus suscriptores actuales conservan su acceso ya pagado hasta que venza).
  · SELLO on-chain opcional: sellarSenal() solo emite un evento (hash + hora, gas
    mínimo). Así el ranking de aciertos es verificable.
  · Libro público: lista de analistas, nº de suscriptores e ingresos por analista.
  · Conectado a Contabilidad: reporta SOLO lo que es ingreso de la plataforma (el 25%
    de las subs y los 20 USD de owners de cada licencia). La parte del analista y la
    parte de referido/staking NO son ingreso de la plataforma y no se reportan.
  · Owners cambiables: solo un owner propone, y únicamente el propuesto acepta.
  · Proxy UUPS (OpenZeppelin 5): actualizable por el owner SIN espera de 48 h.
  · Sin keeper, sin backend que maneje dinero: el front lee por RPC y el worker de
    señales solo LEE (nunca ejecuta ni custodia).

  Seguridad: pragma fijo, no reentrada, pausa de emergencia, envíos con gas acotado
  y saldo retirable de respaldo, tope de comisión de plataforma en el código (30%),
  tope de longitud de alias, storage append-only con __gap. El contrato nunca retiene
  BNB salvo lo que un destinatario no haya podido recibir (saldoRetirable).
═══════════════════════════════════════════════════════════════════════════*/




interface IOraculoS { function precioUSD(address token) external view returns (uint256); }   // USD por 1 BNB (18 dec) con address(0)
interface IContabilidadS { function reportar(address wallet, bytes32 servicio, uint256 generadoUSD, uint256 aStakingUSD, uint256 aOwnersUSD) external; }

contract Senales is Initializable, UUPSUpgradeable, ReentrancyGuardUpgradeable {

    bytes32 public constant CLAVE_CONT      = keccak256("senales");
    uint256 public constant BPS             = 10000;
    uint256 public constant PLAT_MAX_BPS    = 3000;      // la plataforma nunca más del 30% en el código
    uint256 public constant MIN_USD         = 1e18;      // precio mínimo de un analista: 1 USD
    uint256 public constant MAX_USD         = 100000e18; // tope sano: 100.000 USD
    uint256 public constant DIAS            = 30;        // periodo de suscripción
    uint256 public constant DIAS_LICENCIA   = 180;       // licencia: medio año (6 meses)
    uint256 public constant MAX_PERIODOS    = 24;        // tope subs por transacción (24 meses)
    uint256 public constant MAX_LIC_PERIODOS= 4;         // tope licencia por transacción (4 semestres = 2 años)
    uint256 public constant MAX_ALIAS       = 48;        // tope de longitud del alias (bytes)

    /*──────── Storage (APPEND ONLY: nunca reordenar ni cambiar tipos) ────────*/
    address public owner1;
    address public owner2;
    address public owner1Propuesto;
    address public owner2Propuesto;
    mapping(address => bool) public esOwner;

    address public oraculo;
    address public contabilidad;
    bool    public pausado;
    uint256 public plataformaBps;                     // parte de la plataforma en las subs (2500 = 25%)

    struct Analista {
        uint256 precioUSD;        // precio mensual en USD (18 dec). 0 = no registrado
        uint64  desde;            // alta
        uint64  licenciaExpira;   // vencimiento de la licencia (timestamp)
        uint32  nSenales;         // señales selladas (contador)
        bool    activo;           // el analista puede pausar sus ventas
        bool    bloqueado;        // el owner puede bloquear a un analista abusivo
        string  alias_;           // nombre visible que elige el analista
    }
    mapping(address => Analista) public analistas;
    address[] public listaAnalistas;

    // analista => suscriptor => vencimiento (timestamp)
    mapping(address => mapping(address => uint256)) public expira;
    mapping(address => uint256) public ingresoAnalistaBNB;   // BNB que se ha llevado el analista
    mapping(address => uint256) public nSuscriptores;        // nº de suscriptores distintos (histórico)
    mapping(address => mapping(address => bool)) private _yaContado;

    mapping(address => uint256) public saldoRetirable;       // BNB que un destinatario no pudo recibir
    uint256 public ingresoPlataformaBNB;                     // ingreso de la plataforma (estadística)
    uint256 public pagosTotales;                             // nº de cobros (estadística)

    // --- añadido al endurecer (licencia + staking); append-only ---
    address public staking;                                  // contrato de staking (destino del referido si no hubo referido)
    uint256 public licenciaUSD;                              // precio de la licencia (18 dec) = 22 USD
    uint256 public licenciaRefUSD;                           // parte de referido/staking (18 dec) = 2 USD

    uint256[37] private __gap;

    /*──────── Eventos ────────*/
    event AnalistaAlta(address indexed analista, uint256 precioUSD, string alias_);
    event AnalistaPrecio(address indexed analista, uint256 precioUSD);
    event AnalistaPerfil(address indexed analista, string alias_);
    event AnalistaActivo(address indexed analista, bool activo);
    event AnalistaBloqueado(address indexed analista, bool bloqueado);
    event LicenciaPagada(address indexed analista, uint256 periodos, uint256 pagadoWei, uint256 aReferido, uint256 aOwners, address destinoRef, uint256 expira);
    event Suscripcion(address indexed suscriptor, address indexed analista, uint256 periodos, uint256 pagadoWei, uint256 aAnalista, uint256 aPlataforma, uint256 expira);
    event SenalSellada(address indexed analista, uint256 indexed id, bytes32 hash, uint64 cuando);
    event Reparto(address indexed analista, uint256 aAnalista, uint256 aOwner1, uint256 aOwner2);
    event OwnerPropuesto(uint8 indexed cual, address propuesto);
    event OwnerCambiado(uint8 indexed cual, address anterior, address nuevo);
    event Conexion(string cual, address direccion);
    event PlataformaBps(uint256 bps);
    event LicenciaPrecio(uint256 licenciaUSD, uint256 refUSD);
    event Pausa(bool pausado);
    event Retiro(address indexed quien, uint256 monto);

    /*──────── Errores ────────*/
    error NoAutorizado(); error Params(); error Pausado(); error NoAnalista();
    error PrecioRango(); error Oraculo(); error PagoInsuf(); error Inactivo(); error Cantidad();
    error YaRegistrado(); error LicenciaVencida();

    modifier soloOwner() { if (!esOwner[msg.sender]) revert NoAutorizado(); _; }
    modifier activo() { if (pausado) revert Pausado(); _; }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() { _disableInitializers(); }

    function initialize(address _owner1, address _owner2, address _oraculo, address _contabilidad) external initializer {
        if (_owner1 == address(0) || _owner2 == address(0) || _oraculo == address(0)) revert Params();
        __UUPSUpgradeable_init();
        __ReentrancyGuard_init();
        owner1 = _owner1; owner2 = _owner2;
        esOwner[_owner1] = true; esOwner[_owner2] = true;
        oraculo = _oraculo; contabilidad = _contabilidad;
        plataformaBps  = 2500;                        // 25% plataforma / 75% analista
        licenciaUSD    = 22e18;                        // 22 USD / semestre
        licenciaRefUSD = 2e18;                         // 2 USD a referido o staking
        emit OwnerCambiado(1, address(0), _owner1);
        emit OwnerCambiado(2, address(0), _owner2);
    }

    function _authorizeUpgrade(address) internal override soloOwner {}

    /*═══════════ Analistas ═══════════*/

    /** Alta de analista: paga la LICENCIA (22 USD/semestre) y fija su precio mensual (USD, 18 dec)
        y su nombre visible. `referido` = quien lo invitó (0x0 si no entró por un enlace de referido). */
    function registrarAnalista(uint256 precioUSD, string calldata alias_, address referido) external payable activo nonReentrant {
        if (precioUSD < MIN_USD || precioUSD > MAX_USD) revert PrecioRango();
        uint256 la = bytes(alias_).length; if (la == 0 || la > MAX_ALIAS) revert Params();
        Analista storage a = analistas[msg.sender];
        if (a.precioUSD != 0) revert YaRegistrado();              // ya registrado: usar renovarLicencia
        (uint256 nper, uint256 cobro) = _calcLicencia();
        a.desde = uint64(block.timestamp);
        a.licenciaExpira = uint64(block.timestamp + DIAS_LICENCIA * nper * 86400);
        a.precioUSD = precioUSD; a.activo = true; a.alias_ = alias_;
        listaAnalistas.push(msg.sender);
        emit AnalistaAlta(msg.sender, precioUSD, alias_);
        _finLicencia(a.licenciaExpira, cobro, nper, referido);
    }

    /** Renovar/extender la licencia. Suma semestres al vencimiento actual. */
    function renovarLicencia(address referido) external payable activo nonReentrant {
        Analista storage a = analistas[msg.sender];
        if (a.precioUSD == 0) revert NoAnalista();
        (uint256 nper, uint256 cobro) = _calcLicencia();
        uint256 base = a.licenciaExpira; if (base < block.timestamp) base = block.timestamp;
        a.licenciaExpira = uint64(base + DIAS_LICENCIA * nper * 86400);
        _finLicencia(a.licenciaExpira, cobro, nper, referido);
    }

    function setPrecioAnalista(uint256 precioUSD) external {
        if (analistas[msg.sender].precioUSD == 0) revert NoAnalista();
        if (precioUSD < MIN_USD || precioUSD > MAX_USD) revert PrecioRango();
        analistas[msg.sender].precioUSD = precioUSD;
        emit AnalistaPrecio(msg.sender, precioUSD);
    }
    function setPerfil(string calldata alias_) external {
        if (analistas[msg.sender].precioUSD == 0) revert NoAnalista();
        uint256 la = bytes(alias_).length; if (la == 0 || la > MAX_ALIAS) revert Params();
        analistas[msg.sender].alias_ = alias_;
        emit AnalistaPerfil(msg.sender, alias_);
    }
    function setActivoAnalista(bool v) external {
        if (analistas[msg.sender].precioUSD == 0) revert NoAnalista();
        analistas[msg.sender].activo = v;
        emit AnalistaActivo(msg.sender, v);
    }

    /** Sello de una señal: solo emite un evento con el hash y la hora (gas mínimo).
        Requiere licencia vigente. `hash` = keccak256 del contenido de la señal que guarda el front. */
    function sellarSenal(bytes32 hash) external returns (uint256 id) {
        Analista storage a = analistas[msg.sender];
        if (a.precioUSD == 0) revert NoAnalista();
        if (a.bloqueado || !a.activo) revert Inactivo();
        if (a.licenciaExpira <= block.timestamp) revert LicenciaVencida();
        id = a.nSenales;
        unchecked { a.nSenales = uint32(id + 1); }
        emit SenalSellada(msg.sender, id, hash, uint64(block.timestamp));
    }

    /*═══════════ Lecturas ═══════════*/

    function numAnalistas() external view returns (uint256) { return listaAnalistas.length; }
    function esAnalista(address a) public view returns (bool) { return analistas[a].precioUSD != 0; }
    function licenciaValida(address a) public view returns (bool) { return analistas[a].licenciaExpira > block.timestamp; }
    function diasLicencia(address a) external view returns (uint256) {
        uint256 e = analistas[a].licenciaExpira;
        return e > block.timestamp ? (e - block.timestamp + 86399) / 86400 : 0;
    }

    /** Precio de la licencia en wei de BNB, al cambio del oráculo. 0 si no cotiza. */
    function precioLicenciaWei() public view returns (uint256) {
        if (oraculo == address(0)) return 0;
        try IOraculoS(oraculo).precioUSD(address(0)) returns (uint256 p) {
            if (p == 0) return 0;
            return licenciaUSD * 1e18 / p;
        } catch { return 0; }
    }

    /** Precio mensual del analista en wei de BNB, al cambio del oráculo. 0 si no cotiza o no existe. */
    function precioWei(address analista) public view returns (uint256) {
        uint256 usd = analistas[analista].precioUSD;
        if (usd == 0 || oraculo == address(0)) return 0;
        try IOraculoS(oraculo).precioUSD(address(0)) returns (uint256 p) {
            if (p == 0) return 0;
            return usd * 1e18 / p;
        } catch { return 0; }
    }

    /** ¿Puede el suscriptor ver AHORA las señales de ese analista? El propio analista siempre ve las suyas. */
    function tieneAcceso(address suscriptor, address analista) public view returns (bool) {
        if (suscriptor == analista) return true;
        if (esOwner[suscriptor]) return true;
        return expira[analista][suscriptor] > block.timestamp;
    }
    function segundosRestantes(address suscriptor, address analista) public view returns (uint256) {
        uint256 e = expira[analista][suscriptor];
        return e > block.timestamp ? e - block.timestamp : 0;
    }
    function diasRestantes(address suscriptor, address analista) external view returns (uint256) {
        uint256 s = segundosRestantes(suscriptor, analista);
        return s == 0 ? 0 : (s + 86399) / 86400;
    }

    /** Página del libro de analistas para el front. */
    function pagina(uint256 desde, uint256 n) external view returns (
        address[] memory addr, uint256[] memory precioUSD, uint256[] memory subs, uint256[] memory ingresoBNB, uint32[] memory senales, bool[] memory activos, string[] memory aliases
    ) {
        uint256 len = listaAnalistas.length;
        if (desde >= len) return (addr, precioUSD, subs, ingresoBNB, senales, activos, aliases);
        uint256 fin = desde + n; if (fin > len) fin = len; uint256 k = fin - desde;
        addr = new address[](k); precioUSD = new uint256[](k); subs = new uint256[](k);
        ingresoBNB = new uint256[](k); senales = new uint32[](k); activos = new bool[](k); aliases = new string[](k);
        for (uint256 i; i < k; i++) {
            address w = listaAnalistas[desde + i]; Analista storage a = analistas[w];
            addr[i] = w; precioUSD[i] = a.precioUSD; subs[i] = nSuscriptores[w];
            ingresoBNB[i] = ingresoAnalistaBNB[w]; senales[i] = a.nSenales;
            activos[i] = a.activo && !a.bloqueado && a.licenciaExpira > block.timestamp; aliases[i] = a.alias_;
        }
    }

    /*═══════════ Licencia (cobro) ═══════════*/

    function _calcLicencia() internal view returns (uint256 nper, uint256 cobro) {
        uint256 precioLic = precioLicenciaWei();
        if (precioLic == 0) revert Oraculo();
        nper = msg.value / precioLic;
        if (nper == 0) revert PagoInsuf();
        if (nper > MAX_LIC_PERIODOS) nper = MAX_LIC_PERIODOS;
        cobro = precioLic * nper;
    }

    /** Reparto de la licencia (estado ya actualizado antes de llamar). */
    function _finLicencia(uint256 expiraLic, uint256 cobro, uint256 nper, address referido) internal {
        uint256 refParte = cobro * licenciaRefUSD / licenciaUSD;
        address destinoRef = (referido != address(0) && referido != msg.sender) ? referido : staking;
        uint256 aOwners;
        if (destinoRef == address(0)) { refParte = 0; aOwners = cobro; }   // sin referido ni staking: todo a owners
        else aOwners = cobro - refParte;
        unchecked { ingresoPlataformaBNB += aOwners; pagosTotales += nper; }

        uint256 o1 = aOwners / 2;
        _enviarSeguro(owner1, o1);
        _enviarSeguro(owner2, aOwners - o1);
        if (refParte > 0) _enviarSeguro(destinoRef, refParte);
        emit Reparto(msg.sender, 0, o1, aOwners - o1);
        emit LicenciaPagada(msg.sender, nper, cobro, refParte, aOwners, destinoRef, expiraLic);

        _reportar(msg.sender, aOwners);                         // a Contabilidad: solo los 20 USD de owners son ingreso nuestro
        if (msg.value > cobro) _enviarSeguro(msg.sender, msg.value - cobro);
    }

    /*═══════════ Suscripción (cobro) ═══════════*/

    function suscribir(address analista) external payable activo nonReentrant {
        Analista storage a = analistas[analista];
        if (a.precioUSD == 0) revert NoAnalista();
        if (!a.activo || a.bloqueado) revert Inactivo();
        if (a.licenciaExpira <= block.timestamp) revert LicenciaVencida();   // sala sin licencia: no se vende
        if (analista == msg.sender) revert Params();              // un analista no se suscribe a sí mismo

        uint256 precio = precioWei(analista);
        if (precio == 0) revert Oraculo();
        uint256 nper = msg.value / precio;
        if (nper == 0) revert PagoInsuf();
        if (nper > MAX_PERIODOS) nper = MAX_PERIODOS;
        uint256 cobro = precio * nper;

        uint256 base = expira[analista][msg.sender];
        if (base < block.timestamp) base = block.timestamp;
        uint256 nuevo = base + DIAS * nper * 86400;
        expira[analista][msg.sender] = nuevo;
        if (!_yaContado[analista][msg.sender]) { _yaContado[analista][msg.sender] = true; unchecked { nSuscriptores[analista] += 1; } }

        // reparto 75/25 en la misma transacción
        uint256 aPlat = cobro * plataformaBps / BPS;
        uint256 aAnalista = cobro - aPlat;
        unchecked { ingresoAnalistaBNB[analista] += aAnalista; ingresoPlataformaBNB += aPlat; pagosTotales += nper; }

        _enviarSeguro(analista, aAnalista);
        uint256 o1 = aPlat / 2;
        _enviarSeguro(owner1, o1);
        _enviarSeguro(owner2, aPlat - o1);
        emit Reparto(analista, aAnalista, o1, aPlat - o1);
        emit Suscripcion(msg.sender, analista, nper, cobro, aAnalista, aPlat, nuevo);

        _reportar(msg.sender, aPlat);                             // a Contabilidad: solo la comisión de la plataforma es ingreso nuestro
        if (msg.value > cobro) _enviarSeguro(msg.sender, msg.value - cobro);
    }

    function _enviarSeguro(address a, uint256 m) internal {
        if (m == 0 || a == address(0)) return;
        (bool ok,) = payable(a).call{value: m, gas: 30000}("");
        if (!ok) saldoRetirable[a] += m;
    }
    function retirar() external nonReentrant {
        uint256 m = saldoRetirable[msg.sender];
        if (m == 0) revert Cantidad();
        saldoRetirable[msg.sender] = 0;
        (bool ok,) = payable(msg.sender).call{value: m}("");
        require(ok, "retiro");
        emit Retiro(msg.sender, m);
    }
    function _reportar(address wallet, uint256 platBNB) internal {
        if (contabilidad == address(0) || platBNB == 0) return;
        uint256 usd;
        try IOraculoS(oraculo).precioUSD(address(0)) returns (uint256 p) { usd = platBNB * p / 1e18; } catch { return; }
        if (usd == 0) return;
        try IContabilidadS(contabilidad).reportar(wallet, CLAVE_CONT, usd, 0, usd) {} catch {}
    }

    /*═══════════ Administración ═══════════*/
    function setPlataformaBps(uint256 bps) external soloOwner { if (bps > PLAT_MAX_BPS) revert Params(); plataformaBps = bps; emit PlataformaBps(bps); }
    function setLicencia(uint256 _licenciaUSD, uint256 _refUSD) external soloOwner {
        if (_licenciaUSD < MIN_USD || _licenciaUSD > MAX_USD || _refUSD > _licenciaUSD) revert Params();
        licenciaUSD = _licenciaUSD; licenciaRefUSD = _refUSD; emit LicenciaPrecio(_licenciaUSD, _refUSD);
    }
    function setStaking(address a) external soloOwner { staking = a; emit Conexion("staking", a); }
    function setOraculo(address a) external soloOwner { if (a == address(0)) revert Params(); oraculo = a; emit Conexion("oraculo", a); }
    function setContabilidad(address a) external soloOwner { contabilidad = a; emit Conexion("contabilidad", a); }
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
            address ant = owner1; esOwner[ant] = false; owner1 = msg.sender; esOwner[msg.sender] = true; owner1Propuesto = address(0);
            emit OwnerCambiado(1, ant, msg.sender);
        } else if (cual == 2) {
            if (msg.sender != owner2Propuesto) revert NoAutorizado();
            address ant = owner2; esOwner[ant] = false; owner2 = msg.sender; esOwner[msg.sender] = true; owner2Propuesto = address(0);
            emit OwnerCambiado(2, ant, msg.sender);
        } else revert Params();
    }

    receive() external payable {}
}
