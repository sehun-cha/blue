import { Command, CommonCommand, ExportKeyCommandOptions } from './options';
import { LogConfig } from '../config/config';
import { changePassword } from '../keystore/keystore';
/**
 * Command for generating cryptographic keypairs
 * Handles different signature schemes and multi-sig configurations
 */
export class ChangePasswordCommand extends CommonCommand implements Command {
  constructor(private options: ExportKeyCommandOptions) {
    const logConfig: LogConfig = {
      logLevel: 'silly',
      logToFile: false,
      outputDir: './logs',
    };
    super('change-password', logConfig);
  }

  /**
   * Executes the key generation process
   * Generates and saves keystore files based on specified options
   */
  async execute(): Promise<void> {
    try {
      await changePassword(this.options.address, this.options.threshold);

      //this.logger.info(`🔑  Successfully change password\n`);
    } catch (error) {
      this.logger.error(`${String(error)}`);
    }
  }
}
