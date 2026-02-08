import readline from 'readline';
import { Command, PublishCommandOptions, SuiCommand } from './options';

/**
 * Command for publishing Move packages to the Sui blockchain
 * Handles package compilation, publishing, and database recording
 */
export class PublishCommand extends SuiCommand implements Command {
  /**
   * Initializes the publish command with configuration and keypair
   * @param options The publishing command options
   */
  constructor(private options: PublishCommandOptions) {
    super('publish', options.active);
  }

  /**
   * Executes the package publishing process
   * Compiles and publishes the Move package to the blockchain
   */
  async execute(): Promise<void> {
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });

    this.rl.on('close', async () => {
      this.rl.close();
      console.log('');
      await this.client.db?.close();
      console.log(`\n🫡  Hooyah!\n`);
      process.exit(0);
    });

    try {
      await this.init('publish', this.options.config, this.rl);
      await this.client.publishPackage(this.options.path, this.rl);
    } catch (error) {
      this.logger.error(`${error instanceof Error ? error.message : String(error)}`);
    }
    await this.client.db?.close();
    process.exit(0);
  }
}
