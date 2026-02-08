import fs from 'fs';
import path from 'path';
import { Command, CommonCommand, ExportKeyCommandOptions } from './options';
import { LogConfig } from '../config/config';
import { importKeystore } from '../keystore/keystore';
import { promptInput } from '../utils/prompt';
import { EXPORT_KEY_PATH } from './console/const';
/**
 * Command for generating cryptographic keypairs
 * Handles different signature schemes and multi-sig configurations
 */
export class ExportKeyCommand extends CommonCommand implements Command {
  constructor(private options: ExportKeyCommandOptions) {
    const logConfig: LogConfig = {
      logLevel: 'silly',
      logToFile: false,
      outputDir: './logs',
    };
    super('export-key', logConfig);
  }

  /**
   * Executes the key generation process
   * Generates and saves keystore files based on specified options
   */
  async execute(): Promise<void> {
    try {
      const keypair = await importKeystore(this.options.address, this.options.threshold);
      const address = keypair.toSuiAddress();
      const secretKey = keypair.getSecretKey();

      const outputPath =
        (await promptInput(`\nEnter output directory path (default: ${EXPORT_KEY_PATH}): `)) ||
        `${EXPORT_KEY_PATH}`;

      if (!fs.existsSync(outputPath)) {
        fs.mkdirSync(outputPath, { recursive: true });
      }

      let fileName =
        (await promptInput(
          `\nEnter filename for the keystore (default: ${address}_privateKey): `,
        )) || `${address}_privateKey`;

      const keystorePath = path.join(outputPath, fileName.trim());

      fs.writeFileSync(keystorePath, secretKey);

      console.log('');
      this.logger.info(`💾  Private key saved to ${keystorePath}\n`);
    } catch (error) {
      this.logger.error(`${String(error)}`);
    }
  }
}
