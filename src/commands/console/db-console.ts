import { DBPTB } from '../../tx/ptb/db-ptb';
import { SuiOptions } from '../options';
import { ConsoleCommand } from './console';
import * as CONSOLE_CONST from './const';

/**
 * DBConsoleCommand - Deepbook specialized console
 */
export class DBConsoleCommand extends ConsoleCommand {
  /**
   * Creates a new DBConsoleCommand instance
   * @param options Configuration options for the console
   */
  constructor(options: SuiOptions) {
    super(options);
  }

  /**
   * Executes the console command by delegating to ConsoleCommand
   */
  async execute(): Promise<void> {
    await super.execute();

    if (!(this.config.chain.network === 'mainnet' || this.config.chain.network === 'testnet')) {
      throw new Error('Invalid network. Must be mainnet or testnet.');
    }

    this.client.ptb = new DBPTB(this.client);
  }

  registerCommands() {
    super.registerCommands();
    // help command with alias
    this.registerWithAliases(
      async () => {
        console.log(CONSOLE_CONST.CONSOLE_COMMNADS_BOX);
        console.log('');
        console.log(CONSOLE_CONST.NS_CONSOLE_COMMNADS_BOX);
      },
      'help',
      'h',
    );

    this.commands.set('create-pool', async (args) => {
      await this.executeWithErrorHandling(async () => {
        const baseCoinKey = args[0].trim();
        const quoteCoinKey = args[1].trim();
        const tickSize = parseInt(args[2].trim());
        const lotSize = parseInt(args[3].trim());
        const minSize = parseInt(args[4].trim());

        const isSuccess = await (this.client.ptb as DBPTB).createPool(
          baseCoinKey,
          quoteCoinKey,
          tickSize,
          lotSize,
          minSize,
        );
        if (isSuccess) {
          await this.client.printCommand();
          const result = await this.client.executeTxImmediate(this.client.ptb.getTx(), this.rl);
          if (result.txStatus.effects?.status.status === 'success') {
            console.log(`📌  Successfully created pool\n`);
          }
        }
      });
    });
  }
}
