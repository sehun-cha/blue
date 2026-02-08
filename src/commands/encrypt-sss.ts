import { Command, CommonCommand, ExportKeyCommandOptions } from './options';
import { LogConfig } from '../config/config';
import { encryptSSS } from '../keystore/keystore';
/**
 * Command for generating cryptographic keypairs
 * Handles different signature schemes and multi-sig configurations
 */
export class EncryptSSSCommand extends CommonCommand implements Command {
  constructor(private options: ExportKeyCommandOptions) {
    const logConfig: LogConfig = {
      logLevel: 'silly',
      logToFile: false,
      outputDir: './logs',
    };
    super('encrypt-sss', logConfig);
  }

  /**
   * Executes the key generation process
   * Generates and saves keystore files based on specified options
   */
  async execute(): Promise<void> {
    try {
      const encrypted = await encryptSSS(this.options.address, this.options.threshold);

      this.logger.info(`Successfully encrypt SSS\n`);
      console.log('');
      console.log(encrypted);
    } catch (error) {
      this.logger.error(`${String(error)}`);
    }
  }
}
