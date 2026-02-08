import readline from 'readline';
import { Command, UpgradeOptions, SuiCommand } from './options';
import { parseMovePackage } from '../utils/parse';

/**
 * Command for upgrading existing Move packages on the Sui blockchain
 * Handles package compilation, upgrading, and database updates
 */
export class UpgradeCommand extends SuiCommand implements Command {
  /**
   * Initializes the upgrade command with configuration and keypair
   * @param options The upgrading command options
   */
  constructor(private options: UpgradeOptions) {
    super('upgrade', options.active);
  }

  /**
   * Executes the package upgrading process
   * Looks up package information if not provided, then compiles and upgrades the Move package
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
      await this.init('upgrade', this.options.config, this.rl);

      let packageId = this.options.packageId;
      let upgradeCapId = this.options.upgradeCapId;

      if (!this.options.packageId || !this.options.upgradeCapId) {
        const parsedPackage = parseMovePackage(this.options.path);
        const pkg = await this.client.db?.getPackageByName(parsedPackage.packageName);
        if (pkg) {
          console.log(`\n🔎 Found package ${parsedPackage.packageName} in db`);
          console.log(`   - Package ID: ${pkg?.packageId}`);
          console.log(`   - Upgrade Cap ID: ${pkg?.upgradeCapId}`);
          console.log(`   - Upgrade Cap Owner: ${pkg?.owner}\n`);

          packageId = pkg.packageId;
          upgradeCapId = pkg.upgradeCapId;
        }
      }
      await this.client.upgradePackage(
        this.options.path,
        packageId as string,
        upgradeCapId as string,
        this.options.upgradePolicy,
        this.rl,
      );
    } catch (error) {
      this.logger.error(`${error instanceof Error ? error.message : String(error)}`);
    }
    await this.client.db?.close();
    process.exit(0);
  }
}
