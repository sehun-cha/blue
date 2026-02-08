import readline from 'readline';
import { Command, SuiCommand, SuiOptions } from '../options';
import * as CONSOLE_CONST from './const';
import { importKeystore } from '../../keystore/keystore';
import { loadTransactionFromFile, loadTransactionWithSignatureFromFile } from '../../tx/serialize';
import { promptInput } from '../../utils/prompt';
import { BoxDisplayUtil } from '../../utils/display';
import { SuiObject } from '../../sui/read';

/**
 * ConsoleCommand - Command that provides an interactive console
 */
export class ConsoleCommand extends SuiCommand implements Command {
  private running: boolean = false;
  commands: Map<string, (args: string[]) => Promise<void>> = new Map();

  /**
   * Creates a new ConsoleCommand instance
   * @param options Configuration options for the console
   */
  constructor(private options: SuiOptions) {
    super('console', options.active);

    // Register default commands
    this.registerCommands();

    // Create interactive interface - call after init to avoid duplicate input issues
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      prompt: CONSOLE_CONST.CONSOLE_PROMPT,
      terminal: true,
    });
  }

  /**
   * Initializes and starts the interactive console
   * Sets up the readline interface and event handlers
   */
  async execute(): Promise<void> {
    // Perform initialization if active
    try {
      await this.init('console', this.options.config, this.rl);
    } catch (error) {
      this.logger.error(`Initialization failed: ${error}`);
      process.exit(1); // Exit on initialization failure
    }

    this.printBlue();

    this.running = true;
    this.rl.prompt();

    this.rl.on('line', async (line) => {
      if (this.running) {
        await this.executeCommand(line);
        this.rl.prompt();
      }
    });

    this.rl.on('close', async () => {
      if (this.running) {
        this.running = false;
        this.rl.close();
        console.log('');
        await this.client.db?.close();
        console.log(`\n🫡  Hooyah!\n`);
        process.exit(0);
      }
    });
  }

  /**
   * Prints the welcome message and help box
   */
  private printBlue() {
    console.log(CONSOLE_CONST.WELCOME_BLUE);
    console.log('');
    console.log(CONSOLE_CONST.CONSOLE_HELP_BOX);
    console.log('');
    console.log(CONSOLE_CONST.PRINT_NETWORK(this.client?.client.network));
    console.log('');
    console.log(CONSOLE_CONST.PRINT_SENDER(this.client?.sender, this.active));
    console.log('');
    if (this.client.db?.isConnected) {
      console.log(
        CONSOLE_CONST.PRINT_DB(
          this.client.db?.host || '',
          this.client.db?.port || 0,
          this.client.db?.type || '',
          this.client.db?.database || '',
        ),
      );
      console.log('');
    }
  }

  // Helper method to register a command with multiple aliases
  registerWithAliases = (handler: (args: string[]) => Promise<void>, ...commandNames: string[]) => {
    commandNames.forEach((cmd) => this.commands.set(cmd, handler));
  };
  /**
   * Register console commands
   * Sets up all available commands for the interactive console
   */
  registerCommands() {
    // help command with alias
    this.registerWithAliases(
      async () => {
        console.log(CONSOLE_CONST.CONSOLE_COMMNADS_BOX);
      },
      'help',
      'h',
    );

    // exit command
    this.registerWithAliases(
      async () => {
        this.running = false;
        this.rl.close();
        console.log(`\n🫡  Hooyah!\n`);
        await this.client.db?.close();
        process.exit(0);
      },
      'quit',
      'q',
      'exit',
    );

    // clear command
    this.registerWithAliases(
      async () => {
        console.clear();
        this.printBlue();
      },
      'clear',
      'c',
    );

    this.commands.set('active', async (args) => {
      if (this.active) {
        console.log('Already active!');
      } else {
        this.active = true;
        try {
          await this.initKeypair();
        } catch (error) {
          this.active = false;
          throw error;
        }
        console.log('\n', CONSOLE_CONST.PRINT_SENDER(this.client?.sender, this.active), '\n');
      }
    });

    // obj command
    this.commands.set('obj', async (args) => {
      // Join array elements and split by commas to create a new array
      const objectIds = args
        .join(' ')
        .split(/[ ,]+/)
        .filter((id: string) => id.trim() !== '');
      const objects = await this.client.getObject(objectIds);
      objects.forEach((obj) => {
        this.client.printObject(obj);
      });
    });

    this.commands.set('owned-obj', async (args) => {
      const address = args.length == 0 ? this.client.sender : args[0].trim();
      let objects: SuiObject[];
      if (args.length == 2) {
        const type = args[1].trim();
        objects = await this.client.getOwnedObjects(address, type);
      } else {
        objects = await this.client.getOwnedObjects(address);
      }

      objects.forEach((obj) => {
        this.client.printObject(obj);
      });

      console.log(`total objects: ${objects.length}`);
      console.log('');
    });

    // tx command (transaction query)
    this.commands.set('tx', async (args) => {
      const validation = this.validateArgs(args, {
        exactArgs: 1,
        usageMessage: 'usage: tx <transaction-digest>',
      });

      if (!validation.valid) {
        console.log(validation.message || 'Invalid arguments');
        return;
      }

      const digest = args[0].trim();

      await this.executeWithErrorHandling(async () => {
        await this.client.printTransaction(digest);
      });
    });

    this.commands.set('balance', async (args) => {
      if (args.length == 0) {
        await this.client.printCoinBalance(this.client.sender);
      } else if (args.length == 1) {
        const address = args[0].trim().includes('0x') ? args[0].trim() : this.client.sender;
        const coinType = args[0].trim().includes('0x') ? '0x2::sui::SUI' : args[0].trim();
        await this.client.printCoinBalance(address, coinType);
      } else if (args.length == 2) {
        const address = args[0].trim();
        const coinType = args[1].trim();
        await this.client.printCoinBalance(address, coinType);
      } else {
        console.log('usage: balance <address> <coin-type>');
      }
    });

    // coins command (query all coins of an address)
    this.commands.set('coins', async (args) => {
      const address = args.length == 0 ? this.client.sender : args[0].trim();
      try {
        await this.client.printCoins(address);
      } catch (error) {
        this.logger.error(`${error instanceof Error ? error.message : String(error)}`);
      }
    });

    // commands command (display transaction commands)
    this.commands.set('commands', async (args) => {
      await this.client.printCommand();
    });

    this.commands.set('transfer', async (args) => {
      const address = args[0].trim();
      const amount = args[1].trim();
      await this.client.ptb.transferSui(address, Number(amount));
      await this.client.printCommand();
    });

    this.commands.set('transfer-obj', async (args) => {
      const validation = this.validateArgs(args, {
        minArgs: 2,
        usageMessage: 'Usage: transfer-obj <address> <objectId1> [objectId2,objectId3,...]',
      });

      if (!validation.valid) {
        console.log(validation.message || 'Invalid arguments');
        return;
      }

      const address = args[0].trim();
      const objectIds = this.parseCommaSeparatedIds(args.slice(1).join(' '));

      if (objectIds.length === 0) {
        console.log('Error: No object IDs provided');
        return;
      }

      await this.executeWithErrorHandling(async () => {
        await this.client.ptb.transferObjects(address, objectIds);
        await this.client.printCommand();
      });
    });

    this.commands.set('merge', async (args) => {
      const validation = this.validateArgs(args, {
        minArgs: 2,
        usageMessage: 'Usage: merge <destinationCoinId> <coinId1> <coinId2> <coinId3> ...',
      });

      if (!validation.valid) {
        console.log(validation.message || 'Invalid arguments');
        return;
      }

      const destinationCoinId = args[0].trim();
      const coinIds = this.parseCommaSeparatedIds(args.slice(1).join(' '));

      if (coinIds.length === 0) {
        console.log('Error: No coin IDs provided to merge');
        return;
      }

      await this.executeWithErrorHandling(async () => {
        await this.client.ptb.mergeCoins(destinationCoinId, coinIds);
        await this.client.printCommand();
      });
    });

    this.commands.set('merge-all', async (args) => {
      const validation = this.validateArgs(args, {
        minArgs: 1,
        usageMessage: 'Usage: merge-all <coin-type>',
      });

      if (!validation.valid) {
        console.log(validation.message || 'Invalid arguments');
        return;
      }

      const coinType = args[0].trim();
      const coinIds = await this.client.getOwnedObjects(this.client.sender, coinType);

      if (coinIds.length === 0) {
        console.log('Error: No coin IDs provided to merge');
        return;
      }

      coinIds.forEach((obj) => {
        this.client.printObject(obj);
      });

      const sure = await promptInput('Are you sure to merge all coins? (y/n): ', this.rl);
      if (sure.toLowerCase() !== 'y') {
        return;
      }

      const destinationCoinId = coinIds[0].id;
      const coinIdsToMerge = coinIds.map((obj) => obj.id);

      await this.executeWithErrorHandling(async () => {
        if (coinType.includes('token')) {
          // Parse coinType like: 0x2::token::Token<0xd1fff92db814afed023bff728a48f170bf05a4059880b24a4a4193bfea71e7e0::drachma::DRACHMA>
          const parseCoinType = (coinType: string) => {
            // Extract the generic type parameter from Token<...>
            const genericMatch = coinType.match(/Token<(.+)>/);
            if (!genericMatch) {
              throw new Error('Invalid token coinType format');
            }

            const innerType = genericMatch[1];
            const parts = innerType.split('::');

            if (parts.length < 2) {
              throw new Error('Invalid inner type format');
            }

            return {
              packageId: parts[0],
              moduleName: parts[1],
            };
          };

          const { packageId, moduleName } = parseCoinType(coinType);

          // TODO: Implement moveCall with parsed packageId and moduleName
          console.log(`Parsed - Package ID: ${packageId}, Module Name: ${moduleName}`);

          for (let i = 1; i < coinIds.length; i++) {
            const coinId = coinIds[i].id;
            await this.client.ptb.moveCall(
              packageId,
              moduleName,
              'merge',
              [coinIds[0].id, coinId],
              [],
            );
          }
        } else {
          await this.client.ptb.mergeCoins(destinationCoinId, coinIdsToMerge.slice(1));
        }
        await this.client.printCommand();
      });
    });

    this.commands.set('split', async (args) => {
      const validation = this.validateArgs(args, {
        minArgs: 2,
        usageMessage:
          'Usage: split <coin-id> <amount1> <amount2> ... or split <coin-id> --count <number>',
      });

      if (!validation.valid) {
        console.log(validation.message || 'Invalid arguments');
        return;
      }

      const coinId = args[0].trim();

      const validations = this.validateArgs([coinId], {
        validations: [
          {
            check: (args) => args[0].startsWith('0x'),
            errorMessage: 'Invalid coin ID. Must start with 0x.',
          },
        ],
      });

      if (!validations.valid) {
        this.logger.error(validations.message || 'Invalid coin ID');
        return;
      }

      // Using specific amounts
      const amounts = args.slice(1).map((a) => Number(a));

      if (amounts.some(isNaN)) {
        this.logger.error('All amounts must be valid numbers');
        return;
      }

      if (amounts.some((amt) => amt <= 0)) {
        this.logger.error('All amounts must be positive numbers');
        return;
      }

      await this.executeWithErrorHandling(async () => {
        await this.client.ptb.splitCoin(coinId, amounts);
        await this.client.printCommand();
      });
    });

    this.commands.set('address', async (args) => {
      await this.executeWithErrorHandling(async () => {
        const pkgName = args[0].trim();
        const pkg = await this.client.db?.getPackageByName(pkgName);
        if (pkg) {
          console.log(`\n${pkg.packageId}\n`);
        }
      });
    });

    this.commands.set('function-args', async (args) => {
      await this.executeWithErrorHandling(async () => {
        let packageId = args[0].trim();
        let module = args[1].trim();
        let functionName = args[2].trim();
        let typeArgs: string[] = [];

        if (!(packageId.includes('0x') || packageId.includes('@'))) {
          const pkg = await this.client.db?.getPackageByName(packageId);
          if (pkg) {
            console.log(`\n  🔎  Found package id: ${pkg.packageId} for module ${module}\n`);
            packageId = pkg.packageId;
          } else {
            this.logger.error(`❗  package (${packageId}) not found`);
            throw new Error(`Package (${packageId}) not found`);
          }
        }

        const typeArgsMatch = functionName.match(/^(.+?)\((.+?)\)$/);
        if (typeArgsMatch) {
          functionName = typeArgsMatch[1];
          const typeArgsString = typeArgsMatch[2];
          typeArgs = typeArgsString.split(',').map((arg) => arg.trim());
        }

        const result = await this.client.db?.getFunctionArgsByFunctionName(
          packageId,
          module,
          functionName,
        );
        if (result && result.length > 0) {
          let rows: [string, string, string?][] = [];
          for (let i = 0; i < result.length; i++) {
            rows.push([
              `Parameter ${i}`,
              `${result[i].value}`,
              result[i].value[0] === 'Enter manually'
                ? 'yellow'
                : result[i].value[0] === '0x6' || result[i].value[0] === 'ctx'
                  ? 'green'
                  : 'blue',
            ]);
            rows.push([``, `(${result[i].type})`]);
          }

          BoxDisplayUtil.displayBox(`Function Arguments: ${module}::${functionName}`, rows);
        } else {
          console.log('No function arguments found or function not found.');
        }
      });
    });

    /**
     * Parses move call arguments from the console input
     * @param args The arguments passed to the command
     * @returns An object containing packageId, module, functionName, typeArgs, and parsed arguments array
     */
    this.commands.set('movec', async (args) => {
      await this.executeWithErrorHandling(async () => {
        const { packageId, module, functionName, argsArray, typeArgs } =
          await this.client.parseMoveCallArgs(args, [], this.rl);
        await this.client.ptb.moveCall(packageId, module, functionName, argsArray, typeArgs);
        await this.client.printCommand();
      });
    });

    /**
     * Parses move view arguments from the console input
     * @param args The arguments passed to the command
     * @returns An object containing packageId, module, functionName, and parsed arguments array
     */
    this.commands.set('movew', async (args) => {
      await this.executeWithErrorHandling(async () => {
        const { packageId, module, functionName, argsArray, typeArgs } =
          await this.client.parseMoveCallArgs(args, [], this.rl);
        await this.client.ptb.moveView(packageId, module, functionName, argsArray, typeArgs);
        await this.client.txInit();
      });
    });

    /**
     * Initializes the transaction builder
     * @param args The arguments passed to the command
     */
    this.commands.set('init', async (args) => {
      await this.client.txInit();
      await this.client.printCommand();
    });

    /**
     * Removes a transaction command from the transaction builder
     * @param args The arguments passed to the command
     */
    this.commands.set('remove', async (args) => {
      const index = parseInt(args[0].trim());
      if (index < 1 || index > this.client.ptb.commands.length) {
        console.log('Invalid command index');
        return;
      }

      await this.client.ptb.remove(index);
      await this.client.printCommand();
    });

    // Pass the current readline interface to Suiclient's writeTx
    this.commands.set('write', async (args) => {
      await this.client.writeTx(this.rl);
    });

    /**
     * Signs a transaction from a file
     * @param args The arguments passed to the command
     */
    this.commands.set('sign', async (args) => {
      const file = await promptInput('Enter the file path to sign: ', this.rl);
      try {
        const tx = loadTransactionFromFile(file);
        if (!this.active) {
          const keypair = await importKeystore(this.client.sender, this.client.threshold, this.rl);
          this.client.keypair = keypair;
          await this.client.signTx(tx, this.rl);
          this.client.keypair = null;
        } else {
          await this.client.signTx(tx, this.rl);
        }
      } catch (error) {
        this.logger.error(`${String(error)}`);
      }
    });

    this.commands.set('send', async (args) => {
      const file = await promptInput('Enter the file path to send: ', this.rl);
      try {
        const { tx, signature } = loadTransactionWithSignatureFromFile(file);
        const sure = await promptInput('Are you sure to send the transaction? (y/n): ', this.rl);
        console.log('');
        if (sure.toLowerCase() === 'y') {
          await this.client.executeTx(await tx.build(), signature);
        }
      } catch (error) {
        this.logger.error(`${String(error)}`);
      }
    });

    /**
     * Publishes a Move package
     * @param args The arguments passed to the command
     */
    this.commands.set('publish', async (args) => {
      const packagePath = args[0].trim();
      await this.client.publishPackage(packagePath, this.rl);
      await this.client.printCommand();
    });

    // Execute system command
    this.commands.set('exec', async (args) => {
      if (args.length === 0) {
        console.log('Usage: exec [command]');
        return;
      }

      const { spawn } = require('child_process');
      const cmd = args[0];
      const cmdArgs = args.slice(1);

      this.logger.debug(`Executing system command: ${cmd} ${cmdArgs.join(' ')}`);

      try {
        const child = spawn(cmd, cmdArgs, {
          stdio: 'inherit',
          shell: true,
        });

        return new Promise<void>((resolve, reject) => {
          child.on('close', (code: number) => {
            if (code === 0) {
              this.logger.debug(`Command executed successfully: ${cmd}`);
              resolve();
            } else {
              this.logger.error(`Command execution failed: ${cmd}, exit code: ${code}`);
              resolve(); // Keep console running even if error occurs
            }
          });

          child.on('error', (err: Error) => {
            this.logger.error(`${err.message}`);
            resolve(); // Keep console running even if error occurs
          });
        });
      } catch (error) {
        this.logger.error(`${error instanceof Error ? error.message : String(error)}`);
      }
    });
  }

  /**
   * Executes a client action with standardized error handling
   * @param action The async function to execute
   * @param errorHandler Optional custom error handler
   */
  async executeWithErrorHandling(
    action: () => Promise<void>,
    errorHandler?: (error: unknown) => void,
  ): Promise<void> {
    try {
      await action();
    } catch (error) {
      if (errorHandler) {
        errorHandler(error);
      } else {
        console.log('');
        this.logger.error(`❌  ${error instanceof Error ? error.message : String(error)}\n`);
      }
    }
  }

  /**
   * Parses a comma-separated or space-separated string of IDs into an array
   * @param input The input string containing IDs
   * @returns Array of trimmed IDs
   */
  private parseCommaSeparatedIds(input: string): string[] {
    return input.split(/[ ,]+/).filter((id: string) => id.trim() !== '');
  }

  /**
   * Validates command arguments according to the provided validation options
   * @param args Arguments array to validate
   * @param options Validation options
   * @returns A validation result object indicating success or failure
   */
  private validateArgs(
    args: string[],
    options: {
      minArgs?: number;
      exactArgs?: number;
      usageMessage?: string;
      validations?: Array<{
        check: (args: string[]) => boolean;
        errorMessage: string;
      }>;
    },
  ): { valid: boolean; message?: string } {
    if (options.exactArgs !== undefined && args.length !== options.exactArgs) {
      return {
        valid: false,
        message: options.usageMessage || `Expected exactly ${options.exactArgs} arguments`,
      };
    }

    if (options.minArgs !== undefined && args.length < options.minArgs) {
      return {
        valid: false,
        message: options.usageMessage || `Expected at least ${options.minArgs} arguments`,
      };
    }

    if (options.validations) {
      for (const validation of options.validations) {
        if (!validation.check(args)) {
          return { valid: false, message: validation.errorMessage };
        }
      }
    }

    return { valid: true };
  }

  /**
   * Executes a command by parsing the input and dispatching to the appropriate handler
   * @param input The command input string from the console
   * @returns Promise that resolves when command execution is complete
   */
  private async executeCommand(input: string): Promise<void> {
    const parts = input.trim().split(/\s+/);

    if (parts.length === 0 || parts[0] === '') {
      return;
    }

    const cmd = parts[0].toLowerCase();
    const args = parts.slice(1);

    if (this.commands.has(cmd)) {
      try {
        // Await the command execution to complete before returning
        await this.commands.get(cmd)!(args);
      } catch (error) {
        this.logger.error(`${error instanceof Error ? error.message : String(error)}`);
      }
    } else {
      console.log(`unknown command: ${cmd}`);
      console.log('type "help" for help');
    }
  }
}
