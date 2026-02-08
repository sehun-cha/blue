import { SuiObjectChange, BalanceChange, SuiEvent, SuiClient } from '@mysten/sui/client';
import { SuinsClient } from '@mysten/suins';
import { Transaction, TransactionData, UpgradePolicy } from '@mysten/sui/transactions';
import { SuiWriter } from '../sui/write';

export enum TransactionType {
  TRANSFER = 'Transfer',
  MOVE_CALL = 'MoveCall',
  SPLIT_COIN = 'SplitCoins',
  MERGE_COINS = 'MergeCoins',
  PUBLISH = 'Publish',
  UPGRADE = 'Upgrade',
  CALL = 'Call',
  TRANSFER_SUI = 'TransferSui',
  TRANSFER_OBJECT = 'TransferObjects',
  REGISTER_NAME = 'RegisterName',
  RENEW_NAME = 'RenewName',
  SET_TARGET = 'SetTarget',
  SET_DEFAULT_NAME = 'SetDefaultName',
  CREATE_SUBNAME = 'CreateSubname',
  EDIT_SUBNAME_SETUP = 'EditSubnameSetup',
  EXTEND_SUBNAME_EXPIRATION = 'ExtendSubnameExpiration',
  CREATE_LEAF_SUBNAME = 'CreateLeafSubname',
  REMOVE_LEAF_SUBNAME = 'RemoveLeafSubname',
  SET_USER_DATA = 'SetUserData',
  BURN_EXPIRED_NAME = 'BurnExpiredName',
  CREATE_POOL = 'CreatePool',
}

export interface IPTB {
  tx: Transaction;
  commands: any[];
  client: SuiWriter;

  init(): void;
  addPlugin(print?: boolean): void;
  setSender(sender: string): void;
  setGasBudget(gasBudget: number): void;
  getTx(): Transaction;
  getData(): TransactionData;
  getCommands(): any[];
  getSuiClient(): SuiClient;
  getSuinsClient(): SuinsClient;
  remove(index: number): void;
  transferSui(to: string, amount: number): Promise<void>;
  transferObjects(to: string, objectIds: string[]): Promise<void>;
  splitCoin(coinId: string, amounts: number[]): Promise<void>;
  mergeCoins(destinationCoinId: string, coinIds: string[]): Promise<void>;
  moveCall(
    packageId: string,
    module: string,
    func: string,
    args: string[],
    typeArgs: string[],
  ): Promise<void>;
  moveView(
    packageId: string,
    module: string,
    func: string,
    args: string[],
    typeArgs: string[],
  ): Promise<any>;
  publishPackage(
    sender: string,
    packagePath: string,
  ): Promise<{ packageName: string; moduleNames: string[] }>;
  upgradePackage(
    packagePath: string,
    packageId: string,
    upgradeCapId: string,
    upgradePolicy?: UpgradePolicy,
  ): Promise<{ packageName: string; moduleNames: string[] }>;
}

export interface TransferSuiCommand {
  type: TransactionType.TRANSFER_SUI;
  to: string;
  amount: number;
}

export interface TransferObjectCommand {
  type: TransactionType.TRANSFER_OBJECT;
  objects: string[];
  to: string;
}

export interface MoveCallCommand {
  type: TransactionType.MOVE_CALL;
  packageId: string;
  module: string;
  function: string;
  args: string[];
}

export interface SplitCoinCommand {
  type: TransactionType.SPLIT_COIN;
  coinId: string;
  amounts: number[];
}

export interface MergeCoinsCommand {
  type: TransactionType.MERGE_COINS;
  destinationCoinId: string;
  coinIds: string[];
}
export interface PublishCommand {
  type: TransactionType.PUBLISH;
  package: string;
  modules: string[];
}

export interface UpgradeCommand {
  type: TransactionType.UPGRADE;
  packageId: string;
  upgradeCapId: string;
  upgradePolicy: UpgradePolicy;
}

export interface RegisterNameCommand {
  type: TransactionType.REGISTER_NAME;
  name: string;
  sender: string;
  years: number;
}

export interface RenewNameCommand {
  type: TransactionType.RENEW_NAME;
  nftId: string;
  years: number;
  sender: string;
}

export interface SetTargetCommand {
  type: TransactionType.SET_TARGET;
  nftId: string;
  address: string;
}

export interface SetDefaultNameCommand {
  type: TransactionType.SET_DEFAULT_NAME;
  name: string;
  sender: string;
}

export interface CreateSubNameCommand {
  type: TransactionType.CREATE_SUBNAME;
  parentNftId: string;
  subName: string;
  expirationMs: number;
  allowChildCreation: boolean;
  allowTimeExtension: boolean;
  sender: string;
}

export interface EditSubNameSetupCommand {
  type: TransactionType.EDIT_SUBNAME_SETUP;
  name: string;
  parentNftId: string;
  allowChildCreation: boolean;
  allowTimeExtension: boolean;
}

export interface ExtendSubNameExpirationCommand {
  type: TransactionType.EXTEND_SUBNAME_EXPIRATION;
  nftId: string;
  expirationMs: number;
}

export interface CreateLeafSubNameCommand {
  type: TransactionType.CREATE_LEAF_SUBNAME;
  parentNftId: string;
  name: string;
  targetAddress: string;
}

export interface RemoveLeafSubNameCommand {
  type: TransactionType.REMOVE_LEAF_SUBNAME;
  parentNftId: string;
  name: string;
}

export interface SetUserDataCommand {
  type: TransactionType.SET_USER_DATA;
  nftId: string;
  key: string;
  value: string;
  isSubname: boolean;
}

export interface BurnExpiredNameCommand {
  type: TransactionType.BURN_EXPIRED_NAME;
  nftId: string;
  isSubname: boolean;
}

export interface CreatePoolCommand {
  type: TransactionType.CREATE_POOL;
  baseCoinKey: string;
  quoteCoinKey: string;
  tickSize: number;
  lotSize: number;
  minSize: number;
}

export interface TransactionOptions {
  network?: string;
  keyName?: string;
  password?: string;
  gas?: string; // Gas object ID
  gasBudget?: number;
  dryRun?: boolean;
  waitForCompletion?: boolean;
  waitTimeout?: number;
  gasObject?: string; // Duplicate of gas? Prefer one.
}

// Define structured error information
export enum TransactionErrorCode {
  UNKNOWN = 'UNKNOWN',
  SIGNATURE_ERROR = 'SIGNATURE_ERROR', // Incorrect key, password, key doesn't own gas/inputs
  INSUFFICIENT_GAS = 'INSUFFICIENT_GAS',
  OBJECT_NOT_FOUND = 'OBJECT_NOT_FOUND',
  PACKAGE_NOT_FOUND = 'PACKAGE_NOT_FOUND',
  MODULE_NOT_FOUND = 'MODULE_NOT_FOUND',
  FUNCTION_NOT_FOUND = 'FUNCTION_NOT_FOUND',
  TYPE_ERROR = 'TYPE_ERROR', // Arg mismatch, type arg mismatch
  NETWORK_ERROR = 'NETWORK_ERROR', // Connection refused, fetch failed
  SIMULATION_FAILURE = 'SIMULATION_FAILURE', // Dry run specific issues
  INVALID_ADDRESS = 'INVALID_ADDRESS',
  INVALID_OBJECT_ID = 'INVALID_OBJECT_ID',
  // Add more specific codes based on common Sui Move aborts or framework errors
  MOVE_ABORT = 'MOVE_ABORT',
}

export interface TransactionError {
  code: TransactionErrorCode;
  message: string; // Original error message from Sui/service
  hint?: string; // Optional user-friendly hint
}

export interface TransactionResult {
  success: boolean;
  digest?: string;
  status?: string; // 'success' | 'failure' | 'simulated'
  gasUsed?: {
    computationCost: string;
    storageCost: string;
    storageRebate: string;
    nonRefundableStorageFee: string;
  };
  objectChanges?: SuiObjectChange[]; // Use imported type
  balanceChanges?: BalanceChange[]; // Use imported type
  events?: SuiEvent[]; // Use imported type
  recommendations?: Array<{ message: string; action: string }>;
  errors?: TransactionError[]; // Use the structured error type
}

export interface SimulationResult {
  success: boolean;
  estimatedGasCost?: {
    computationCost: string;
    storageCost: string;
    storageRebate: string;
    nonRefundableStorageFee: string;
  };
  errors?: TransactionError[]; // Use structured errors here too
}

export interface GasAnalysisResult {
  computation: number;
  storage: number;
  rebate: number;
  total: number;
  recommendations?: {
    message: string;
    action: string;
  }[];
}

export interface PackageInfo {
  projectName: string;
  packageId: string;
  network: string;
  version: string;
}

export interface DeploymentOptions {
  network?: string;
  keyName?: string;
  gas?: string;
  gasBudget?: number;
  skipCompile?: boolean;
  verbose?: boolean;
  password?: string;
  projectName?: string;
  metadata?: Record<string, any>;
}
