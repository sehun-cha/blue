import { DeepBookClient } from '@mysten/deepbook-v3';
import { SuiWriter } from '../../sui/write';
import { PTB } from './ptb';
import * as TX_TYPES from '../types';
/**
 * DBPTB is a PTB for the DeepBook V3
 */
export class DBPTB extends PTB {
  dbClient: DeepBookClient;

  constructor(client: SuiWriter) {
    super(client);

    const coins = {
      VOX: {
        address: '0x9165a00c87aab5e1acfe725320915ec31d31ae98c519abed2959fdf5c2228625',
        type: '0x9165a00c87aab5e1acfe725320915ec31d31ae98c519abed2959fdf5c2228625::vox::VOX',
        scalar: 1000000000,
      },
    };

    this.dbClient = new DeepBookClient({
      client: this.client.client,
      address: this.client.sender,
      env: this.client.client.network === 'mainnet' ? 'mainnet' : 'testnet',
      coins: {
        ...coins,
      },
    });
  }

  async createPool(
    baseCoinKey: string,
    quoteCoinKey: string,
    tickSize: number,
    lotSize: number,
    minSize: number,
  ) {
    try {
      this.tx.add(
        this.dbClient.deepBook.createPermissionlessPool({
          baseCoinKey: baseCoinKey,
          quoteCoinKey: quoteCoinKey,
          tickSize: tickSize,
          lotSize: lotSize,
          minSize: minSize,
        }),
      );

      const command: TX_TYPES.CreatePoolCommand = {
        type: TX_TYPES.TransactionType.CREATE_POOL,
        baseCoinKey: baseCoinKey,
        quoteCoinKey: quoteCoinKey,
        tickSize: tickSize,
        lotSize: lotSize,
        minSize: minSize,
      };

      const result = await this.simulate([command]);
      if (result == false) {
        return false;
      }
      return true;
    } catch (error) {
      throw error;
    }
  }
}
