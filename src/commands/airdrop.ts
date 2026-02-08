import readline from 'readline';
import { PublishCommandOptions, Command, SuiCommand, GenKeyCommandOptions } from './options';
import fs from 'fs';
import { promptInput } from '../utils/prompt';

export class AirdropCommand extends SuiCommand implements Command {
  constructor(private options: PublishCommandOptions) {
    super('airdrop', options.active);
  }

  /**
   * Executes the key generation process
   * Generates and saves keystore files based on specified options
   */
  async execute(): Promise<void> {
    const csv = fs.readFileSync(this.options.path, 'utf8');
    const rows = csv.split('\n');

    const addresses = rows.map((row) => row.split(',')[0]?.replace(/\r/g, '') || '');
    const amounts = rows.map((row) => {
      const rawAmount = row.split(',')[1]?.replace(/\r/g, '') || '';
      // Convert scientific notation to decimal format
      if (rawAmount && /[eE][+-]?\d+/.test(rawAmount)) {
        return Number(rawAmount).toFixed(0);
      }
      return rawAmount;
    });

    if (addresses.length !== amounts.length) {
      console.error('Addresses and amounts must have the same length');
      process.exit(1);
    }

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

    await this.init('airdrop', this.options.config, this.rl);

    const totalAmount = amounts.reduce((acc, amount) => {
      const numAmount = Number(amount);
      return acc + (isNaN(numAmount) || amount === '' ? 0 : numAmount);
    }, 0);

    const toSui = (totalAmount / 1000000000).toFixed(9);

    console.log(`\nTotal addresses: ${addresses.length}`);
    console.log(`Total amount: ${totalAmount} (${toSui} SUI)\n`);

    const sure = await promptInput(
      `Are you sure to airdrop to ${addresses.length} addresses? (y/n): `,
      this.rl,
    );
    if (sure.toLowerCase() !== 'y') {
      process.exit(0);
    }

    try {
      for (let i = 1; i < addresses.length; i++) {
        const { packageId, module, functionName, argsArray, typeArgs } =
          await this.client.parseMoveCallArgs(
            ['ug', 'drachma', 'split_and_transfer'],
            [addresses[i], amounts[i]],
            this.rl,
          );

        // Add moveCall to PTB (this accumulates in the transaction)
        await this.client.ptb.moveCall(packageId, module, functionName, argsArray, typeArgs);
      }

      await this.client.writeTx(this.rl);
    } catch (error) {
      this.logger.error(`${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
