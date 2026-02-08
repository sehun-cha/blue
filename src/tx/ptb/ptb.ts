import { Transaction, TransactionObjectInput, UpgradePolicy } from '@mysten/sui/transactions';
import * as TX_TYPES from '../types';
import { SuiMoveNormalizedFunction } from '@mysten/sui/client';
import { execSync } from 'child_process';
import { parseMovePackage } from '../../utils/parse';
import { BoxDisplayUtil } from '../../utils/display';
import { getMvrPlugin, getResolution, printPackageReadmeLinks } from '../mvr';
import { SuinsTransaction } from '@mysten/suins';
import { CoinConfig } from '@mysten/suins/dist/cjs/types';
import { SuiWriter } from '../../sui/write';
import { PureTypeName } from '@mysten/sui/dist/cjs/bcs/pure';
import { getFullnodeUrl } from '@mysten/sui/client';
import { fromHex } from '@mysten/sui/utils';

// Programmable Transaction Block
export class PTB implements TX_TYPES.IPTB {
  tx: Transaction;
  commands: any[];
  client: SuiWriter;
  suinsTx?: SuinsTransaction;

  /**
   * Creates a new Programmable Transaction Block instance
   * @param client BlueC instance for interacting with the Sui blockchain
   */
  constructor(client: SuiWriter) {
    this.tx = new Transaction();
    this.commands = [];
    this.client = client;
    this.addPlugin(true);

    if (this.client.nsClient) {
      this.suinsTx = new SuinsTransaction(this.client.nsClient, this.tx);
    }
  }

  /**
   * Initializes a new transaction and clears commands
   */
  init() {
    const sender = this.tx.getData()?.sender ?? '';
    if (!sender || sender === '') {
      throw new Error('Transaction sender is not set');
    }
    this.tx = new Transaction();
    this.tx.setSender(sender);
    this.commands = [];
    this.addPlugin();
    console.log('');
  }

  addPlugin(print?: boolean) {
    if (this.getSuiClient().network === 'mainnet' || this.getSuiClient().network === 'testnet') {
      const network = this.getSuiClient().network as 'mainnet' | 'testnet';
      const staticPlugin = getMvrPlugin(network);
      this.tx.addSerializationPlugin(staticPlugin);
      if (print) {
        console.log(`🌀  Added MVR plugin for ${network}`);
        printPackageReadmeLinks(network);
      }
    }
  }

  /**
   * Removes a command at the specified index
   * @param index The index of the command to remove (1-based)
   */
  remove(index: number) {
    this.commands.splice(index - 1, 1);
  }

  /**
   * Sets the sender address for the transaction
   * @param sender The sender's address
   */
  setSender(sender: string) {
    this.tx.setSender(sender);
  }

  /**
   * Gets the current transaction object
   * @returns The transaction object
   */
  getTx() {
    return this.tx;
  }

  /**
   * Gets the transaction data
   * @returns The transaction data
   */
  getData() {
    return this.tx.getData();
  }

  /**
   * Gets the list of commands in the transaction
   * @returns The array of commands
   */
  getCommands() {
    return this.commands;
  }

  /**
   * Gets the Sui client
   * @returns The Sui client
   */
  getSuiClient() {
    return this.client.client;
  }

  /**
   * Gets the Sui client
   * @returns The Sui client
   */
  getSuinsClient() {
    return this.client.nsClient;
  }

  /**
   * Sets the gas budget for the transaction
   * @param gasBudget The gas budget in MIST
   */
  setGasBudget(gasBudget: number) {
    this.tx.setGasBudget(gasBudget);
  }

  /**
   * Transfers SUI to a recipient
   * @param to The recipient's address
   * @param amount The amount of SUI to transfer in MIST
   * @throws Error if validation fails
   */
  async transferSui(to: string, amount: number) {
    const command: TX_TYPES.TransferSuiCommand = {
      type: TX_TYPES.TransactionType.TRANSFER_SUI,
      to: to,
      amount: amount,
    };
    await this.addTx(command, async () => {
      this.validateAddress(to);

      if (typeof amount !== 'number' || amount <= 0) {
        throw new Error('Invalid amount. Must be a positive number.');
      }

      const [coin] = this.tx.splitCoins(this.tx.gas, [amount]);
      this.tx.transferObjects([coin], to);
    });
  }

  /**
   * Transfers objects to a recipient
   * @param to The recipient's address
   * @param objectIds Array of object IDs to transfer
   * @throws Error if validation fails
   */
  async transferObjects(to: string, objectIds: string[]) {
    const command: TX_TYPES.TransferObjectCommand = {
      type: TX_TYPES.TransactionType.TRANSFER_OBJECT,
      objects: objectIds,
      to: to,
    };
    await this.addTx(command, async () => {
      this.validateAddress(to);
      const validObjectIds = this.validateObjectIds(objectIds);

      // Create object references
      const objects = validObjectIds.map((id: string) => this.tx.object(id));

      this.tx.transferObjects(objects, to);
    });
  }

  /**
   * Merges multiple coins into a destination coin
   * @param destinationCoinId The ID of the destination coin
   * @param coinIds Array of coin IDs to merge
   * @throws Error if validation fails
   */
  async mergeCoins(destinationCoinId: string, coinIds: string[]) {
    const command: TX_TYPES.MergeCoinsCommand = {
      type: TX_TYPES.TransactionType.MERGE_COINS,
      destinationCoinId: destinationCoinId,
      coinIds: coinIds,
    };
    await this.addTx(command, async () => {
      this.validateAddress(destinationCoinId);
      const validCoinIds = this.validateObjectIds(coinIds, 'Coin');

      // Create object references
      const destCoin = this.tx.object(destinationCoinId);
      const coins = validCoinIds.map((id) => this.tx.object(id));

      this.tx.mergeCoins(destCoin, coins);
    });
  }

  /**
   * Splits a coin into multiple coins of specified amounts
   * @param coinId The ID of the coin to split
   * @param amounts Array of amounts for each new coin
   * @param count Optional number of equal parts to split into
   * @throws Error if validation fails
   */
  async splitCoin(coinId: string, amounts: number[] | bigint[], count?: number) {
    const command: TX_TYPES.SplitCoinCommand = {
      type: TX_TYPES.TransactionType.SPLIT_COIN,
      coinId: coinId,
      amounts: amounts as number[],
    };
    await this.addTx(command, async () => {
      this.validateAddress(coinId);

      // Handle specific amounts
      if (!Array.isArray(amounts) || amounts.length === 0) {
        throw new Error('Amounts must be a non-empty array of numbers');
      }

      // Create the actual transaction command
      const coinObject = this.tx.object(coinId);

      const [coins] = await this.tx.splitCoins(coinObject, amounts);
      await this.tx.transferObjects([coins], this.tx.getData().sender ?? '');
    });
  }

  /**
   * Calls a Move function that executes on-chain
   * @param packageId The package ID containing the module
   * @param module The module name
   * @param func The function name
   * @param args Array of function arguments
   * @param typeArgs Optional type arguments for generic functions
   * @throws Error if function execution fails
   */
  async moveCall(
    packageId: string,
    module: string,
    func: string,
    args: string[],
    typeArgs: string[] = [],
  ) {
    const command: TX_TYPES.MoveCallCommand = {
      type: TX_TYPES.TransactionType.MOVE_CALL,
      packageId: packageId,
      module: module,
      function: func,
      args: args,
    };

    await this.addTx(command, async () => {
      const normalizedId = this.getNormalizedId(packageId);

      // Get function information
      const functionInfo = await this.getFunctionInfo(normalizedId, module, func);
      if (!functionInfo) {
        throw new Error(`Function ${packageId}::${module}::${func} not found`);
      }

      // Convert arguments
      const convertedArgs =
        args.length > 0 ? this.convertArguments(this.tx, args, functionInfo.parameters) : [];

      // Call function with original packageId to use MVR resolution
      const result = await this.tx.moveCall({
        target: `${normalizedId}::${module}::${func}`,
        arguments: convertedArgs,
        typeArguments: typeArgs,
      });

      // Process result - if the return value exists and doesn't have drop ability, transfer to sender
      if (functionInfo.return && functionInfo.return.length > 0) {
        // Check if the return value is an object
        const isObjectReturn = functionInfo.return.some(
          (type: any) => typeof type === 'object' && type !== null && 'Struct' in type,
        );

        if (isObjectReturn) {
          // Check if the returned object has key ability (has UID)
          // Replace forEach with Promise.all to properly wait for all async operations
          await Promise.all(
            functionInfo.return.map(async (type: any) => {
              if (type.Struct) {
                const structName = type.Struct.name;

                const normalizedStruct = await this.getSuiClient().getNormalizedMoveStruct({
                  package: normalizedId,
                  module: module,
                  struct: structName,
                });

                if (normalizedStruct.abilities.abilities.includes('Key')) {
                  // Get the sender address from the transaction
                  const sender = (await this.tx.getData()?.sender) ?? '';
                  if (!sender) {
                    throw new Error('Transaction sender is not set');
                  }
                  await this.tx.transferObjects([result], sender);

                  console.log(
                    `   ❗ Return value appears to be an object with key ability, transferring to sender`,
                  );
                }
              }
            }),
          );
        }
      }
    });
  }

  /**
   * Calls a Move function in view-only mode (does not modify state)
   * @param packageId The package ID containing the module
   * @param module The module name
   * @param func The function name
   * @param args Array of function arguments
   * @param typeArgs Optional type arguments for generic functions
   * @throws Error if function execution fails
   */
  async moveView(
    packageId: string,
    module: string,
    func: string,
    args: string[],
    typeArgs: string[] = [],
  ): Promise<any> {
    try {
      const normalizedId = this.getNormalizedId(packageId);
      // Get function information
      const functionInfo = await this.getFunctionInfo(normalizedId, module, func);
      if (!functionInfo) {
        throw new Error(`Function ${packageId}::${module}::${func} not found`);
      }

      // Convert arguments
      const convertedArgs =
        args.length > 0 ? this.convertArguments(this.tx, args, functionInfo.parameters) : [];

      // Call function
      const sender = this.tx.getData()?.sender ?? '';

      await this.tx.moveCall({
        target: `${normalizedId}::${module}::${func}`,
        arguments: convertedArgs,
        typeArguments: typeArgs,
      });

      const result = await this.getSuiClient().devInspectTransactionBlock({
        transactionBlock: this.tx,
        sender: sender,
        additionalArgs: {
          showRawTxnDataAndEffects: true,
          skipChecks: true,
        },
      });

      if (result.error) {
        this.init();
        throw new Error(result.error);
      }

      const executionResult = result.results;
      if (executionResult) {
        const returnValues = executionResult[executionResult.length - 1].returnValues;
        if (returnValues) {
          const rows: [string, string, string?][] = [];

          // Process each return value asynchronously
          const processedValues = await Promise.all(
            returnValues.map(async (returnValue: [number[], string], index: number) => {
              const [value, type] = await this.formatReturnValue(returnValue);
              return { index, value, type };
            }),
          );

          // Create display rows from processed values
          processedValues.forEach(({ index, value, type }) => {
            // Add header row with return index and type
            rows.push([`Return[${index}]`, `type: ${type}`, '']);

            // Format the value as pretty JSON
            const formattedValue = BoxDisplayUtil.formatAsPrettyJson(value);
            const jsonLines = formattedValue.split('\n');

            // Add each line of the formatted JSON as a separate row
            jsonLines.forEach((line, i) => {
              const valueLine = i === 0 ? `value: ${line}` : `       ${line}`;
              rows.push(['', valueLine, 'yellow']);
            });

            // Add empty row for separation between multiple return values
            if (index < processedValues.length - 1) {
              rows.push(['', '', '']);
            }
          });

          BoxDisplayUtil.displayBox('Move View', rows);

          return processedValues;
        } else {
          console.log('No return values');
        }
      }

      await this.init();
    } catch (error) {
      throw error;
    }
  }

  /**
   * Publishes a Move package to the blockchain
   * @param sender The sender's address
   * @param packagePath Path to the package directory
   * @returns Object containing package name and module names
   * @throws Error if package compilation or publishing fails
   */
  async publishPackage(
    sender: string,
    packagePath: string,
  ): Promise<{ packageName: string; moduleNames: string[] }> {
    const { modules, dependencies } = this.buildMovePackage(
      packagePath,
      this.client.client.network,
    );

    const [upgradeCap] = this.tx.publish({ modules, dependencies });
    this.tx.transferObjects([upgradeCap], sender);

    const parsedPackage = parseMovePackage(packagePath);

    const command: TX_TYPES.PublishCommand = {
      type: TX_TYPES.TransactionType.PUBLISH,
      package: parsedPackage.packageName,
      modules: parsedPackage.moduleNames,
    };

    await this.simulate([command]);
    return parsedPackage;
  }

  /**
   * Upgrades an existing Move package
   * @param packagePath Path to the updated package directory
   * @param packageId The ID of the package to upgrade
   * @param upgradeCapId The ID of the upgrade capability
   * @param upgradePolicy Optional upgrade policy
   * @returns Object containing package name and module names
   * @throws Error if package upgrade fails
   */
  async upgradePackage(
    packagePath: string,
    packageId: string,
    upgradeCapId: string,
    upgradePolicy?: UpgradePolicy,
  ): Promise<{ packageName: string; moduleNames: string[] }> {
    const { modules, dependencies, digest } = this.buildMovePackage(
      packagePath,
      this.client.client.network,
    );

    upgradePolicy = upgradePolicy ?? UpgradePolicy.COMPATIBLE;

    const cap = this.tx.object(upgradeCapId);
    const ticket = this.tx.moveCall({
      target: '0x2::package::authorize_upgrade',
      arguments: [
        cap,
        this.tx.pure.u8(Number(upgradePolicy)),
        this.tx.pure.vector('u8', Array.from(Buffer.from(digest, 'hex'))),
      ],
    });

    const receipt = this.tx.upgrade({
      modules,
      dependencies,
      package: packageId,
      ticket,
    });

    this.tx.moveCall({
      target: '0x2::package::commit_upgrade',
      arguments: [cap, receipt],
    });
    const parsedPackage = parseMovePackage(packagePath);

    const command: TX_TYPES.UpgradeCommand = {
      type: TX_TYPES.TransactionType.UPGRADE,
      packageId: packageId,
      upgradeCapId: upgradeCapId,
      upgradePolicy: upgradePolicy,
    };

    await this.simulate([command]);

    return parsedPackage;
  }

  async addTx(command: any, func: () => Promise<any>) {
    const previousCommands = [...this.commands];

    try {
      await func();

      const result = await this.simulate([command]);

      if (result == false) {
        console.log('Simulation failed, restoring transaction state');

        this.init();

        for (const cmd of previousCommands) {
          switch (cmd.type) {
            case TX_TYPES.TransactionType.MOVE_CALL:
              await this.moveCall(cmd.packageId, cmd.module, cmd.function, cmd.args, cmd.typeArgs);
              break;

            case TX_TYPES.TransactionType.TRANSFER_SUI:
              await this.transferSui(cmd.to, cmd.amount);
              break;

            case TX_TYPES.TransactionType.TRANSFER_OBJECT:
              await this.transferObjects(cmd.to, cmd.objects);
              break;

            case TX_TYPES.TransactionType.SPLIT_COIN:
              await this.splitCoin(cmd.coinId, cmd.amounts);
              break;

            case TX_TYPES.TransactionType.MERGE_COINS:
              await this.mergeCoins(cmd.destinationCoinId, cmd.coinIds);
              break;

            default:
              console.log(`Unknown command type: ${cmd.type}, cannot restore`);
          }
        }

        console.log(`Successfully restored ${previousCommands.length} previous commands`);
      }
    } catch (error) {
      throw error;
    }
  }

  /**
   * Formats a return value based on its type
   * @param returnValue Return value from devInspectTransactionBlock
   * @returns Tuple of formatted value and its type
   */
  private async formatReturnValue(returnValue: [number[], string]): Promise<[any, string]> {
    const [value, type] = returnValue;
    switch (type) {
      case 'bool':
        return [value[0] === 1 ? true : false, 'bool'];

      case 'address':
        if (Array.isArray(value)) {
          // Convert byte array to hex string
          const hexString =
            '0x' +
            Array.from(value)
              .map((byte) => byte.toString(16).padStart(2, '0'))
              .join('');
          return [hexString, 'address'];
        }
        return [String(value), 'address'];

      case 'u8':
        return [this.parseUint(value, 0, 1), type];
      case 'u16':
        return [this.parseUint(value, 0, 2), type];
      case 'u32':
        return [this.parseUint(value, 0, 4), type];
      case 'u64':
        return [this.parseUint(value, 0, 8), type];
      case 'u128':
        return [this.parseUint(value, 0, 16), type];
      case 'u256':
        return [this.parseUint(value, 0, 32), type];
      case '0x1::string::String':
        try {
          // Move String is encoded as BCS: ULEB128 length + UTF-8 bytes
          const byteArray = new Uint8Array(value);

          // Read the length using ULEB128 decoding
          const { length, bytesRead } = this.decodeULEB128(byteArray, 0);

          // Extract the actual string bytes (skip the length bytes)
          const stringBytes = byteArray.slice(bytesRead, bytesRead + length);

          // Convert to string
          const decoder = new TextDecoder('utf-8');
          const stringValue = decoder.decode(stringBytes);

          return [stringValue, type];
        } catch (error) {
          // Fallback: try to decode as raw string
          try {
            const decoder = new TextDecoder('utf-8');
            const byteArray = new Uint8Array(value);
            const stringValue = decoder.decode(byteArray);
            return [stringValue, type];
          } catch (decodeError) {
            return [value.toString(), type];
          }
        }

      default:
        // Check if it's a vector type
        if (type.startsWith('vector<')) {
          const innerType = type.substring(7, type.length - 1); // Extract type inside vector<...>

          if (!Array.isArray(value)) {
            return [value, type];
          }

          // In SUI Move, the first element in the array represents the vector's length
          // So we need to skip it and process the actual data elements
          const vectorElements = value.slice(1);

          // Handle primitive type vectors
          if (
            innerType === 'u8' ||
            innerType === 'u16' ||
            innerType === 'u32' ||
            innerType === 'u64' ||
            innerType === 'u128' ||
            innerType === 'u256'
          ) {
            return [vectorElements.map((item) => (Array.isArray(item) ? item[0] : item)), type];
          }

          // Handle bool vector
          else if (innerType === 'bool') {
            return [
              vectorElements.map((item) => (Array.isArray(item) ? item[0] === 1 : item === 1)),
              type,
            ];
          }

          // Handle address vector
          else if (innerType === 'address') {
            return [
              vectorElements.map((item) => {
                if (Array.isArray(item)) {
                  return (
                    '0x' +
                    Array.from(item)
                      .map((byte) => byte.toString(16).padStart(2, '0'))
                      .join('')
                  );
                }
                return item;
              }),
              type,
            ];
          }

          // For other vector types, return the elements after the length
          return [vectorElements, type];
        } else if (type.includes('0x')) {
          // Handle custom types with format: 0x{package}::{module}::{name}
          // Split the type by "::" to extract package, module, and name

          if (type.includes('0x1::option::Option')) {
            // Extract inner type from Option<T>
            const startIndex = type.indexOf('<') + 1;
            const endIndex = type.lastIndexOf('>');
            const innerType = type.substring(startIndex, endIndex);

            if (value[0] === 1) {
              // Some(value) case - recursively format the inner value
              const innerValue = value.slice(1);
              const [formattedValue, _] = await this.formatReturnValue([innerValue, innerType]);
              return [formattedValue, type];
            } else {
              // None case
              return [null, type];
            }
          }

          const parts = type.split('::');

          if (parts.length === 3) {
            const packageId = parts[0]; // Package ID (0x...)
            const module = parts[1]; // Module name
            const name = parts[2]; // Type name

            // Parse the value based on its structure
            if (Array.isArray(value)) {
              // Find structure type for this object
              return await this.parseCustomType(value, packageId, module, name);
            }
          }
          return [value, type];
        }

        // For other types, just return the raw value and type
        return [JSON.stringify(value), type];
    }
  }

  /**
   * Builds a Move package and returns the bytecode
   * @param packagePath Path to the package directory
   * @returns Object containing modules, dependencies, and digest
   * @throws Error if package compilation fails or Sui CLI is not installed
   */
  private buildMovePackage(
    packagePath: string,
    network: string,
  ): { modules: any[]; dependencies: any[]; digest: string } {
    try {
      execSync(`sui client switch --env ${network}`, {
        encoding: 'utf-8',
      });
    } catch (error) {
      const errorMessage = (error as any).stdout?.toString();
      if (errorMessage.includes('Environment config not found for')) {
        console.warn(`\n⚠️  ${errorMessage}`);
        if (errorMessage.includes('Environment config not found')) {
          console.log(`💥  Environment config not found, creating new environment (${network})`);
          execSync(
            `sui client new-env --alias ${network} --rpc ${getFullnodeUrl(network as 'mainnet' | 'testnet' | 'devnet' | 'localnet')}`,
            {
              encoding: 'utf-8',
            },
          );
          execSync(`sui client switch --env ${network}`, {
            encoding: 'utf-8',
          });
        } else {
          throw error;
        }
      }
    }

    try {
      const result = JSON.parse(
        execSync(`sui move build --dump-bytecode-as-base64 --path ${packagePath}`, {
          encoding: 'utf-8',
        }),
      );
      return result;
    } catch (error) {
      if (error instanceof Error && error.message.includes('sui: command not found')) {
        console.error('\nError: Sui CLI is not installed or not in your PATH.');
        console.error('Please install Sui CLI by following the instructions at:');
        console.error('https://docs.sui.io/guides/developer/getting-started/sui-install');
        console.error('\nYou can install Sui using one of these methods:');
        console.error('- Homebrew (macOS/Linux): brew install sui');
        console.error('- Chocolatey (Windows): choco install sui');
        console.error(
          '- Or download binaries from GitHub: https://github.com/MystenLabs/sui/releases',
        );
      }
      throw error;
    }
  }

  /**
   * Simulates the transaction execution
   * @param command Optional array of commands to add to the transaction history
   * @returns Simulation result
   */
  async simulate(command?: any[]): Promise<any> {
    if (command) {
      this.commands.push(...command);
    }
    // const simulation = await simulateTransaction(this.getSuiClient(), this.tx);
    // if (!simulation.success) {
    //     console.error(`\n${RED}[Simulation failed]${RESET} ${simulation.errors?.[0]?.message}\n`);
    //     return false;
    // } else {
    //     if (command) {
    //         this.commands.push(...command);
    //     }
    // }

    // return simulation;
  }

  /**
   * Validates an address format
   * @param address The address to validate
   * @throws Error if the address is invalid
   */
  private validateAddress(address: string): void {
    if (!address || !address.startsWith('0x')) {
      throw new Error('Invalid address. Must start with 0x.');
    }
  }

  /**
   * Validates and filters object IDs
   * @param objectIds Array of object IDs to validate
   * @param errorPrefix Optional prefix for error messages
   * @returns Filtered array of valid object IDs
   * @throws Error if no valid object IDs are provided
   */
  private validateObjectIds(objectIds: string[], errorPrefix: string = 'Object'): string[] {
    if (!objectIds || !Array.isArray(objectIds) || objectIds.length === 0) {
      throw new Error(`${errorPrefix} IDs must be a non-empty array.`);
    }

    // Filter valid object IDs (must start with 0x)
    const validObjectIds = objectIds.filter((id) => id && id.startsWith('0x'));

    if (validObjectIds.length === 0) {
      throw new Error(
        `No valid ${errorPrefix.toLowerCase()} IDs provided. ${errorPrefix} IDs must start with 0x.`,
      );
    }

    return validObjectIds;
  }

  /**
   * Converts string arguments to their appropriate transaction argument types
   * @param transaction The transaction object
   * @param args Array of string arguments
   * @param parameterTypes Array of parameter type definitions
   * @returns Array of converted transaction arguments
   * @throws Error if argument conversion fails
   */
  private convertArguments(transaction: Transaction, args: string[], parameterTypes: any[]): any[] {
    // TxContext를 제외한 파라미터만 필터링
    const nonTxContextParams = parameterTypes.filter((type) => {
      return !(
        type.MutableReference !== undefined &&
        type.MutableReference.Struct &&
        type.MutableReference.Struct.name === 'TxContext'
      );
    });

    if (args.length !== nonTxContextParams.length) {
      throw new Error(
        `Argument count mismatch: Expected ${nonTxContextParams.length}, got ${args.length} (excluding TxContext)`,
      );
    }

    const result: any[] = [];
    let argIndex = 0;

    for (let i = 0; i < parameterTypes.length; i++) {
      const paramType = parameterTypes[i];

      // TxContext 파라미터는 건너뜀 (어느 위치에 있든)
      if (
        paramType.MutableReference !== undefined &&
        paramType.MutableReference.Struct &&
        paramType.MutableReference.Struct.name === 'TxContext'
      ) {
        continue;
      }

      // 인자 인덱스가 범위를 벗어나면 중단
      if (argIndex >= args.length) {
        break;
      }

      const arg = args[argIndex++];

      try {
        // In case of &mut or & reference type
        if (typeof paramType === 'object' && paramType !== null && 'Reference' in paramType) {
          // Extract actual type from reference type
          const refType = paramType.Reference;

          // If Object ID is provided, convert to the corresponding object reference
          if (arg.startsWith('0x') || (typeof refType === 'object' && refType.Struct)) {
            result.push(transaction.object(arg));
            continue;
          }
        }

        if (typeof paramType === 'object' && paramType !== null && 'Struct' in paramType) {
          const structType = paramType.Struct;
          if (structType.name === 'Option') {
            // Get the inner type from typeArguments
            const innerType = structType.typeArguments[0];
            let convertedArg: any = arg;
            // Convert string to appropriate type based on innerType
            if (typeof innerType === 'string') {
              if (arg.toLowerCase() === 'none') {
                convertedArg = null;
              } else {
                switch (innerType) {
                  case 'U128':
                  case 'U256':
                  case 'U64':
                    convertedArg = BigInt(arg);
                    break;
                  case 'U32':
                  case 'U16':
                  case 'U8':
                  case 'I64':
                  case 'I32':
                  case 'I16':
                  case 'I8':
                    convertedArg = parseInt(arg);
                    break;
                  case 'Bool':
                    convertedArg = arg === 'true' || arg === '1';
                    break;
                  case 'Address':
                    // Address remains as string
                    convertedArg = arg;
                    break;
                  default:
                    // For other types, try to parse as number first
                    if (!isNaN(Number(arg))) {
                      convertedArg = BigInt(arg);
                    }
                    break;
                }
              }
            } else if (typeof innerType === 'object' && innerType !== null) {
              // Handle complex types like Vector<U64>
              if ('Vector' in innerType) {
                const vectorType = innerType.Vector;
                if (typeof vectorType === 'string' && ['U64', 'U32', 'U16'].includes(vectorType)) {
                  convertedArg = arg.split(',').map((item) => BigInt(item.trim()));
                } else if (typeof vectorType === 'string' && ['U8'].includes(vectorType)) {
                  // Convert hex string to Uint8Array for vector<u8>
                  const hexString = arg.toString();
                  const cleanHex = hexString.startsWith('0x') ? hexString.slice(2) : hexString;
                  convertedArg = new Uint8Array(Buffer.from(cleanHex, 'hex'));
                } else {
                  convertedArg = arg.split(',').map((item) => item.trim());
                }
              }
            }

            result.push(
              transaction.pure.option(`${innerType}`.toLowerCase() as PureTypeName, convertedArg),
            );
            continue;
          } else if (structType.name === 'String') {
            result.push(transaction.pure.string(arg));
            continue;
          }
        }

        if (typeof paramType === 'string') {
          if (paramType === 'Bool') {
            result.push(transaction.pure.bool(arg.toLowerCase() === 'true'));
            continue;
          }
          if (paramType === 'U8') {
            result.push(transaction.pure.u8(parseInt(arg)));
            continue;
          }
          if (paramType === 'U16') {
            result.push(transaction.pure.u16(parseInt(arg)));
            continue;
          }
          if (paramType === 'U32') {
            result.push(transaction.pure.u32(parseInt(arg)));
            continue;
          }
          if (paramType === 'U64') {
            result.push(transaction.pure.u64(BigInt(arg)));
            continue;
          }
          if (paramType === 'U128') {
            result.push(transaction.pure.u128(BigInt(arg)));
            continue;
          }
          if (paramType === 'U256') {
            result.push(transaction.pure.u256(BigInt(arg)));
            continue;
          }
          if (paramType === 'Address') {
            result.push(transaction.pure.address(arg));
            continue;
          }
          if (paramType === 'String') {
            result.push(transaction.pure.string(arg));
            continue;
          }
        } else if (typeof paramType === 'object' && paramType !== null) {
          if ('Vector' in paramType) {
            const elementType = paramType.Vector;
            // Parse string array format - handle empty string as empty array
            const parsedArray = arg === '' || arg === '[]' ? [] : arg.split(',').map((item) => item.trim());

            if (!Array.isArray(parsedArray)) {
              throw new Error('Invalid array format for vector argument');
            }

            // Convert vector elements based on element type
            if (typeof elementType === 'string') {
              if (elementType === 'U8') {
                if (parsedArray.length === 0) {
                  result.push(transaction.pure.vector('u8', []));
                } else {
                let parsedParam = new TextEncoder().encode(parsedArray[0]);
                if (parsedArray[0].startsWith('0x')) {
                  const hexBytes = fromHex(parsedArray[0]);
                  parsedParam = new Uint8Array(hexBytes);
                }
                result.push(transaction.pure.vector('u8', Array.from(parsedParam)));
                }
                continue;
              } else if (
                elementType === 'U64' ||
                elementType === 'U128' ||
                elementType === 'U256'
              ) {
                result.push(
                  transaction.pure.vector(
                    elementType.toLowerCase() as PureTypeName,
                    parsedArray.map((item) => BigInt(item)),
                  ),
                );
                continue;
              } else if (elementType === 'U32' || elementType === 'U16' || elementType === 'U8') {
                result.push(
                  transaction.pure.vector(
                    elementType.toLowerCase() as PureTypeName,
                    parsedArray.map((item) => parseInt(item)),
                  ),
                );
                continue;
              } else if (elementType === 'Bool') {
                result.push(
                  transaction.pure.vector(
                    'bool',
                    parsedArray.map((item) =>
                      typeof item === 'string' ? item.toLowerCase() === 'true' : Boolean(item),
                    ),
                  ),
                );
                continue;
              } else if (elementType === 'Address') {
                result.push(transaction.pure.vector('address', parsedArray));
                continue;
              } else {
                continue;
              }
            } else if (typeof elementType === 'object' && elementType !== null) {
              if (elementType.Struct && elementType.Struct.name === 'String') {
                result.push(
                  transaction.pure.vector(
                    'string',
                    parsedArray.map((item) => item.toString()),
                  ),
                );
                continue;
              } else {
                result.push(parsedArray.map((item) => transaction.object(item)));
                continue;
              }
            } else {
              // For object vectors - assume all items are object IDs
              result.push(parsedArray.map((item) => transaction.object(item)));
              continue;
            }
          } else if ('Struct' in paramType) {
            // For struct parameters - assume it's an object ID
            result.push(transaction.object(arg));
            continue;
          } else {
            // For other object types - assume it's an object ID
            result.push(transaction.object(arg));
            continue;
          }
        }

        // Default handling - assume it's an object ID
        result.push(transaction.object(arg));
      } catch (conversionError: any) {
        throw new Error(
          `Error converting argument ${argIndex} ('${arg}') to type ${JSON.stringify(paramType)}: ${conversionError.message}`,
        );
      }
    }

    return result;
  }

  /**
   * Gets information about a Move function
   * @param packageId The package ID
   * @param module The module name
   * @param func The function name
   * @returns Function information including parameters and return types
   * @throws Error if function information cannot be retrieved
   */
  private async getFunctionInfo(
    packageId: string,
    module: string,
    func: string,
  ): Promise<SuiMoveNormalizedFunction> {
    try {
      // Get the module
      const normalizedObjectId = packageId.startsWith('0x') ? packageId : `0x${packageId}`;

      const objectInfo = await this.getSuiClient().getNormalizedMoveModule({
        package: normalizedObjectId,
        module: module,
      });

      if (!objectInfo || !objectInfo.exposedFunctions) {
        throw new Error(`Module ${module} not found in package ${packageId}`);
      }

      // Find the function
      const funcInfo = objectInfo.exposedFunctions[func];
      if (!funcInfo) {
        throw new Error(`Function ${func} not found in module ${packageId}::${module}`);
      }

      return funcInfo;
    } catch (error) {
      throw error;
    }
  }

  /**
   * Parses a custom Move type into a structured JSON object
   * @param value The raw value array (serialized binary data)
   * @param packageId The package ID
   * @param module The module name
   * @param typeName The type name
   * @returns Tuple of structured JSON representation and type name
   */
  private async parseCustomType(
    value: any[],
    packageId: string,
    module: string,
    typeName: string,
  ): Promise<[any, string]> {
    try {
      // Try to get the struct definition from the package
      const structInfo = await this.getSuiClient()
        .getNormalizedMoveStruct({
          package: packageId,
          module: module,
          struct: typeName,
        })
        .catch(() => null);

      // If we couldn't get the struct info or the value isn't an array, return as is
      if (!structInfo || !Array.isArray(value)) {
        return [value, `${packageId}::${module}::${typeName}`];
      }

      const jsonObject: Record<string, any> = {};
      const fullTypeName = `${packageId}::${module}::${typeName}`;

      // Generic object parsing based on struct fields
      if (structInfo && structInfo.fields) {
        // Track current position in the byte array
        let position = 0;

        // Process each field according to its type
        for (const field of structInfo.fields) {
          if (field.name && field.type) {
            // Check if we've reached the end of the byte array
            if (position >= value.length) {
              break;
            }

            // Parse field based on its type
            const [fieldValue, bytesRead] = await this.parseFieldValue(value, position, field.type);
            jsonObject[field.name] = fieldValue;
            position += bytesRead;
          }
        }

        return [JSON.stringify(jsonObject, null, 2), fullTypeName];
      }

      // If no specific parsing was possible, return a generic representation
      return [
        {
          _type: fullTypeName,
          _rawData: Array.from(value),
        },
        fullTypeName,
      ];
    } catch (error) {
      console.error(`Error parsing custom type: ${error}`);
      return [value, `${packageId}::${module}::${typeName}`];
    }
  }

  /**
   * Parses a field value from a byte array based on its type
   * @param bytes The byte array to parse from
   * @param position The current position in the byte array
   * @param fieldType The type of the field to parse
   * @returns Tuple of parsed value and number of bytes read
   */
  private async parseFieldValue(
    bytes: number[],
    position: number,
    fieldType: any,
  ): Promise<[any, number]> {
    // For simplicity, we'll handle a few common types
    // For a complete implementation, you'd need to handle all Move types

    if (typeof fieldType === 'string') {
      // Handle primitive types
      switch (fieldType) {
        case 'U8':
          return [bytes[position] || 0, 1];
        case 'U16':
          return [this.parseUint(bytes, position, 2), 2];
        case 'U32':
          return [this.parseUint(bytes, position, 4), 4];
        case 'U64':
          return [this.parseUint(bytes, position, 8), 8];
        case 'U128':
          return [this.parseUint(bytes, position, 16), 16];
        case 'U256':
          return [this.parseUint(bytes, position, 32), 32];
        case 'Bool':
          return [bytes[position] === 1, 1];
        case 'Address':
          // Address is 32 bytes in Sui
          const addrBytes = bytes.slice(position, position + 32);
          const addrHex =
            '0x' +
            Array.from(addrBytes)
              .map((byte) => byte.toString(16).padStart(2, '0'))
              .join('');
          return [addrHex, 32];
        default:
          // Unknown primitive type
          return [bytes.slice(position), bytes.length - position];
      }
    } else if (typeof fieldType === 'object' && fieldType !== null) {
      // Handle complex types
      if ('Struct' in fieldType && fieldType.Struct) {
        const structType = fieldType.Struct;

        // Handle UID type specifically (common in Sui objects)
        if (structType.name === 'UID') {
          // UID is 32 bytes
          const uidBytes = bytes.slice(position, position + 32);
          const uidHex =
            '0x' +
            Array.from(uidBytes)
              .map((byte) => byte.toString(16).padStart(2, '0'))
              .join('');
          return [{ id: uidHex }, 32];
        }

        // For custom struct types, attempt to recursively parse
        try {
          const structPackage = structType.package;
          const structModule = structType.module;
          const structName = structType.name;

          // Get the struct definition
          const nestedStructInfo = await this.getSuiClient()
            .getNormalizedMoveStruct({
              package: structPackage,
              module: structModule,
              struct: structName,
            })
            .catch(() => null);

          if (nestedStructInfo && nestedStructInfo.fields) {
            const nestedObject: Record<string, any> = {};
            let bytesRead = 0;

            // Process each field in the nested struct
            for (const field of nestedStructInfo.fields) {
              if (field.name && field.type) {
                const [fieldValue, fieldBytesRead] = await this.parseFieldValue(
                  bytes,
                  position + bytesRead,
                  field.type,
                );
                nestedObject[field.name] = fieldValue;
                bytesRead += fieldBytesRead;
              }
            }

            return [nestedObject, bytesRead];
          }
        } catch (e) {
          console.error(`Error parsing nested struct: ${e}`);
        }

        // If custom parsing failed, treat as raw bytes (32 bytes for simplicity)
        const structBytes = bytes.slice(position, position + 32);
        return [structBytes, 32];
      } else if ('Vector' in fieldType && fieldType.Vector) {
        // Try to parse vector type
        const elementType = fieldType.Vector;

        // First byte might indicate vector length
        if (position < bytes.length) {
          const length = bytes[position];
          const vecElements = [];
          let totalBytesRead = 1; // 1 byte for length

          // Parse each element
          for (let i = 0; i < length && position + totalBytesRead < bytes.length; i++) {
            const [element, bytesRead] = await this.parseFieldValue(
              bytes,
              position + totalBytesRead,
              elementType,
            );
            vecElements.push(element);
            totalBytesRead += bytesRead;
          }

          return [vecElements, totalBytesRead];
        }
      } else if ('Reference' in fieldType || 'MutableReference' in fieldType) {
        // For references, parse the underlying type
        const refType = fieldType.Reference || fieldType.MutableReference;
        return await this.parseFieldValue(bytes, position, refType);
      }
    }

    // Default case - return remaining bytes
    return [bytes.slice(position), bytes.length - position];
  }

  /**
   * Parses an unsigned integer from a byte array (little-endian)
   * @param bytes The byte array
   * @param position The starting position
   * @param byteLength The number of bytes to read (up to 16)
   * @returns The parsed integer as a BigInt or Number
   */
  private parseUint(bytes: number[], position: number, byteLength: number): bigint | number {
    let value = 0n;

    const endPos = Math.min(position + byteLength, bytes.length);
    for (let i = position; i < endPos; i++) {
      value += BigInt(bytes[i]) << BigInt(8 * (i - position));
    }

    // Convert to Number if it fits, otherwise keep as BigInt
    if (value <= BigInt(Number.MAX_SAFE_INTEGER)) {
      return Number(value);
    }
    return value;
  }

  /**
   * Gets the normalized package ID from the package ID with version
   * @param packageId The package ID with version
   * @returns The normalized package ID
   */
  private getNormalizedId(packageId: string): string {
    if (packageId.includes('@')) {
      const resolution = getResolution(this.getSuiClient().network as 'mainnet' | 'testnet');
      return resolution.packages[packageId as keyof typeof resolution.packages];
    }
    return packageId;
  }

  /**
   * Decodes ULEB128 encoded integer from byte array
   * @param bytes The byte array to decode from
   * @param offset The starting offset in the byte array
   * @returns Object containing the decoded length and number of bytes read
   */
  private decodeULEB128(bytes: Uint8Array, offset: number): { length: number; bytesRead: number } {
    let result = 0;
    let shift = 0;
    let bytesRead = 0;

    while (offset + bytesRead < bytes.length) {
      const byte = bytes[offset + bytesRead];
      bytesRead++;

      // Extract the lower 7 bits and add to result
      result |= (byte & 0x7f) << shift;

      // If MSB is 0, we're done
      if ((byte & 0x80) === 0) {
        break;
      }

      shift += 7;
    }

    return { length: result, bytesRead };
  }

  /**
   * Prepares payment configuration and coin for SUI Name Service transactions
   * @param payType The type of payment (sui, ns, usdc)
   * @param years Number of years (1-5)
   * @returns Object containing the coin configuration, coin object, and price info
   * @throws Error if any validation or retrieval fails
   */
  async prepareSuinsPayment(
    payType: string,
    years: number,
  ): Promise<{
    coinConfig: CoinConfig;
    coin: TransactionObjectInput;
    priceInfo: any;
  }> {
    if (!this.getSuinsClient()?.network) {
      throw new Error('Suins client not found');
    }

    payType = payType.toLowerCase();

    // Validate payment type and get coin config
    let coinConfig: CoinConfig;
    if (payType === 'sui') {
      coinConfig = this.getSuinsClient()?.config.coins.SUI;
    } else if (payType === 'ns') {
      coinConfig = this.getSuinsClient()?.config.coins.NS;
    } else if (payType === 'usdc') {
      coinConfig = this.getSuinsClient()?.config.coins.USDC;
    } else {
      throw new Error('Invalid pay type');
    }

    // Validate years
    if (!(years >= 1 && years <= 5)) {
      throw new Error('Invalid years. Specify a year from 1 to 5.');
    }

    // Get price info (required for SUI/NS)
    const priceInfo =
      coinConfig && payType.toLowerCase() !== 'usdc'
        ? await this.getSuinsClient()?.getPriceInfoObject(this.tx, coinConfig?.feed || '')
        : undefined;

    // Find available coins
    const sender = this.tx.getData()?.sender ?? '';
    const { data: coins } = await this.client.getCoins(sender);
    if (coins.length === 0) {
      console.log(`\n   No coins found for ${sender}\n`);
      throw new Error(`No coins found for ${sender}`);
    }

    const coinsByType: Record<string, { id: string; balance: bigint }> = {};

    // Find the highest balance coin for the given pay type
    if (coins.length > 0) {
      for (const coin of coins) {
        const coinTypeMap = {
          sui: '::sui::SUI',
          ns: '::ns::NS',
          usdc: '::usdc::USDC',
        };

        if (coin.coinType.includes(coinTypeMap[payType])) {
          const balance = BigInt(coin.balance);

          // Initialize the entry if it doesn't exist or update if the new balance is higher
          if (!coinsByType[payType] || balance > coinsByType[payType].balance) {
            coinsByType[payType] = {
              id: coin.coinObjectId,
              balance: balance,
            };
          }
        }
      }
    }

    if (!coinsByType[payType]) {
      throw new Error(`No ${payType} coin object found`);
    }

    return {
      coinConfig,
      coin: coinsByType[payType].id,
      priceInfo,
    };
  }
}
