import { NSPTB } from '../../tx/ptb/ns-ptb';
import { SuiOptions } from '../options';
import { ConsoleCommand } from './console';
import * as CONSOLE_CONST from './const'; /**
 * NSConsoleCommand - Name Service specialized console
 */
import { OwnedObjectRef } from '@mysten/sui/dist/cjs/client';
export class NSConsoleCommand extends ConsoleCommand {
  /**
   * Creates a new NSConsoleCommand instance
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

    this.commands.set('record', async (args) => {
      if (args.length === 0) {
        console.log('\nUsage: record <name>\n');
        return;
      }

      let name = args[0].trim();

      // Ensure the name ends with .sui
      if (!name.endsWith('.sui')) {
        name = `${name}.sui`;
      }

      const record = await this.client.getNameRecord(name);
      if (record) {
        this.client.printNameRecord(name, record);
      } else {
        console.log(`\n⚠️  No record found for name: ${name}\n`);
      }
    });

    this.commands.set('price', async () => {
      const priceList = await this.client.getPriceList();
      await this.client.printPriceList(priceList);
      console.log('📌  Note: Prices are in USDC MIST; 1 USDC = 1_000_000 MIST)');
      console.log(
        '📌  Some coin types may have discounts. Use "renewal-price" to see renewal costs.\n',
      );
    });

    this.commands.set('renewal-price', async () => {
      const renewalPriceList = await this.client.getRenewalPriceList();
      await this.client.printPriceList(renewalPriceList);
    });

    this.commands.set('discounts', async () => {
      const discountMap = await this.client.getCoinTypeDiscount();
      await this.client.printCoinTypeDiscount(discountMap);
    });

    this.commands.set('price-info', async (args) => {
      const coin = args[0].trim();
      const priceInfoObject = await this.client.getPriceInfoObject(coin);
      if (priceInfoObject) {
        await this.client.printPriceInfoObject(priceInfoObject);
      }
    });

    this.commands.set('register', async (args) => {
      await this.executeWithErrorHandling(async () => {
        let name = args[0].trim();
        if (!name.endsWith('.sui')) {
          name = `${name}.sui`;
        }

        let years = args.length > 1 ? args[1].trim() : '1';
        if (isNaN(parseInt(years))) {
          console.log('Usage: register <name> <years> <pay-type>');
          return;
        }

        let payType = 'sui';
        if (args.length > 2) {
          payType = args[2].trim();
          if (payType !== 'sui' && payType !== 'mist' && payType !== 'usdc') {
            console.log('Usage: register <name> <years> <pay-type>');
            return;
          }
        }

        const isSuccess = await (this.client.ptb as NSPTB).registerName(
          name,
          parseInt(years),
          payType,
        );
        if (isSuccess) {
          await this.client.printCommand();
          const result = await this.client.executeTxImmediate(this.client.ptb.getTx(), this.rl);

          if (result.txStatus.effects?.status.status === 'success') {
            const createdNameObject = result.txStatus.effects?.created?.find(
              (obj: OwnedObjectRef) =>
                this.client
                  .getObjectType(obj.reference.objectId)
                  .then((type) => type.includes('suins_registration::SuinsRegistration')),
            );
            if (createdNameObject) {
              console.log(`📌  You can check your new domain object at`);
              console.log(
                `https://suiscan.xyz/${this.client.client.network}/object/${createdNameObject.reference.objectId}/tx-blocks\n`,
              );
            }
          }
        }
      });
    });

    this.commands.set('renew', async (args) => {
      await this.executeWithErrorHandling(async () => {
        let nftId = args[0].trim();
        if (!nftId.startsWith('0x')) {
          nftId = `0x${nftId}`;
        }

        let years = args[1].trim();
        if (isNaN(parseInt(years))) {
          console.log('Usage: renew <nft-id> <years> <pay-type>');
          return;
        }

        let payType = 'sui';
        if (args.length > 2) {
          payType = args[2].trim();
          if (payType !== 'sui' && payType !== 'mist' && payType !== 'usdc') {
            console.log('Usage: renew <nft-id> <years> <pay-type>');
            return;
          }
        }

        const isSuccess = await (this.client.ptb as NSPTB).renewName(
          nftId,
          parseInt(years),
          payType,
        );
        if (isSuccess) {
          await this.client.printCommand();
          const result = await this.client.executeTxImmediate(this.client.ptb.getTx(), this.rl);

          if (result.txStatus.effects?.status.status === 'success') {
            console.log(`📌  You can check your updated domain object at`);
            console.log(
              `https://suiscan.xyz/${this.client.client.network}/object/${nftId}/tx-blocks\n`,
            );
          }
        }
      });
    });

    this.commands.set('set-target', async (args) => {
      await this.executeWithErrorHandling(async () => {
        let nftId = args[0].trim();
        if (!nftId.startsWith('0x')) {
          nftId = `0x${nftId}`;
        }

        let address = args[1].trim();
        if (!address.startsWith('0x')) {
          address = `0x${address}`;
        }

        const isSuccess = await (this.client.ptb as NSPTB).setTarget(nftId, address);
        if (isSuccess) {
          await this.client.printCommand();
          const result = await this.client.executeTxImmediate(this.client.ptb.getTx(), this.rl);

          if (result.txStatus.effects?.status.status === 'success') {
            console.log(`📌  You can check your updated domain object at`);
            console.log(
              `https://suiscan.xyz/${this.client.client.network}/object/${nftId}/tx-blocks\n`,
            );
          }
        }
      });
    });

    this.commands.set('set-default', async (args) => {
      await this.executeWithErrorHandling(async () => {
        if (args.length === 0) {
          console.log('\nUsage: set-default <name>\n');
          return;
        }

        let name = args[0].trim();
        if (!name.endsWith('.sui')) {
          name = `${name}.sui`;
        }

        const isSuccess = await (this.client.ptb as NSPTB).setDefaultName(name);
        if (isSuccess) {
          await this.client.printCommand();
          const result = await this.client.executeTxImmediate(this.client.ptb.getTx(), this.rl);

          if (result.txStatus.effects?.status.status === 'success') {
            console.log(`📌  Successfully set ${name} as default name for ${this.client.sender}\n`);
          }
        }
      });
    });

    this.commands.set('create-subname', async (args) => {
      await this.executeWithErrorHandling(async () => {
        if (args.length < 3) {
          console.log(
            '\nUsage: create-subname <parent_nft_id> <subname> <expiration_timestamp> [allow_child] [allow_extension]\n',
          );
          return;
        }

        let parentNftId = args[0].trim();
        if (!parentNftId.startsWith('0x')) {
          parentNftId = `0x${parentNftId}`;
        }

        const subName = args[1].trim();
        const expirationMs = parseInt(args[2].trim());

        if (isNaN(expirationMs)) {
          console.log('\nError: expiration_timestamp must be a valid number in milliseconds\n');
          return;
        }

        // Optional parameters with defaults
        const allowChildCreation = args.length > 3 ? args[3].trim().toLowerCase() === 'true' : true;
        const allowTimeExtension = args.length > 4 ? args[4].trim().toLowerCase() === 'true' : true;

        const isSuccess = await (this.client.ptb as NSPTB).createSubName(
          parentNftId,
          subName,
          expirationMs,
          allowChildCreation,
          allowTimeExtension,
        );

        if (isSuccess) {
          await this.client.printCommand();
          const result = await this.client.executeTxImmediate(this.client.ptb.getTx(), this.rl);

          if (result.txStatus.effects?.status.status === 'success') {
            const createdSubNameObject = result.txStatus.effects?.created?.find(
              (obj: OwnedObjectRef) =>
                this.client
                  .getObjectType(obj.reference.objectId)
                  .then((type) => type.includes('suins_registration::SuinsRegistration')),
            );

            if (createdSubNameObject) {
              console.log(`📌  You can check your new subname object at`);
              console.log(
                `https://suiscan.xyz/${this.client.client.network}/object/${createdSubNameObject.reference.objectId}/tx-blocks\n`,
              );
            }
          }
        }
      });
    });

    this.commands.set('edit-subname', async (args) => {
      await this.executeWithErrorHandling(async () => {
        if (args.length < 4) {
          console.log(
            '\nUsage: edit-subname <name> <parent_nft_id> <allow_child> <allow_extension>\n',
          );
          return;
        }

        let name = args[0].trim();

        let parentNftId = args[1].trim();
        if (!parentNftId.startsWith('0x')) {
          parentNftId = `0x${parentNftId}`;
        }

        const allowChildCreation = args[2].trim().toLowerCase() === 'true';
        const allowTimeExtension = args[3].trim().toLowerCase() === 'true';

        const isSuccess = await (this.client.ptb as NSPTB).editSubNameSetup(
          name,
          parentNftId,
          allowChildCreation,
          allowTimeExtension,
        );

        if (isSuccess) {
          await this.client.printCommand();
          const result = await this.client.executeTxImmediate(this.client.ptb.getTx(), this.rl);

          if (result.txStatus.effects?.status.status === 'success') {
            console.log(`📌  Successfully updated subname settings for ${name}\n`);
          }
        }
      });
    });

    this.commands.set('extend-subname', async (args) => {
      await this.executeWithErrorHandling(async () => {
        if (args.length < 2) {
          console.log('\nUsage: extend-subname <nft_id> <expiration_timestamp>\n');
          return;
        }

        let nftId = args[0].trim();
        if (!nftId.startsWith('0x')) {
          nftId = `0x${nftId}`;
        }

        const expirationMs = parseInt(args[1].trim());

        if (isNaN(expirationMs)) {
          console.log('\nError: expiration_timestamp must be a valid number in milliseconds\n');
          return;
        }

        const isSuccess = await (this.client.ptb as NSPTB).extendSubNameExpiration(
          nftId,
          expirationMs,
        );

        if (isSuccess) {
          await this.client.printCommand();
          const result = await this.client.executeTxImmediate(this.client.ptb.getTx(), this.rl);

          if (result.txStatus.effects?.status.status === 'success') {
            console.log(
              `📌  Successfully extended expiration for subname to ${new Date(expirationMs).toISOString()}\n`,
            );
          }
        }
      });
    });

    this.commands.set('create-leaf', async (args) => {
      await this.executeWithErrorHandling(async () => {
        if (args.length < 3) {
          console.log('\nUsage: create-leaf <parent_nft_id> <name> <target_address>\n');
          return;
        }

        let parentNftId = args[0].trim();
        if (!parentNftId.startsWith('0x')) {
          parentNftId = `0x${parentNftId}`;
        }

        const name = args[1].trim();

        let targetAddress = args[2].trim();
        if (!targetAddress.startsWith('0x')) {
          targetAddress = `0x${targetAddress}`;
        }

        const isSuccess = await (this.client.ptb as NSPTB).createLeafSubName(
          parentNftId,
          name,
          targetAddress,
        );

        if (isSuccess) {
          await this.client.printCommand();
          const result = await this.client.executeTxImmediate(this.client.ptb.getTx(), this.rl);

          if (result.txStatus.effects?.status.status === 'success') {
            console.log(`📌  Successfully created leaf subname ${name}\n`);
          }
        }
      });
    });

    this.commands.set('remove-leaf', async (args) => {
      await this.executeWithErrorHandling(async () => {
        if (args.length < 2) {
          console.log('\nUsage: remove-leaf <parent_nft_id> <name>\n');
          return;
        }

        let parentNftId = args[0].trim();
        if (!parentNftId.startsWith('0x')) {
          parentNftId = `0x${parentNftId}`;
        }

        const name = args[1].trim();

        const isSuccess = await (this.client.ptb as NSPTB).removeLeafSubName(parentNftId, name);

        if (isSuccess) {
          await this.client.printCommand();
          const result = await this.client.executeTxImmediate(this.client.ptb.getTx(), this.rl);

          if (result.txStatus.effects?.status.status === 'success') {
            console.log(`📌  Successfully removed leaf subname ${name}\n`);
          }
        }
      });
    });

    this.commands.set('set-data', async (args) => {
      await this.executeWithErrorHandling(async () => {
        if (args.length < 3) {
          console.log('\nUsage: set-data <nft_id> <key> <value> [is_subname]\n');
          return;
        }

        let nftId = args[0].trim();
        if (!nftId.startsWith('0x')) {
          nftId = `0x${nftId}`;
        }

        const key = args[1].trim();
        const value = args[2].trim();
        const isSubname = args.length > 3 ? args[3].trim().toLowerCase() === 'true' : false;

        const isSuccess = await (this.client.ptb as NSPTB).setUserData(
          nftId,
          key,
          value,
          isSubname,
        );

        if (isSuccess) {
          await this.client.printCommand();
          const result = await this.client.executeTxImmediate(this.client.ptb.getTx(), this.rl);

          if (result.txStatus.effects?.status.status === 'success') {
            console.log(`📌  Successfully set ${key} metadata for domain to "${value}"\n`);
          }
        }
      });
    });

    this.commands.set('burn-expired', async (args) => {
      await this.executeWithErrorHandling(async () => {
        if (args.length < 1) {
          console.log('\nUsage: burn-expired <nft_id> [is_subname]\n');
          return;
        }

        let nftId = args[0].trim();
        if (!nftId.startsWith('0x')) {
          nftId = `0x${nftId}`;
        }

        const isSubname = args.length > 1 ? args[1].trim().toLowerCase() === 'true' : false;

        const isSuccess = await (this.client.ptb as NSPTB).burnExpiredName(nftId, isSubname);

        if (isSuccess) {
          await this.client.printCommand();
          const result = await this.client.executeTxImmediate(this.client.ptb.getTx(), this.rl);

          if (result.txStatus.effects?.status.status === 'success') {
            console.log(`📌  Successfully burned expired domain\n`);
          }
        }
      });
    });
  }
}
