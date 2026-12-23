// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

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


// ===== @openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol =====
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


// ===== contracts/analisis/AnalisisPagos.sol =====
/*═══════════════════════════════════════════════════════════════════════════
  AnalisisPagos — suscripción de la sección ANÁLISIS de DecFreedom (BSC, BNB)
  ═══════════════════════════════════════════════════════════════════════════
  Qué hace (y nada más):
  · COBRA la suscripción de la sección Análisis en BNB (precio fijado en USD y
    convertido con el OraculoPrecios ya desplegado). DOS planes: MENSUAL (30 días,
    12 USD) y ANUAL (365 días, 100 USD). Precios editables por el owner.
  · "PAGA UNA, USA TODAS": una sola suscripción abre TODA la sección. No hay
    claves por servicio: tieneAcceso(wallet) es verdadero o falso para todo.
  · ACUMULA DÍAS: nuevoVencimiento = max(ahora, vencimientoActual) + díasComprados.
    Nunca se pierden días pagados (renovar antes de vencer suma).
  · MÚLTIPLOS: cada múltiplo del precio compra otro periodo completo (200 USD en el
    plan anual = 2 años; 24 USD en el mensual = 60 días). Solo se devuelve el pico
    que no llega a otro periodo. Tope de 10 periodos por transacción.
  · LISTA BLANCA (colaboradores): 11 wallets QUEMADAS en el código, con acceso
    gratis de por vida desde el bloque del despliegue, más las que el owner
    agregue después con setColaborador / setColaboradores (fácil desde Remix o
    BSCScan). Solo el owner. Las quemadas no se pueden quitar.
  · REFERIDOS: el referidor de una wallet se fija UNA vez y no se sobreescribe;
    prohibido auto referirse; el reparto lo decide el contrato (el front no puede
    inyectar quién cobra). El referidor cobra en CADA pago de sus referidos.
  · REPARTO de cada cobro: refBps al referidor (20% por defecto, ajustable 0..30%)
    y el resto a los dos owners a partes iguales. Sin referidor, TODO a los owners.
    El pago sale en la misma transacción que firma el usuario (no custodial).
  · OWNERS: dos destinos (hoy pueden ser la misma wallet). Cambio en dos pasos
    (proponer + aceptar). Los owners NO pagan: tienen acceso total.
  · Conectado a CONTABILIDAD (reporta cada cobro). NO se conecta a staking.
  · Proxy UUPS (OpenZeppelin 5, ERC-7201): actualizable por el owner SIN espera.
  · Sin keeper, sin backend: el front solo lee el contrato por RPC.

  Seguridad: pragma fijo, no reentrada, pausa de emergencia, envíos con gas
  acotado y saldo retirable de respaldo, tope de referido en el código, storage
  append-only con __gap para futuros upgrades. El contrato nunca retiene BNB
  salvo lo que un destinatario no haya podido recibir (saldoRetirable).

  Nota de despliegue: Contabilidad debe autorizar a este contrato como reportador
  (si no, reportar() falla en silencio y el cobro sigue funcionando igual).
═══════════════════════════════════════════════════════════════════════════*/




// Oráculo ya desplegado del ecosistema (OraculoPrecios). precioUSD(address(0)) = USD por 1 BNB (18 dec).
interface IOraculoA { function precioUSD(address token) external view returns (uint256); }
interface IContabilidadA { function reportar(address wallet, bytes32 servicio, uint256 generadoUSD, uint256 aStakingUSD, uint256 aOwnersUSD) external; }

contract AnalisisPagos is Initializable, UUPSUpgradeable, ReentrancyGuardUpgradeable {

    /*──────────────── Constantes (no ocupan storage) ────────────────*/
    bytes32 public constant CLAVE_CONT  = keccak256("analisis");   // clave del servicio en Contabilidad
    uint256 public constant BPS         = 10000;
    uint256 public constant REF_MAX_BPS = 3000;                     // tope duro: el referidor nunca más del 30%
    uint8   public constant PLAN_MES    = 1;
    uint8   public constant PLAN_ANIO   = 2;
    uint256 public constant DIAS_MES    = 30;
    uint256 public constant DIAS_ANIO   = 365;
    uint256 public constant MAX_PERIODOS = 10;                     // tope por transacción: 10 meses o 10 años de golpe (protege errores de dedo)

    /* Colaboradores QUEMADOS: acceso gratis de por vida a toda la sección Análisis.
       Activos desde el primer bloque, sin alta manual, y no se pueden quitar.
       (Formato checksum EIP-55: el compilador rechaza cualquier errata.) */
    address public constant COLAB_1  = 0xd5612c29d030dc4E03D0C958a4Fff08102dA9445;
    address public constant COLAB_2  = 0x5eE98F3Efc048A653b2B5b0562A9126C0f340F8a;
    address public constant COLAB_3  = 0x223Df56FaACE1334F0CbC26c49005931542BDFb9;
    address public constant COLAB_4  = 0xa232B017b19D0248cdaE37C2Ca6EDE4fd9EAdC6f;
    address public constant COLAB_5  = 0x7cad80c983031FDFA7baEE8688579F010fC10fb2;
    address public constant COLAB_6  = 0xb189EE0c178c3C2B8A8efadABD894AE92B088404;
    address public constant COLAB_7  = 0xeEBfeE99Fc69407C0AF5C47494353eF13B66E8DD;
    address public constant COLAB_8  = 0x97e01a1C430E0cC826AcA6e9BE643721e45BCA7d;
    address public constant COLAB_9  = 0x6F3928326f082029236321f033425Dda881CfA4f;
    address public constant COLAB_10 = 0xffd086E57954c2c9fB24e8dc85D9A33eF0eEa826;
    address public constant COLAB_11 = 0xbcA282673DDB7bf98A7355226C75FCb2e7D62127;

    /*──────────────── Storage (APPEND ONLY: nunca reordenar ni cambiar tipos) ────────────────*/
    address public owner1;
    address public owner2;
    address public owner1Propuesto;                    // cambio de owner en dos pasos
    address public owner2Propuesto;
    mapping(address => bool) public esOwner;

    address public oraculo;
    address public contabilidad;
    bool    public pausado;

    mapping(uint8 => uint256) public precioUSD;        // plan => precio en USD (18 dec). 12e18 = 12 USD
    uint256 public refBps;                             // parte del cobro al referidor (2000 = 20%)

    mapping(address => uint256) public expira;         // wallet => timestamp de vencimiento de la suscripción
    mapping(address => address) public referidoDe;     // wallet => quién la trajo (se fija una vez)
    mapping(address => uint256) public ganadoRef;      // referidor => BNB total ganado (estadística)
    mapping(address => uint256) public refContar;      // referidor => nº de wallets que trajo
    mapping(address => bool)    public colaboradorExtra; // colaboradores agregados por el owner (además de los 11 quemados)
    mapping(address => uint256) public saldoRetirable; // BNB que un destinatario no pudo recibir (lo retira él)

    uint256 public ingresoBNB;                         // BNB cobrado en total (estadística)
    uint256 public suscripciones;                      // nº de pagos cobrados (estadística)

    uint256[40] private __gap;                         // espacio para futuros upgrades (consumir desde aquí)

    /*──────────────── Eventos ────────────────*/
    event Suscripcion(address indexed wallet, uint8 indexed plan, uint256 periodos, uint256 pagadoWei, uint256 expira);
    event Reparto(address indexed wallet, address indexed referidor, uint256 aReferidor, uint256 aOwner1, uint256 aOwner2);
    event ReferidoFijado(address indexed wallet, address indexed referidor);
    event ColaboradorCambiado(address indexed wallet, bool permitido);
    event PrecioCambiado(uint8 indexed plan, uint256 usd);
    event RefBpsCambiado(uint256 bps);
    event OwnerPropuesto(uint8 indexed cual, address propuesto);
    event OwnerCambiado(uint8 indexed cual, address anterior, address nuevo);
    event Pausa(bool pausado);
    event Retiro(address indexed quien, uint256 monto);
    event ConexionCambiada(string cual, address direccion);

    /*──────────────── Errores ────────────────*/
    error NoAutorizado();
    error Params();
    error Plan();
    error Oraculo();
    error PagoInsuf();
    error Pausado();
    error YaTieneAcceso();
    error Fija();
    error Cantidad();

    modifier soloOwner() { if (!esOwner[msg.sender]) revert NoAutorizado(); _; }
    modifier activo() { if (pausado) revert Pausado(); _; }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() { _disableInitializers(); }

    /** _owner1 y _owner2: los dos destinos del reparto (pueden ser hoy la misma wallet).
        _oraculo: OraculoPrecios (USD por BNB). _contabilidad: contrato Contabilidad (puede ser 0 y fijarse después). */
    function initialize(address _owner1, address _owner2, address _oraculo, address _contabilidad) external initializer {
        if (_owner1 == address(0) || _owner2 == address(0) || _oraculo == address(0)) revert Params();
        __UUPSUpgradeable_init();
        __ReentrancyGuard_init();
        owner1 = _owner1; owner2 = _owner2;
        esOwner[_owner1] = true; esOwner[_owner2] = true;
        oraculo = _oraculo; contabilidad = _contabilidad;
        precioUSD[PLAN_MES]  = 12e18;    // 12 USD / 30 días
        precioUSD[PLAN_ANIO] = 100e18;   // 100 USD / 365 días
        refBps = 2000;                    // 20% al referidor; el resto 40% / 40% a los owners
        emit OwnerCambiado(1, address(0), _owner1);
        emit OwnerCambiado(2, address(0), _owner2);
    }

    /* Upgrade: solo el owner, SIN espera. */
    function _authorizeUpgrade(address) internal override soloOwner {}

    /*═══════════ Lecturas (lo que usa el front) ═══════════*/

    /** Días que compra cada plan. */
    function diasDe(uint8 plan) public pure returns (uint256) {
        if (plan == PLAN_MES) return DIAS_MES;
        if (plan == PLAN_ANIO) return DIAS_ANIO;
        return 0;
    }

    /** Precio del plan en wei de BNB, al cambio del oráculo. 0 si no se puede cotizar. */
    function priceWei(uint8 plan) public view returns (uint256) {
        uint256 usd = precioUSD[plan];
        if (usd == 0 || oraculo == address(0)) return 0;
        try IOraculoA(oraculo).precioUSD(address(0)) returns (uint256 p) {
            if (p == 0) return 0;
            return usd * 1e18 / p;          // USD(18) * 1e18 / (USD por BNB, 18) = wei
        } catch { return 0; }
    }

    /** ¿Está en la lista blanca? (las 11 quemadas o cualquiera agregada por el owner) */
    function esColaborador(address w) public view returns (bool) {
        return w == COLAB_1 || w == COLAB_2 || w == COLAB_3 || w == COLAB_4 || w == COLAB_5 || w == COLAB_6
            || w == COLAB_7 || w == COLAB_8 || w == COLAB_9 || w == COLAB_10 || w == COLAB_11 || colaboradorExtra[w];
    }

    /** Acceso gratis permanente: owners y colaboradores. */
    function esGratis(address w) public view returns (bool) { return esOwner[w] || esColaborador(w); }

    /** LA pregunta del front: ¿puede usar la sección Análisis ahora mismo? */
    function tieneAcceso(address w) external view returns (bool) {
        return esGratis(w) || expira[w] > block.timestamp;
    }

    /** Vencimiento de la suscripción. Gratis (owner/colaborador) => infinito. */
    function expiraDe(address w) public view returns (uint256) {
        if (esGratis(w)) return type(uint256).max;
        return expira[w];
    }

    /** Segundos que quedan (0 si vencida). Gratis => infinito. */
    function segundosRestantes(address w) public view returns (uint256) {
        if (esGratis(w)) return type(uint256).max;
        uint256 e = expira[w];
        return e > block.timestamp ? e - block.timestamp : 0;
    }

    /** Días que quedan, redondeando hacia arriba (1 si queda menos de un día pero sigue activa). Gratis => infinito. */
    function diasRestantes(address w) external view returns (uint256) {
        uint256 s = segundosRestantes(w);
        if (s == type(uint256).max) return s;
        return (s + 86399) / 86400;
    }

    /*═══════════ Suscribirse (cobro) ═══════════*/

    function subscribe(uint8 plan) external payable { _subscribe(plan, address(0)); }

    /** Igual, pero fija tu referidor la primera vez (del enlace ?ref=0x...). Si ya tienes, se ignora. */
    function subscribe(uint8 plan, address referidor) external payable { _subscribe(plan, referidor); }

    function _subscribe(uint8 plan, address referidor) internal activo nonReentrant {
        if (esGratis(msg.sender)) revert YaTieneAcceso();          // owners y colaboradores no pagan
        uint256 dias = diasDe(plan);
        if (dias == 0) revert Plan();
        uint256 precio = priceWei(plan);
        if (precio == 0) revert Oraculo();
        // MÚLTIPLOS: cuántos periodos completos cubre lo enviado (mínimo 1, tope MAX_PERIODOS).
        uint256 n = msg.value / precio;
        if (n == 0) revert PagoInsuf();
        if (n > MAX_PERIODOS) n = MAX_PERIODOS;
        uint256 cobro = precio * n;
        _fijarRef(msg.sender, referidor);

        // ACUMULACIÓN: lo que quedaba se suma a lo comprado. Nunca se pierden días.
        uint256 base = expira[msg.sender];
        if (base < block.timestamp) base = block.timestamp;
        uint256 nuevo = base + dias * n * 86400;
        expira[msg.sender] = nuevo;
        ingresoBNB += cobro; suscripciones += n;
        emit Suscripcion(msg.sender, plan, n, cobro, nuevo);

        _repartir(msg.sender, cobro);
        _reportar(msg.sender, cobro);
        if (msg.value > cobro) _enviarSeguro(msg.sender, msg.value - cobro);   // devuelve solo el pico que no llega a otro periodo
    }

    /*═══════════ Reparto: refBps al referidor (si hay), resto 50/50 a los owners ═══════════*/
    function _repartir(address quien, uint256 monto) internal {
        if (monto == 0) return;
        address ref = referidoDe[quien];
        uint256 aRef = (ref != address(0)) ? monto * refBps / BPS : 0;
        uint256 pool = monto - aRef;
        uint256 a1 = pool / 2;
        uint256 a2 = pool - a1;
        if (aRef > 0) { _enviarSeguro(ref, aRef); unchecked { ganadoRef[ref] += aRef; } }
        _enviarSeguro(owner1, a1);
        _enviarSeguro(owner2, a2);
        emit Reparto(quien, ref, aRef, a1, a2);
    }

    /* Envío con gas acotado: si el destino no acepta BNB, queda en saldoRetirable (nunca bloquea el cobro). */
    function _enviarSeguro(address a, uint256 m) internal {
        if (m == 0 || a == address(0)) return;
        (bool ok,) = payable(a).call{value: m, gas: 30000}("");
        if (!ok) saldoRetirable[a] += m;
    }

    /** Retira lo que no se te pudo enviar en su momento. */
    function retirar() external nonReentrant {
        uint256 m = saldoRetirable[msg.sender];
        if (m == 0) revert Cantidad();
        saldoRetirable[msg.sender] = 0;
        (bool ok,) = payable(msg.sender).call{value: m}("");
        require(ok, "retiro");
        emit Retiro(msg.sender, m);
    }

    /* Contabilidad: reporta el cobro en USD. Nunca bloquea el cobro si falla. */
    function _reportar(address wallet, uint256 montoBNB) internal {
        if (contabilidad == address(0)) return;
        uint256 usd = _bnbAUsd(montoBNB);
        if (usd == 0) return;
        uint256 usdRef = (referidoDe[wallet] != address(0)) ? usd * refBps / BPS : 0;
        try IContabilidadA(contabilidad).reportar(wallet, CLAVE_CONT, usd, 0, usd - usdRef) {} catch {}
    }
    function _bnbAUsd(uint256 bnb) internal view returns (uint256) {
        if (oraculo == address(0) || bnb == 0) return 0;
        try IOraculoA(oraculo).precioUSD(address(0)) returns (uint256 p) { return bnb * p / 1e18; } catch { return 0; }
    }

    /* Referido: se fija una sola vez; nunca uno mismo; nunca se sobreescribe. */
    function _fijarRef(address wallet, address referidor) internal {
        if (referidoDe[wallet] != address(0)) return;          // ya tiene: no se cambia
        if (referidor == address(0) || referidor == wallet) return;
        referidoDe[wallet] = referidor;
        unchecked { refContar[referidor] += 1; }
        emit ReferidoFijado(wallet, referidor);
    }

    /*═══════════ Administración (solo owner) ═══════════*/

    /** Agregar (true) o quitar (false) una wallet de la lista blanca. Las 11 quemadas no se tocan. */
    function setColaborador(address w, bool permitido) external soloOwner { _setColab(w, permitido); }

    /** Varias de golpe (Remix/BSCScan: ["0x..","0x.."], true). */
    function setColaboradores(address[] calldata ws, bool permitido) external soloOwner {
        for (uint256 i = 0; i < ws.length; i++) _setColab(ws[i], permitido);
    }
    function _setColab(address w, bool permitido) internal {
        if (w == address(0)) revert Params();
        if (_esQuemado(w)) revert Fija();
        colaboradorExtra[w] = permitido;
        emit ColaboradorCambiado(w, permitido);
    }
    function _esQuemado(address w) internal pure returns (bool) {
        return w == COLAB_1 || w == COLAB_2 || w == COLAB_3 || w == COLAB_4 || w == COLAB_5 || w == COLAB_6
            || w == COLAB_7 || w == COLAB_8 || w == COLAB_9 || w == COLAB_10 || w == COLAB_11;
    }

    /** Precio de un plan en USD (18 dec). 12e18 = 12 USD. */
    function setPrecio(uint8 plan, uint256 usd) external soloOwner {
        if (diasDe(plan) == 0 || usd == 0) revert Params();
        precioUSD[plan] = usd;
        emit PrecioCambiado(plan, usd);
    }

    /** Parte del referidor en bps (2000 = 20%). Tope 30% en el código. */
    function setRefBps(uint256 bps) external soloOwner {
        if (bps > REF_MAX_BPS) revert Params();
        refBps = bps;
        emit RefBpsCambiado(bps);
    }

    function setOraculo(address a) external soloOwner { if (a == address(0)) revert Params(); oraculo = a; emit ConexionCambiada("oraculo", a); }
    function setContabilidad(address a) external soloOwner { contabilidad = a; emit ConexionCambiada("contabilidad", a); }
    function setPausa(bool p) external soloOwner { pausado = p; emit Pausa(p); }

    /* Cambio de owner en DOS pasos: el owner propone, la nueva wallet acepta. Así una dirección mal escrita no deja el contrato huérfano. */
    function proponerOwner1(address nuevo) external soloOwner { if (nuevo == address(0)) revert Params(); owner1Propuesto = nuevo; emit OwnerPropuesto(1, nuevo); }
    function proponerOwner2(address nuevo) external soloOwner { if (nuevo == address(0)) revert Params(); owner2Propuesto = nuevo; emit OwnerPropuesto(2, nuevo); }
    function aceptarOwner1() external { if (msg.sender != owner1Propuesto) revert NoAutorizado(); _cambiarOwner(1, msg.sender); }
    function aceptarOwner2() external { if (msg.sender != owner2Propuesto) revert NoAutorizado(); _cambiarOwner(2, msg.sender); }
    function _cambiarOwner(uint8 cual, address nuevo) internal {
        address viejo = (cual == 1) ? owner1 : owner2;
        if (cual == 1) { owner1 = nuevo; owner1Propuesto = address(0); } else { owner2 = nuevo; owner2Propuesto = address(0); }
        // el viejo deja de ser owner solo si ya no ocupa el otro puesto
        if (viejo != owner1 && viejo != owner2) esOwner[viejo] = false;
        esOwner[nuevo] = true;
        emit OwnerCambiado(cual, viejo, nuevo);
    }

    /* No se acepta BNB suelto: todo entra por subscribe(). */
    receive() external payable { revert Cantidad(); }
}
