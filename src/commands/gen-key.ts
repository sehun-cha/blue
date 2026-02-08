import { Command, CommonCommand, GenKeyCommandOptions } from './options';
import { LogConfig } from '../config/config';

/**
 * Command for generating cryptographic keypairs
 * Handles different signature schemes and multi-sig configurations
 */
export class GenKeyCommand extends CommonCommand implements Command {
  constructor(private options: GenKeyCommandOptions) {
    const logConfig: LogConfig = {
      logLevel: 'silly',
      logToFile: false,
      outputDir: './logs',
    };
    super('gen-key', logConfig);
  }

  /**
   * Executes the key generation process
   * Generates and saves keystore files based on specified options
   */
  async execute(): Promise<void> {
    await this.genKeypair(this.options.scheme);
  }
}
