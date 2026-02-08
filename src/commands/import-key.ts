import {
  Command,
  CommonCommand,
  ExportKeyCommandOptions,
  ImportKeyCommandOptions,
} from './options';
import { LogConfig } from '../config/config';
import { importKeystore, importPrivateKey, KeypairScheme } from '../keystore/keystore';

/**
 * Command for generating cryptographic keypairs
 * Handles different signature schemes and multi-sig configurations
 */
export class ImportKeyCommand extends CommonCommand implements Command {
  constructor(private options: ImportKeyCommandOptions) {
    const logConfig: LogConfig = {
      logLevel: 'silly',
      logToFile: false,
      outputDir: './logs',
    };
    super('import-key', logConfig);
  }

  /**
   * Executes the key generation process
   * Generates and saves keystore files based on specified options
   */
  async execute(): Promise<void> {
    await importPrivateKey(this.options.scheme as KeypairScheme);
  }
}
