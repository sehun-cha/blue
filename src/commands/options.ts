import * as fs from 'fs';
import { BlueLogger } from '../utils/logger';
import { SuiWriter } from '../sui/write';
import { UpgradePolicy } from '@mysten/sui/transactions';
import { LogConfig, Config, DbConfig, loadConfig, save } from '../config/config';
import { promptInput } from '../utils/prompt';
import { decryptPrivateKey, genKey } from '../keystore/keystore';
import { createKeypairFromPrivateKey } from '../keystore/keystore';
import readline from 'readline';
import { createDbClient, DBClient } from '../db';
import { DB_PATH } from '../commands/console/const';
import path from 'path';

/**
 * Base options interface for Sui-related commands
 */
export interface SuiOptions {
  active: boolean;
  config: string;
}

/**
 * Options for publishing a Move package
 * Extends SuiOptions with path to the package directory
 */
export interface PublishCommandOptions extends SuiOptions {
  path: string;
}

/**
 * Options for upgrading a Move package
 * Extends PublishCommandOptions with package ID, upgrade capability ID and policy
 */
export interface UpgradeOptions extends PublishCommandOptions {
  packageId?: string;
  upgradeCapId?: string;
  upgradePolicy?: UpgradePolicy;
}

/**
 * Options for generating keypairs
 */
export interface GenKeyCommandOptions {
  scheme: string;
}

/**
 * Options for script execution
 * Extends SuiOptions with script number and script config
 */
export interface ScriptCommandOptions extends SuiOptions {
  number: number;
  scriptConfig?: string;
}

/**
 * Options for exporting keypairs
 */
export interface ExportKeyCommandOptions {
  address: string;
  threshold: number | 1;
}

export interface ImportKeyCommandOptions {
  scheme: string;
  threshold: number | 1;
}

/**
 * Options for generating packages
 */
export interface GenPkgCommandOptions {
  name: string;
  author?: string;
}

/**
 * Common interfaces for command flags and options
 */
export interface Command {
  execute(): Promise<void>;
}

/**
 * Base command class providing logging functionality
 */
export class CommonCommand {
  logger: ReturnType<typeof BlueLogger.getLogger>;

  /**
   * Initializes a common command with logging configuration
   * @param module The module name for logging
   */
  constructor(module: string, logConfig: LogConfig) {
    this.logger = BlueLogger.getLogger(module, logConfig);
  }

  async genKeypair(
    scheme: string,
    importKey?: boolean,
  ): Promise<{ paths: string[]; address: string; shared: number; threshold: number }> {
    try {
      this.logger.debug(`Generating ${scheme} keystore...\n`);
      // Call genKey function which now handles all prompts internally
      const { paths, shared, threshold } = await genKey(scheme, importKey);

      // Extract the address from the keystore file
      let address = '';
      if (paths.length > 0) {
        // Read the first file and extract address from it
        const keystoreData = JSON.parse(fs.readFileSync(paths[0], 'utf8'));
        address = keystoreData.address || '';

        if (!address) {
          // Try to extract from filename if not in data
          address = path.basename(paths[0]).split('_')[0];
        }
      }

      this.logger.info('🎉  Keystore generated successfully!');
      this.logger.info(`🙋  Sui address: ${address}`);
      this.logger.info('🔑  Files created:');

      // Show each file with a clearer description
      paths.forEach((filePath, index) => {
        if (shared > 1) {
          this.logger.silly(` - Shared [${index + 1}]: ${filePath}`);
        } else {
          this.logger.silly(` - Keystore: ${filePath}`);
        }
      });

      console.log('');
      // If we created shared keystores, check the threshold value from the first file
      if (paths.length > 0) {
        const fileData = JSON.parse(fs.readFileSync(paths[0], 'utf8'));
        if (fileData.shared > 1 && fileData.threshold) {
          this.logger.verbose(
            `📌  You need at least ${fileData.threshold} shares to recover this keystore.\n`,
          );
        }
      }
      return { paths, address, shared, threshold: threshold || 1 };
    } catch (error) {
      this.logger.error(`${String(error)}`);
      process.exit(1);
    }
  }
}

/**
 * Base command class for Sui blockchain operations
 * Extends CommonCommand with Sui-specific functionality
 */
export class SuiCommand extends CommonCommand {
  rl!: readline.Interface;
  active: boolean;
  client!: SuiWriter; // definite assignment assertion
  config!: Config; // definite assignment assertion

  /**
   * Initializes a Sui command with network connection and authentication
   * @param module The module name for logging
   * @param active Whether the command is active (initialized with keypair)
   */
  constructor(module: string, active: boolean) {
    // 임시로 기본 로그 설정 사용
    super(module, {
      logLevel: 'silly',
      logToFile: false,
      outputDir: './logs',
    });

    this.active = active;
  }

  /**
   * Asynchronous initialization method to load configuration
   * @param module The module name
   * @param configPath The configuration file path
   */
  async init(module: string, configPath: string, rl?: any): Promise<void> {
    await this.initConfig(module, configPath, rl);
    await new Promise((resolve) => setTimeout(resolve, 100));
    await this.initKeypair();
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  /**
   * Asynchronously initializes the keypair for transaction signing.
   * @returns Promise<void>
   */
  async initKeypair(): Promise<void> {
    if (this.active) {
      console.log('\n🌀  Initializing keystore...');
      await this.checkConfig();

      if (!this.client.keypair) {
        try {
          await this.client.importKeypair(this.rl);
        } catch (error) {
          throw new Error(`Error during keystore import: ${error}`);
        }
      }
    }
  }

  /**
   * Asynchronous initialization method to load configuration
   * @param module The module name
   * @param configPath The configuration file path
   */
  async initConfig(module: string, configPath: string, rl?: any): Promise<void> {
    let newUser = false;
    try {
      let config = new Config();
      // Check if the config file has a valid extension
      const ext = path.extname(configPath).toLowerCase();
      if (ext !== '.json' && ext !== '.yaml' && ext !== '.yml') {
        console.log('\n⚠️  Config file has no valid extension.');
        const fileType =
          (await promptInput('  - Choose file type yaml or json (default: yaml): ', rl)) || 'yaml';

        if (fileType.toLowerCase() === 'json') {
          configPath = `${configPath}.json`;
          console.log(`  - Using ${configPath} as config file path`);
        } else if (fileType.toLowerCase() === 'yaml' || fileType.toLowerCase() === 'yml') {
          configPath = `${configPath}.yaml`;
          console.log(`  - Using ${configPath} as config file path`);
        } else {
          console.log('  - Invalid choice. Defaulting to JSON format.');
          configPath = `${configPath}.json`;
        }
      }

      if (!fs.existsSync(configPath)) {
        newUser = true;
        console.log(`\n ⚠️  Config file not found. use default config`);

        // Ask user about sender address configuration
        console.log('\n 💼  Sender Address Configuration:');
        const useCustomSender = await promptInput(
          '  - Do you want to input a sender address? (y/n): ',
          rl,
        );

        if (useCustomSender.toLowerCase() === 'y') {
          const senderAddress = await promptInput('  - Enter sender address: ', rl);
          config.auth.sender = senderAddress;
        } else {
          const generateNewKey = await promptInput(
            '  - Do you want to generate a new key? (y/n): ',
            rl,
          );
          if (generateNewKey.toLowerCase() === 'y') {
            try {
              const scheme =
                (await promptInput(
                  '  - Enter scheme ed25519 / secp256k1 / secp256r1 (default: ed25519): ',
                  rl,
                )) || 'ed25519';

              console.log('\n🔑  Generating new key...');
              const { paths, address, threshold } = await this.genKeypair(scheme);

              // set sender address and threshold
              if (address) {
                config.auth.sender = address;
                config.auth.threshold = threshold;
                if (threshold === 1) {
                  const path = paths[0];
                  config.auth.keystore = path;
                }
                console.log(`\n✅  Sender address set to: ${address}`);
                console.log(`✅  Threshold set to: ${threshold}\n`);
              } else {
                console.log('\n⚠️  Could not retrieve address from generated key.');
              }
              await new Promise((resolve) => setTimeout(resolve, 1500));
            } catch (error) {
              throw new Error(`Error generating key: ${error}`);
            }
          } else {
            console.log('\n⚠️  Using read-only address that cannot sign transactions.');
            config.auth.sender =
              '0x00000000000000000000000000000000000000000000000000000UnitedGames';
          }
        }
      } else {
        config = await loadConfig(configPath);
      }

      this.logger = BlueLogger.getLogger(module, config.log);

      if (!config.auth.sender) {
        throw new Error('Sender address is required');
      } else if (config.auth.sender.length !== 66 || !config.auth.sender.startsWith('0x')) {
        throw new Error('Invalid sender address');
      }

      let db: DBClient;
      if (config.db?.name !== '') {
        db = await createDbClient(config.db as DbConfig);
      } else {
        const usingDb = await promptInput('Do you want to use a database (SQLite)? (y/n): ', rl);
        if (usingDb.toLowerCase() === 'y') {
          const dbFile =
            (await promptInput(`  - Enter db file path (default: ${DB_PATH}): `, rl)) || DB_PATH;
          const dbConfig: DbConfig = {
            type: 'sqlite',
            name: dbFile,
          };
          db = await createDbClient(dbConfig);
          config.db = dbConfig;
        } else {
          throw new Error('Database is required');
        }
      }

      await new Promise((resolve) => setTimeout(resolve, 1500));

      this.config = config;
      this.client = new SuiWriter(
        config.chain.network,
        config.auth.sender,
        config.auth.threshold,
        this.logger,
        db,
        config.chain.url,
      );

      if (newUser) {
        const genConfig = await promptInput(
          `\nDo you want to generate a new config file? (y/n): `,
          rl,
        );
        if (genConfig.toLowerCase() === 'y') {
          save(configPath, config);
        }
      }

      if (
        this.config.auth.keystore &&
        this.config.auth.password &&
        this.config.auth.threshold === 1
      ) {
        this.active = true;
      }
    } catch (error) {
      throw new Error(`Failed to initialize command: ${error}`);
    }
  }

  async checkConfig(): Promise<void> {
    if (
      this.config.auth.keystore &&
      this.config.auth.password &&
      this.config.auth.threshold === 1
    ) {
      console.log(`   - Threshold is 1. Importing keypair by given keystore & password`);
      const keystoreData = JSON.parse(fs.readFileSync(this.config.auth.keystore, 'utf8'));
      const privateKey = decryptPrivateKey(
        keystoreData.encrypted,
        keystoreData.iv,
        this.config.auth.password,
      );
      const keypair = createKeypairFromPrivateKey(keystoreData.scheme, privateKey);
      await this.client.importKeypair(keypair);
    }
  }
}
