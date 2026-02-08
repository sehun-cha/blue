import { Command, CommonCommand, ExportKeyCommandOptions } from './options';
import { LogConfig } from '../config/config';
import { importKeystore } from '../keystore/keystore';

/**
 * Command for generating cryptographic keypairs
 * Handles different signature schemes and multi-sig configurations
 */
export class CheckKeyCommand extends CommonCommand implements Command {
  constructor(private options: ExportKeyCommandOptions) {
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
    await importKeystore(this.options.address, Number(this.options.threshold));
  }
}
