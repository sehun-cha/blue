import { SuiMoveNormalizedModule } from '@mysten/sui/client';
import { SuiObject } from '../sui/read';

/**
 * Publish status
 */
export enum PublishStatus {
  PENDING = 'pending',
  SUCCESS = 'success',
  FAILURE = 'failure',
}

/**
 * Publish environment
 */
export enum PublishEnvironment {
  LOCAL = 'local',
  DEVNET = 'devnet',
  TESTNET = 'testnet',
  MAINNET = 'mainnet',
}

/**
 * Publish record
 */
export interface Package {
  /** Package ID */
  packageId: string;
  /** Package name */
  packageName: string;
  /** Transaction digest */
  digest: string;
  /** Owner address */
  owner: string;
  /** Deployed modules */
  modules: string[];
  /** Version */
  version: number;
  /** Upgrade capability ID */
  upgradeCapId: string;
  /** Publish environment */
  environment: string;
  /** Publish creation timestamp */
  createdAt: string;
}

export interface Module {
  /** Module name */
  name: string;
  /** Package ID */
  packageId: string;
  /** Version */
  version: number;
  /** ABI */
  abi: Abi[];
}

export interface FunctionCall {
  /** Function call ID */
  functionCallId: string;
  /** Package address */
  packageId: string;
  /** Version */
  version: number;
  /** Module name */
  moduleName: string;
  /** Function name */
  functionName: string;
  /** Is entry */
  isEntry: boolean;
  /** Type parameters */
  typeParameters: any;
  /** Created at */
  createdAt: string;
  /** Updated at */
  updatedAt: string;
}

export interface FunctionObjectArg {
  /** Arg ID */
  argId: string;
  /** Function call ID */
  functionCallId: string;
  /** Package ID */
  packageId: string;
  /** Module name */
  moduleName: string;
  /** Function name */
  functionName: string;
  /** Index */
  index: number;
  /** Parameter type */
  parameterType: string;
  /** Category */
  category: string;
  /** Is mutable */
  isMutable: boolean;
  /** Updated at */
  updatedAt: string;
  /** Version */
  version: number;
}

export interface Abi {
  /** Function or Struct name */
  name: string;
  /** Function or Struct type */
  type: string;
  /** Function or Struct inputs */
  inputs: Params[];
  /** Function or Struct outputs */
  outputs: Params[];
  /** Function or St visibility */
  visibility: string;
}

export interface Params {
  /** Parameter name */
  name: string;
  /** Parameter type */
  type: string;
}

/**
 * Database client interface
 * This interface defines the common methods that all database clients must implement
 */
export interface DBClient {
  /** Database type */
  type: string;
  /** Connection status */
  isConnected: boolean;
  /** Database host */
  host?: string;
  /** Database port */
  port?: number;
  /** Database name */
  database?: string;

  /** Close the database connection */
  close(): Promise<void>;

  /** Initialize database tables */
  initDatabase(): Promise<void>;

  /** Check if both packages and modules tables exist */
  tablesExist(): Promise<boolean>;

  // Package CRUD operations
  createPackage(pkg: Package): Promise<Package>;
  getPackage(packageId: string): Promise<Package | null>;
  getPackageByName(packageName: string): Promise<Package | null>;
  getPackageByNameAndVersion(packageName: string, version: number): Promise<Package | null>;
  getPackageIdOfModule(moduleName: string, network: string): Promise<string | null>;
  getAllPackages(): Promise<Package[]>;
  updatePackage(packageId: string, updates: Partial<Package>): Promise<Package | null>;
  deletePackage(packageId: string): Promise<boolean>;

  // Module CRUD operations
  createModule(module: Module, normalized: SuiMoveNormalizedModule): Promise<Module>;
  getModule(name: string, packageId: string): Promise<Module | null>;
  getModulesByPackage(packageId: string): Promise<Module[]>;
  getAllModules(): Promise<Module[]>;
  updateModule(name: string, packageId: string, updates: Partial<Module>): Promise<Module | null>;
  deleteModule(name: string, packageId: string): Promise<boolean>;

  // Function Call CRUD operations
  createFunctionCall(functionCall: FunctionCall): Promise<FunctionCall>;
  getFunctionCall(functionCallId: string): Promise<FunctionCall | null>;
  getAllFunctionCalls(): Promise<FunctionCall[]>;
  updateFunctionCall(
    functionCallId: string,
    updates: Partial<FunctionCall>,
  ): Promise<FunctionCall | null>;
  deleteFunctionCall(functionCallId: string): Promise<boolean>;

  // Function Object Arg CRUD operations
  createFunctionObjectArg(functionObjectArg: FunctionObjectArg): Promise<FunctionObjectArg>;
  getFunctionObjectArg(argId: string): Promise<FunctionObjectArg | null>;
  getFunctionArgsByFunctionName(
    packageId: string,
    moduleName: string,
    functionName: string,
    typeArgs?: string,
  ): Promise<Array<{ index: number; type: string; value: string[] }>>;
  getFunctionObjectArgsByFunctionCall(functionCallId: string): Promise<FunctionObjectArg[]>;
  getAllFunctionObjectArgs(): Promise<FunctionObjectArg[]>;
  updateFunctionObjectArg(
    argId: string,
    updates: Partial<FunctionObjectArg>,
  ): Promise<FunctionObjectArg | null>;
  deleteFunctionObjectArg(argId: string): Promise<boolean>;

  // Object CRUD operations
  insertObject(object: SuiObject, digest: string): Promise<void>;
}
