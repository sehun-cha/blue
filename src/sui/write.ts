import { SuiReader } from './read';
import { importKeystore, KeypairType } from '../keystore/keystore';
import { IPTB } from '../tx/types';
import { BoxDisplayUtil } from '../utils/display';
import { Colors } from '../utils/colors';
import { TransactionType } from '../tx/types';
import { promptInput } from '../utils/prompt';
import { saveTransactionToFile, saveTransactionWithSignatureToFile } from '../tx/serialize';

import { estimateGasBudget } from '../tx/simulate';
import { BlueLogger } from '../utils/logger';
import path from 'path';
import { Transaction, UpgradePolicy } from '@mysten/sui/transactions';
import { DBClient } from '../db/index';
import { Module, Package } from '../db/types';
import { parseMoveModule } from '../utils/parse';
import { UNSIGNED_TX_PATH, SIGNED_TX_PATH } from '../commands/console/const';
import { SuiTransactionBlockResponse } from '@mysten/sui/dist/cjs/client';
import { NSPTB } from '../tx/ptb/ns-ptb';
import { PTB } from '../tx/ptb/ptb';
export class SuiWriter extends SuiReader {
  keypair: KeypairType | null;
  sender: string;
  threshold: number;
  ptb: IPTB;
  db?: DBClient;
  logger: ReturnType<typeof BlueLogger.getLogger>;

  /**
   * Creates a new SuiWriter instance.
   * @param net Network to connect to
   * @param sender Sender address
   * @param threshold Threshold for keystore
   * @param db Optional MySQL client for database operations
   */
  constructor(
    net: string,
    sender: string,
    threshold: number,
    logger: ReturnType<typeof BlueLogger.getLogger>,
    db?: DBClient,
    url?: string,
  ) {
    super(net, url);
    this.keypair = null;
    this.sender = sender;
    this.threshold = threshold;

    if (net === 'mainnet' || net === 'testnet') {
      this.ptb = new NSPTB(this);
    } else {
      this.ptb = new PTB(this);
    }
    this.ptb.setSender(sender);
    this.logger = logger;
    this.db = db;
  }

  /**
   * Initializes a new transaction.
   */
  txInit() {
    this.ptb.init();
    this.ptb.setSender(this.sender);
  }

  /**
   * Checks if a keypair has been imported.
   * @returns True if keypair is imported, false otherwise
   */
  isImported(): boolean {
    return this.keypair !== null;
  }

  /**
   * Imports a keypair for transaction signing.
   * @param rl Readline interface or KeypairType
   * @throws Error if sender address doesn't match the imported keypair
   */
  async importKeypair(rl?: any) {
    if (rl && typeof rl.toSuiAddress === 'function') {
      this.keypair = rl;
    } else {
      this.keypair = await importKeystore(this.sender, this.threshold, rl);
    }

    if (this.keypair) {
      if (this.keypair?.toSuiAddress() !== this.sender) {
        throw new Error('Invalid sender address');
      }
    }

    console.log(`   - Successfully imported keypair: ${this.keypair?.toSuiAddress()}`);
  }

  /**
   * Saves transaction to a file.
   * @param rl Existing readline interface (if available for reuse)
   */
  async writeTx(rl?: any): Promise<void> {
    if (this.ptb.commands.length === 0) {
      return;
    }

    await this.printCommand();

    this.logger.debug(`🚢  Writing transaction...`);
    this.ptb.commands.forEach((command: any) => {
      this.logger.silly(`   - ${command.type}`);
    });

    const gasBudget = await this.getGasBudget(this.ptb.getTx(), rl);
    this.ptb.setGasBudget(gasBudget);

    const fileName = this.makeTxFileName();
    const filePath = path.join(UNSIGNED_TX_PATH, fileName + `.json`);

    await saveTransactionToFile(this.ptb.getTx(), filePath);
    this.logger.info(`💾  Unsigned transaction saved to ${filePath}\n`);

    const signTx = await promptInput('Sign the transaction? (y/n): ', rl);
    console.log('');

    if (signTx.toLowerCase() === 'y') {
      await this.printCommand();

      let signedTx = null;

      signedTx = await this.signTx(this.ptb.getTx(), rl);

      const executeTx = await promptInput('Execute this transaction? (y/n): ', rl);
      console.log('');
      if (executeTx.toLowerCase() === 'y') {
        await this.executeTx(signedTx.bytes, signedTx.signature);
      }
    }
  }

  /**
   * Signs a transaction with the imported keypair.
   * @param tx Transaction to sign
   * @returns Object containing transaction bytes and signature
   */
  async signTx(
    tx: Transaction,
    rl?: any,
  ): Promise<{ bytes: Uint8Array<ArrayBufferLike>; signature: string }> {
    let isImportedBefore = false;

    if (!this.isImported()) {
      const newKey = await importKeystore(this.sender, this.threshold, rl);
      this.keypair = newKey;
      isImportedBefore = true;
    }

    this.logger.debug(`✍️  Signing transaction...`);
    const bytes = await tx.build();
    const signature = (await this.keypair?.signTransaction(bytes))?.signature ?? '';
    if (signature === '') {
      this.logger.error('Failed to sign transaction');
      return {
        bytes: bytes,
        signature: '',
      };
    }
    let fileName = this.makeTxFileName();
    const filePath = path.join(SIGNED_TX_PATH, fileName + `.json`);

    await saveTransactionWithSignatureToFile(tx, signature, filePath);

    this.logger.info(`✅  Successfully signed transaction, signature: ${signature}`);
    this.logger.info(`💾  Signed transaction saved to ${filePath}\n`);

    if (isImportedBefore) {
      this.keypair = null;
    }

    return {
      bytes: bytes,
      signature: signature,
    };
  }

  /**
   * Executes a signed transaction.
   * @param bytes Transaction bytes
   * @param signature Transaction signature
   * @returns Object containing transaction response and status
   */
  async executeTx(
    bytes: Uint8Array<ArrayBufferLike>,
    signature: string,
  ): Promise<{ response: SuiTransactionBlockResponse; txStatus: SuiTransactionBlockResponse }> {
    const result = await this.client.executeTransactionBlock({
      transactionBlock: bytes,
      signature: signature,
    });

    // Add a delay of 3 seconds before proceeding
    this.logger.debug(`🔄  Executing transaction, Please wait 3 seconds... `);
    await new Promise((resolve) => setTimeout(resolve, 3000));

    const txStatus = await this.waitForTxConfirmation(result.digest);

    if (txStatus.checkpoint) {
      if (txStatus.effects?.status.status === 'success') {
        this.logger.info(`✅  Transaction executed: ${result.digest}`);
        await this.printTransaction(result.digest);
        await this.insertObjects(result.digest);
      } else {
        this.logger.error(`❌  Transaction failed: ${txStatus.errors}`);
      }
    }

    this.ptb.init();
    this.ptb.setSender(this.sender);

    return { response: result, txStatus: txStatus };
  }

  /**
   * Print transaction information by digest
   * @param digest The transaction digest
   */
  async insertObjects(digest: string): Promise<void> {
    try {
      const tx = await this.getTransaction(digest);

      // Display created objects if any
      if (tx.effects?.created && tx.effects.created.length > 0) {
        for (const obj of tx.effects.created) {
          try {
            if (obj.reference && obj.reference.objectId) {
              const objectId = obj.reference.objectId;
              const [suiObject] = await this.getObject([objectId]);

              await this.db?.insertObject(suiObject, digest);
              this.logger.info(`✅  Successfully inserted object to db: ${suiObject.id}`);
            }
          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            if (errorMessage.includes('duplicate key value')) {
              this.logger.info(`✅  Object already exists in db: ${obj.reference.objectId}`);
            } else {
              console.error(
                `❌  Failed to process object: ${error instanceof Error ? error.message : String(error)}`,
              );
            }
            continue; // Skip to next object
          }
        }
      }
    } catch (error) {
      console.error(
        `   Failed to insert objects to db: ${digest}: ${error instanceof Error ? error.message : String(error)}`,
      );
      console.log('');
    }
  }

  /**
   * Signs and executes a transaction immediately.
   * @param tx Transaction to execute
   * @returns Object containing transaction response and status
   */
  async executeTxImmediate(tx: Transaction, rl?: any) {
    const signedTx = await this.signTx(tx, rl);
    const result = await this.executeTx(signedTx.bytes, signedTx.signature);
    return result;
  }

  /**
   * Publishes a Move package.
   * @param packagePath Path to the package
   * @param rl Readline interface
   */
  async publishPackage(packagePath: string, rl?: any) {
    const parsedPackage = await this.ptb.publishPackage(this.sender, packagePath);

    this.logger.debug(
      `🚢  Publishing package: ${parsedPackage.packageName} - ${parsedPackage.moduleNames}`,
    );

    const gasBudget = await this.getGasBudget(this.ptb.getTx(), rl);
    this.ptb.setGasBudget(gasBudget);
    await this.printCommand();

    const sure = await promptInput('Are you sure to publish this package? (y/n): ', rl);
    if (sure.toLowerCase() === 'y') {
      const result = await this.executeTxImmediate(this.ptb.getTx(), rl);

      if (result.txStatus.effects?.status.status === 'success' && this.db?.isConnected) {
        await this.insertPackage(result, parsedPackage, packagePath);
      }
    }
  }

  /**
   * Upgrades an existing Move package.
   * @param packagePath Path to the package
   * @param packageId ID of the package to upgrade
   * @param upgradeCapId ID of the upgrade capability
   * @param upgradePolicy Optional upgrade policy
   * @param rl Readline interface
   */
  async upgradePackage(
    packagePath: string,
    packageId: string,
    upgradeCapId: string,
    upgradePolicy?: UpgradePolicy,
    rl?: any,
  ) {
    const parsedPackage = await this.ptb.upgradePackage(
      packagePath,
      packageId,
      upgradeCapId,
      upgradePolicy,
    );

    const gasBudget = await this.getGasBudget(this.ptb.getTx(), rl);
    this.ptb.setGasBudget(gasBudget);

    await this.printCommand();

    const sure = await promptInput('Are you sure to upgrade this package? (y/n): ', rl);
    if (sure.toLowerCase() === 'y') {
      const result = await this.executeTxImmediate(this.ptb.getTx(), rl);
      if (result.txStatus.effects?.status.status === 'success' && this.db?.isConnected) {
        await this.insertPackage(result, parsedPackage, packagePath);
      }
    }
  }

  /**
   * Polls to verify transaction confirmation status.
   * @param txDigest Transaction hash value
   * @param timeout Maximum wait time (ms), default is 10 seconds
   * @param interval Polling interval (ms), default is 1 second
   * @returns Confirmed transaction result
   */
  async waitForTxConfirmation(
    txDigest: string,
    timeout: number = 20000,
    interval: number = 1000,
  ): Promise<SuiTransactionBlockResponse> {
    // Start time for polling
    const startTime = Date.now();
    let duration = 0;

    // Polling function
    const checkStatus = async (): Promise<any> => {
      try {
        const txStatus = await this.getTransaction(txDigest);

        // Check if included in a checkpoint (final confirmation)
        if (txStatus.checkpoint !== undefined && txStatus.checkpoint !== null) {
          this.logger.info(`📍  Transaction confirmed in checkpoint ${txStatus.checkpoint}!`);
          return txStatus;
        }

        // Transaction processed but not yet included in a checkpoint
        if (txStatus.effects?.status?.status) {
          const status = txStatus.effects.status.status;

          // If failed, don't wait any longer
          if (status === 'failure') {
            return txStatus;
          }
        }

        // Check for timeout
        if (Date.now() - startTime > timeout) {
          this.logger.warn(`⏰  Timeout waiting for transaction ${txDigest} to be confirmed.`);
          return txStatus;
        }

        // If not confirmed yet, wait and try again
        await new Promise((resolve) => setTimeout(resolve, interval));
        duration += interval;
        this.logger.silly(
          `Waiting for transaction ${txDigest} to be confirmed, ${duration}ms elapsed...`,
        );
        return checkStatus();
      } catch (error) {
        // Retry on temporary errors, otherwise return error
        if (Date.now() - startTime <= timeout) {
          this.logger.warn(
            `Error checking transaction status: ${error instanceof Error ? error.message : String(error)}, retrying...`,
          );
          await new Promise((resolve) => setTimeout(resolve, interval));
          return checkStatus();
        } else {
          throw new Error(
            `⚠️  Failed to confirm transaction ${txDigest}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    };

    return checkStatus();
  }

  /**
   * Inserts package and module information into the database.
   * @param result Transaction result
   * @param parsedPackage Parsed package information
   * @param packagePath Path to the package
   * @private
   */
  private async insertPackage(
    result: { response: SuiTransactionBlockResponse; txStatus: any },
    parsedPackage: { packageName: string; moduleNames: string[] },
    packagePath: string,
  ) {
    if (this.db) {
      const publishedInfo = await this.getPublishedInfo(result.response.digest);
      const parsedModules = parseMoveModule(
        packagePath,
        publishedInfo.packageId,
        Number(publishedInfo.version),
      );
      const moduleNames = parsedModules.map((module: Module) => module.name);
      const packageInfo: Package = {
        packageId: publishedInfo.packageId,
        packageName: parsedPackage.packageName,
        version: Number(publishedInfo.version),
        digest: result.response.digest,
        owner: this.sender,
        modules: moduleNames,
        upgradeCapId: publishedInfo.upgradeCapId,
        environment: this.client.network,
        createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };

      try {
        await this.db?.createPackage(packageInfo);
      } catch (error) {
        this.logger.error(
          `❌  Failed to insert package to db: ${error instanceof Error ? error.message : String(error)}`,
        );
      }

      this.logger.info(
        `✅  Successfully inserted package to db: ${parsedPackage.packageName}(${packageInfo.packageId})`,
      );

      try {
        await Promise.all(
          parsedModules.map(async (module: Module) => {
            const objectInfo = await this.client.getNormalizedMoveModule({
              package: packageInfo.packageId,
              module: module.name,
            });

            const exposedFunctions = objectInfo.exposedFunctions;

            await this.storeExposedFunctions(packageInfo, module, exposedFunctions);

            return this.db?.createModule(module, objectInfo);
          }),
        );
        this.logger.info(
          `✅  Successfully inserted module to db: ${parsedModules.map((module) => module.name).join(', ')}`,
        );
      } catch (error) {
        this.logger.error(
          `❌  Failed to insert module to db: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      console.log('');
    }
  }

  /**
   * Retrieves information about a published package.
   * @param digest Transaction digest
   * @returns Object containing package ID, version, and upgrade capability ID
   */
  async getPublishedInfo(digest: string) {
    let packageId = '';
    let version = '';
    let upgradeCapId = '';

    try {
      const tx = await this.getTransaction(digest);

      if (
        (tx.effects?.created && tx.effects.created.length > 0) ||
        (tx.effects?.mutated && tx.effects.mutated.length > 0)
      ) {
        for (const obj of tx.effects?.created || []) {
          if (obj.reference && obj.reference.objectId) {
            const objectId = obj.reference.objectId;
            const [suiObject] = await this.getObject([objectId]);
            if (suiObject) {
              if (BoxDisplayUtil.formatType(suiObject.type) === 'UpgradeCap (package)') {
                upgradeCapId = suiObject.id;
              } else if (suiObject.type === 'package') {
                packageId = suiObject.id;
                version = suiObject.version;
              }
            }
          }
        }
        if (packageId === '' || upgradeCapId === '') {
          for (const obj of tx.effects?.mutated || []) {
            if (obj.reference && obj.reference.objectId) {
              const objectId = obj.reference.objectId;
              const [suiObject] = await this.getObject([objectId]);
              if (suiObject) {
                if (BoxDisplayUtil.formatType(suiObject.type) === 'UpgradeCap (package)') {
                  upgradeCapId = suiObject.id;
                } else if (suiObject.type === 'package') {
                  packageId = suiObject.id;
                  version = suiObject.version;
                }
              }
            }
          }
        }
      }
    } catch (error) {
      console.error(
        `Failed to get published info: ${error instanceof Error ? error.message : String(error)}`,
      );
      console.log('');
    }

    if (packageId === '' || upgradeCapId === '') {
      this.logger.error('Failed to get published info');
      return { packageId: '', version: '', upgradeCapId: '' };
    }

    return { packageId: packageId, version: version, upgradeCapId: upgradeCapId };
  }

  /**
   * Creates a filename for the transaction based on its commands.
   * @returns Generated filename
   */
  makeTxFileName() {
    let fileName = `${this.sender}_`;

    // Process up to 2 commands, add "_More" if there are more than 2
    const commandsToProcess = this.ptb.commands.slice(0, 2);

    commandsToProcess.forEach((command: any) => {
      if (command.type === TransactionType.MOVE_CALL) {
        fileName += `_${`${command.type}(${command.module}-${command.function})`}`;
      } else if (command.type === TransactionType.PUBLISH) {
        fileName += `_${`${command.type}(${command.package})`}`;
      } else {
        fileName += `_${command.type}`;
      }
    });

    // Add "_More" if there are more than 2 commands
    if (this.ptb.commands.length > 2) {
      fileName += '_More';
    }

    return fileName;
  }

  /**
   * Determines the gas budget for a transaction.
   * @param tx Transaction
   * @param rl Readline interface
   * @returns Gas budget amount
   */
  async getGasBudget(tx: Transaction, rl?: any): Promise<number> {
    let gasBudget: number = 0;
    const estimateGasAuto = await promptInput('Estimate gas automatically? (y/n): ', rl);

    if (estimateGasAuto.toLowerCase() === 'y') {
      gasBudget = await estimateGasBudget(this.client, tx);
      this.logger.debug(`👌 Estimated gas budget: ${gasBudget}`);
    } else {
      const gasBudgetInput = await promptInput('Enter gas budget: ', rl);
      gasBudget = Number(gasBudgetInput);
      if (isNaN(gasBudget) || gasBudget <= 0) {
        this.logger.error('Invalid gas budget');
        return 0;
      }
    }
    return gasBudget;
  }

  /**
   * Parses move call arguments from the console input
   * @param args The arguments passed to the command
   * @returns An object containing packageId, module, functionName, typeArgs, and parsed arguments array
   */
  async parseMoveCallArgs(
    args: string[],
    insertArgs?: string[],
    rl?: any,
  ): Promise<{
    packageId: string;
    module: string;
    functionName: string;
    argsArray: any[];
    typeArgs: string[];
  }> {
    let packageId = args[0].trim();
    let module = args[1].trim();
    let functionName = args[2].trim();
    let argsArray: any[] = [];
    let typeArgs: string[] = [];
    let typeArgsString: string = '';

    // Extract type arguments from function name if it contains parentheses
    const typeArgsMatch = functionName.match(/^(.+?)\((.+?)\)$/);

    if (typeArgsMatch) {
      functionName = typeArgsMatch[1];
      typeArgsString = typeArgsMatch[2];
      typeArgs = typeArgsString.split(',').map((arg) => arg.trim());
      console.log(`\n  🔎  Original typeArgs: ${typeArgs}\n`);

      // Replace package names with actual package IDs for each typeArg
      for (let i = 0; i < typeArgs.length; i++) {
        const typeArg = typeArgs[i];
        // Check if typeArg contains :: and the first part doesn't start with 0x
        if (typeArg.includes('::')) {
          const parts = typeArg.split('::');
          const packageName = parts[0];
          if (!packageName.startsWith('0x')) {
            try {
              const pkg = await this.db?.getPackageByNameAndVersion(packageName, 1);
              if (pkg) {
                console.log(
                  `\n  🔎  Found package id: ${pkg.packageId} for typeArg ${packageName}\n`,
                );
                typeArgs[i] = typeArg.replace(packageName, pkg.packageId);
              }
            } catch (error) {
              // If package not found, keep original typeArg
              console.warn(
                `⚠️  Package (${packageName}) not found for typeArg, keeping original: ${typeArg}`,
              );
            }
          }
        }
      }

      // Reconstruct typeArgsString from modified typeArgs
      typeArgsString = typeArgs.join(',');
      console.log(`\n  🔎  Final typeArgs: ${typeArgs}\n`);
    }

    if (!(packageId.includes('0x') || packageId.includes('@'))) {
      const pkg = await this.db?.getPackageByName(packageId);
      if (pkg) {
        console.log(`\n  🔎  Found package id: ${pkg.packageId} for module ${module}\n`);
        packageId = pkg.packageId;
      } else {
        this.logger.error(`❗  package (${packageId}) not found`);
        throw new Error(`Package (${packageId}) not found`);
      }
    }

    if (args.length > 3) {
      argsArray = this.parseQuotedArgs(args.slice(3).join(' '));
    } else {
      if (this.db) {
        const result = await this.db.getFunctionArgsByFunctionName(
          packageId,
          module,
          functionName,
          typeArgsString,
        );
        if (result && result.length > 0) {
        } else {
          throw new Error(`Function (${packageId}::${module}::${functionName}) not found`);
        }
        const argsType = result.map((arg) => arg.type);
        const argsValue = result.map((arg) => arg.value);
        for (let i = 0; i < argsValue.length; i++) {
          let arg = argsValue[i];
          let value = '';
          let objectType = argsType[i];
          if (objectType.includes('[object Object]') && typeArgs.length > 0) {
            objectType = objectType.replace('[object Object]', typeArgsString);
          }

          if (arg[0].includes('Enter manually')) {
            if (
              arg[0].includes('object') &&
              objectType !== '0x1::string::String' &&
              !objectType.includes('0x1::option::Option') &&
              !objectType.includes('[object Object]')
            ) {
              console.log(` - Enter the value for parameter ${i + 1} (${objectType}): `);
              console.log(`\n 🔎  The list of this object type you have:`);

              const objects = await this.getOwnedObjects(this.sender, objectType);
              if (objects.length === 0) {
                console.warn(` ❗ No objects of type ${objectType} found`);
              }

              objects.forEach((obj) => {
                this.printObject(obj);
              });
              if (objects.length == 1) {
                console.log(
                  `\n - Automatically selected the object for parameter ${i + 1} : ${objects[0].id} (${objectType}) \n`,
                );
                value = objects[0].id;
              } else {
                value = await promptInput(
                  ` - Choose the object id for parameter ${i + 1} (${objectType}): `,
                  rl,
                );
              }
            } else {
              if (insertArgs && insertArgs.length > 0) {
                value = insertArgs.shift() || ''; // pop from front
                console.log(
                  `\n - Using insertArgs value for parameter ${i + 1}: ${value} (${objectType}) \n`,
                );
              } else {
                value = await promptInput(
                  ` - Enter the value for parameter ${i + 1} (${objectType}): `,
                  rl,
                );
              }
            }
          } else if (arg[0] === 'ctx') {
            console.log(`\n - Using ctx value for parameter ${i + 1} \n`);
            // Mark this index for removal (will be handled after the loop)
            value = '__REMOVE_CTX__';
          } else {
            if (arg.length == 1) {
              console.log(`\n - Found value of parameter ${i + 1} : ${arg[0]} (${objectType}) \n`);
              value = arg[0];
            } else {
              console.log(` - Enter the value for parameter ${i + 1} (${objectType}): `);
              console.log(`\n 🔎  The list of this object type is 'shared':`);

              // Process objects sequentially to avoid async issues with prompt
              for (const objValue of arg) {
                const [obj] = await this.getObject([objValue]);
                if (obj) {
                  this.printObject(obj);
                }
              }

              await new Promise((resolve) => setTimeout(resolve, 100));

              value = await promptInput(
                ` - Choose the object id for parameter ${i + 1} (${objectType}): `,
                rl,
              );
            }
          }
          argsArray[i] = value;
        }
      } else {
        throw new Error('Args is zero, but database not connected');
      }
    }

    // Remove all ctx parameters from argsArray
    argsArray = argsArray.filter((arg) => arg !== '__REMOVE_CTX__');

    return { packageId, module, functionName, argsArray, typeArgs };
  }
  /**
   * Displays the commands in the current batch transaction as a box.
   */
  async printCommand() {
    try {
      // Get transaction data
      const txData = this.ptb.getData();
      // Get command array (using tx.getCommands())
      const txCommands = this.ptb.getCommands() || [];

      // Display basic transaction information
      const rows: [string, string, string?][] = [
        ['Sender', this.sender, 'cyan'],
        ['Commands', txCommands.length.toString(), 'yellow'],
        // @ts-ignore - Accessing internal property
        ['Gas Budget', txData.gasData.budget?.toString() || 'Not set', 'green'],
      ];

      console.log('');
      BoxDisplayUtil.displayBox('Entered Commands', rows);
      console.log('');

      // Display information for each command
      if (txCommands.length > 0) {
        console.log(`${Colors.CYAN}Commands in this transaction:${Colors.RESET}`);
        console.log('');

        txCommands.forEach((cmd: any, index: number) => {
          const commandRows: [string, string, string?][] = [];

          // First add the 'Type' with formatted display name
          const typeDisplay = cmd.type.replace(/([A-Z])/g, ' $1').trim();
          commandRows.push(['Type', typeDisplay, 'purple']);

          // Format date fields when detected
          const formatValue = (key: string, value: any): string => {
            // Special handling for specific field names
            if (key.toLowerCase().includes('expiration') && typeof value === 'number') {
              return new Date(value).toISOString();
            }

            // Format boolean values
            if (typeof value === 'boolean') {
              return value.toString();
            }

            // Format arrays
            if (Array.isArray(value)) {
              return JSON.stringify(value);
            }

            // Return the value as string
            return value?.toString() || '';
          };

          // Special cases for entries that need additional processing
          if (cmd.type === TransactionType.MOVE_CALL) {
            commandRows.push(
              ['Package', cmd.packageId, 'cyan'],
              ['Module', cmd.module, ''],
              ['Function', cmd.function, ''],
            );
            if (cmd.args.length > 0) {
              commandRows.push(['', '------------ Arguments ------------', 'gray']);
              cmd.args.forEach((arg: any, index: number) => {
                const label = index === 0 ? 'Arguments' : '';
                commandRows.push([label, `${arg}`, '']);
              });
            }
          } else if (cmd.type === TransactionType.PUBLISH) {
            commandRows.push(['Package', cmd.package, 'cyan']);
            if (cmd.modules.length > 0) {
              commandRows.push(['', '------------ Modules ------------', 'gray']);
              cmd.modules.forEach((module: any, index: number) => {
                const label = index === 0 ? 'Modules' : '';
                commandRows.push([label, `${module}`, '']);
              });
            }
          } else if (cmd.type === TransactionType.TRANSFER_OBJECT) {
            commandRows.push(['Recipient', cmd.to, 'cyan']);
            if (cmd.objects.length > 0) {
              commandRows.push(['', '------------ Objects ------------', 'gray']);
              cmd.objects.forEach((obj: any, index: number) => {
                const label = index === 0 ? 'Objects' : '';
                commandRows.push([label, `${obj}`, '']);
              });
            }
          } else if (cmd.type === TransactionType.SPLIT_COIN) {
            commandRows.push(['Coin', cmd.coinId, 'cyan']);
            if (cmd.amounts.length > 0) {
              commandRows.push(['', '------------ Amounts ------------', 'gray']);
              cmd.amounts.forEach((amount: any, index: number) => {
                const label = index === 0 ? 'Amounts' : '';
                commandRows.push([label, `${amount}`, '']);
              });
            }
          } else if (cmd.type === TransactionType.MERGE_COINS) {
            commandRows.push(['Dest', cmd.destinationCoinId, 'cyan']);
            if (cmd.coinIds.length > 0) {
              commandRows.push(['', '------------ Coin IDs ------------', 'gray']);
              cmd.coinIds.forEach((coinId: any, index: number) => {
                const label = index === 0 ? 'Coins' : '';
                commandRows.push([label, `${coinId}`, '']);
              });
            }
          } else {
            // Dynamic processing of all other commands
            // Get all keys of the command except 'type' which we already handled
            const keys = Object.keys(cmd).filter((key) => key !== 'type');

            // Add each key/value pair to command rows with appropriate styling
            keys.forEach((key) => {
              const value = cmd[key];

              // Skip array properties - they should be handled specially if needed
              if (Array.isArray(value)) {
                return;
              }

              // Format the key for display (camelCase to Title Case)
              const displayKey = key
                .replace(/([A-Z])/g, ' $1')
                .replace(/^./, (str) => str.toUpperCase());

              // Determine the color based on common field types
              let color = '';
              if (key.toLowerCase().includes('id') || key.toLowerCase() === 'name') {
                color = 'cyan';
              } else if (value?.toString().startsWith('0x')) {
                color = 'yellow';
              }

              commandRows.push([displayKey, formatValue(key, value), color]);
            });
          }

          // Display command box
          BoxDisplayUtil.displayBox(`Command #${index + 1}`, commandRows);
          console.log('');
        });
      } else {
        console.log(`${Colors.YELLOW}No commands in the transaction yet.${Colors.RESET}`);
        console.log('');
        return;
      }
    } catch (error) {
      console.error(
        `Failed to print transaction commands: ${error instanceof Error ? error.message : String(error)}`,
      );
      console.log('');
    }
  }

  /**
   * Parses arguments string respecting quoted strings as single arguments
   * @param input The input string containing arguments
   * @returns Array of parsed arguments with quotes removed
   */
  private parseQuotedArgs(input: string): string[] {
    const args: string[] = [];
    let current = '';
    let inQuotes = false;
    let quoteChar = '';

    for (let i = 0; i < input.length; i++) {
      const char = input[i];

      if (!inQuotes && (char === '"' || char === "'")) {
        // Start of quoted string - don't add the quote character
        inQuotes = true;
        quoteChar = char;
      } else if (inQuotes && char === quoteChar) {
        // End of quoted string - don't add the quote character
        inQuotes = false;
        quoteChar = '';
      } else if (!inQuotes && char === ' ') {
        // Space outside quotes - end current argument
        if (current.trim() !== '') {
          args.push(current.trim());
          current = '';
        }
      } else {
        // Regular character
        current += char;
      }
    }

    // Add the last argument if not empty
    if (current.trim() !== '') {
      args.push(current.trim());
    }

    return args;
  }

  /**
   * Parse type arguments recursively
   * @param typeArgs Type arguments array
   * @returns Formatted type arguments string
   */
  private parseTypeArguments(typeArgs: any[]): string {
    if (!typeArgs || typeArgs.length === 0) return '';

    const formattedArgs = typeArgs.map((arg) => {
      if (arg.Struct) {
        const struct = arg.Struct;
        const typeArgsStr = this.parseTypeArguments(struct.typeArguments);
        return `${struct.address}::${struct.module}::${struct.name}${typeArgsStr ? `<${typeArgsStr}>` : ''}`;
      }
      return arg;
    });

    return formattedArgs.join(', ');
  }

  /**
   * Normalize Sui address to 32-byte format with leading zeros
   * @param address Address string
   * @returns Normalized address
   */
  private normalizeAddress(address: string): string {
    if (!address.startsWith('0x')) {
      throw new Error(`Invalid Sui address format: ${address}. Address must start with '0x'`);
    }

    if (address.length != 3) {
      const hexPart = address.slice(2);
      // Sui address는 32바이트(64 hex 문자)여야 함
      return '0x' + hexPart.padStart(64, '0');
    } else {
      return address;
    }
  }

  /**
   * Parse parameter type
   * @param param Parameter object
   * @returns Object containing type, category, and mutability information
   */
  private parseParameterType(param: any): { type: string; category: string; isMutable: boolean } {
    if (typeof param === 'string') {
      return {
        type: param,
        category: 'primitive',
        isMutable: false,
      };
    }

    const keys = Object.keys(param);
    const isMutable = keys.includes('MutableReference');
    const isReference = keys.includes('Reference');
    const refKey = isMutable ? 'MutableReference' : 'Reference';

    if (isMutable || isReference) {
      const struct = param[refKey].Struct;
      if (struct) {
        const typeArgsStr = this.parseTypeArguments(struct.typeArguments);
        return {
          type: `${this.normalizeAddress(struct.address)}::${struct.module}::${struct.name}${typeArgsStr ? `<${typeArgsStr}>` : ''}`,
          category: 'object',
          isMutable,
        };
      }
    } else if (param.Struct) {
      const struct = param.Struct;
      const typeArgsStr = this.parseTypeArguments(struct.typeArguments);
      return {
        type: `${this.normalizeAddress(struct.address)}::${struct.module}::${struct.name}${typeArgsStr ? `<${typeArgsStr}>` : ''}`,
        category: 'object',
        isMutable: false,
      };
    }

    if (param.Vector) {
      return {
        type: `Vector<${param.Vector}>`,
        category: 'primitive',
        isMutable: false,
      };
    }

    return {
      type: JSON.stringify(param),
      category: 'primitive',
      isMutable: false,
    };
  }

  /**
   * Store exposed functions in database
   * @param packageInfo Package information
   * @param module Module information
   * @param exposedFunctions Exposed functions object
   */
  private async storeExposedFunctions(
    packageInfo: Package,
    module: Module,
    exposedFunctions: Record<string, any>,
  ): Promise<void> {
    if (!this.db) {
      throw new Error('Database not connected');
    }

    for (const [functionName, functionInfo] of Object.entries(exposedFunctions)) {
      // Create function call record
      try {
        const functionCall = await this.db.createFunctionCall({
          functionCallId: '', // Will be set by database
          packageId: packageInfo.packageId,
          moduleName: module.name,
          version: packageInfo.version,
          functionName,
          isEntry: functionInfo.isEntry,
          typeParameters: functionInfo.typeParameters,
          createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
          updatedAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
        });

        // Create function object arguments
        for (let i = 0; i < functionInfo.parameters.length; i++) {
          const param = functionInfo.parameters[i];
          const { type, category, isMutable } = this.parseParameterType(param);

          await this.db.createFunctionObjectArg({
            argId: '', // Will be set by database
            functionCallId: functionCall.functionCallId,
            packageId: packageInfo.packageId,
            moduleName: module.name,
            functionName,
            index: i,
            parameterType: type,
            category,
            isMutable,
            version: packageInfo.version,
            updatedAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
          });
        }
      } catch (error) {
        this.logger.error(
          `❌  Failed to create function object arg at ${functionName}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }

      this.logger.info(
        `✅  Successfully inserted function infos to db: ${module.name}::${functionName}`,
      );
    }
  }
}
