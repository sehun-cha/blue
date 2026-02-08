import { CoinStruct, SuiObjectResponse, SuiTransactionBlockResponse } from '@mysten/sui/client';
import { BlueClient } from './client';
import { BoxDisplayUtil } from '../utils/display';
import {
  CoinConfig,
  CoinTypeDiscount,
  NameRecord,
  SuinsPriceList,
} from '@mysten/suins/dist/cjs/types';
import { Transaction } from '@mysten/sui/transactions';

/**
 * Interface for Sui object representation
 * Standardizes the object data structure for consistent handling
 */
export interface SuiObject {
  id: string;
  version: string;
  digest: string;
  type: string | null;
  content: any;
  owner: any;
  previousTransaction: string;
  storageRebate: string;
  display: any;
}

/**
 * Interface for content field structure
 * Used for handling object content fields
 */
export interface ContentField {
  name: string;
  value: any;
}

/**
 * Client for reading data from the Sui blockchain
 * Provides methods for querying objects, transactions, and balances
 */
export class SuiReader extends BlueClient {
  // ===== Constructor =====
  /**
   * Initialize the Sui reader client
   * @param net The network name (mainnet, testnet, devnet, localnet)
   */
  constructor(net: string, url?: string) {
    super(net, url);
  }

  // ===== Core Data Query Methods =====
  /**
   * Query Sui objects by their IDs
   * @param ids Array of object IDs to query
   * @returns Array of Sui objects
   */
  async getObject(ids: string[]): Promise<SuiObject[]> {
    const responses = await this.client.multiGetObjects({
      ids: ids,
      options: this.DEFAULT_OBJECT_OPTIONS,
    });

    return responses.map((response) => this.convertToSuiObject(response));
  }

  /**
   * Get all objects owned by an address
   * @param address The owner address
   * @returns Array of owned Sui objects
   */
  async getOwnedObjects(address: string, type?: string): Promise<SuiObject[]> {
    const objects = await this.client.getOwnedObjects({
      owner: address,
      filter: type ? { StructType: type } : undefined,
      options: this.DEFAULT_OBJECT_OPTIONS,
    });
    return objects.data.map((response) => this.convertToSuiObject(response));
  }

  /**
   * Get transaction information by digest
   * @param digest The transaction digest
   * @returns Transaction information
   */
  async getTransaction(digest: string): Promise<SuiTransactionBlockResponse> {
    return await this.client.getTransactionBlock({
      digest,
      options: this.DEFAULT_TRANSACTION_OPTIONS,
    });
  }

  /**
   * Get coin balance for an address
   * @param address The address to check balance for
   * @param coinType The coin type (default: SUI coin)
   * @returns Balance information (balance, coin type)
   */
  async getCoinBalance(
    address: string,
    coinType: string = '0x2::sui::SUI',
  ): Promise<{ balance: bigint; coinType: string }> {
    try {
      const balance = await this.client.getBalance({
        owner: address,
        coinType: coinType,
      });

      return {
        balance: BigInt(balance.totalBalance),
        coinType: balance.coinType,
      };
    } catch (error) {
      console.error(
        `   Failed to get coin balance: ${error instanceof Error ? error.message : String(error)}`,
      );
      return {
        balance: BigInt(0),
        coinType: coinType,
      };
    }
  }

  /**
   * Get all coin objects owned by an address
   * @param address The address to check
   * @returns Coin object information
   */
  async getCoins(
    address: string,
  ): Promise<{ data: CoinStruct[]; hasNextPage: boolean; nextCursor: string | null }> {
    try {
      const coins = await this.client.getAllCoins({
        owner: address,
      });

      return {
        data: coins.data,
        hasNextPage: coins.hasNextPage,
        nextCursor: coins.nextCursor || null,
      };
    } catch (error) {
      console.error(
        `   Failed to get coins: ${error instanceof Error ? error.message : String(error)}`,
      );
      return {
        data: [],
        hasNextPage: false,
        nextCursor: null,
      };
    }
  }

  /**
   * Get the name record for a given name
   * @param name The name to get the record for
   * @returns The name record or null if not found
   */
  async getNameRecord(name: string): Promise<NameRecord | null> {
    const nameRecord = await this.nsClient?.getNameRecord(name);
    return nameRecord || null;
  }

  /**
   * Get the price list for SuiNS names
   * @returns The price list
   */
  async getPriceList(): Promise<SuinsPriceList> {
    const priceList = await this.nsClient?.getPriceList();
    return priceList || new Map();
  }

  /**
   * Get the renewal price list for SuiNS names
   * @returns The renewal price list
   */
  async getRenewalPriceList(): Promise<SuinsPriceList> {
    const price = await this.nsClient?.getRenewalPriceList();
    return price || new Map();
  }

  /**
   * Get the coin type discount for SuiNS names
   * @returns The coin type discount
   */
  async getCoinTypeDiscount(): Promise<CoinTypeDiscount> {
    const discount = await this.nsClient?.getCoinTypeDiscount();
    return discount || new Map();
  }

  /**
   * Get the price info object for a given name
   * @param coin The coin to get the price info for
   * @returns The price info object
   */
  async getPriceInfoObject(coin: string): Promise<SuiObject | null> {
    // priceInfoObjectId is required for SUI/NS
    let coinConfig: CoinConfig | undefined;
    if (coin.toLowerCase() === 'ns') {
      coinConfig = this.nsClient?.config.coins.NS;
    } else if (coin.toLowerCase() === 'sui') {
      coinConfig = this.nsClient?.config.coins.SUI;
    } else {
      console.log(`\n⚠️  You must specify a valid coin type: SUI or NS\n`);
      return null;
    }

    const tx = new Transaction();

    const priceInfo = await this.nsClient?.getPriceInfoObject(tx, coinConfig?.feed || '');
    const objectId = priceInfo?.[0] || '';
    const [suiObject] = await this.getObject([objectId]);
    return suiObject;
  }

  /**
   * Get the object type for a given object ID
   * @param objectId The object ID to get the type for
   * @returns The object type
   */
  async getObjectType(objectId: string): Promise<string> {
    const objectType = await this.nsClient?.getObjectType(objectId);
    return objectType || '';
  }

  // ===== Core Display Methods =====
  /**
   * Format and print Sui object information
   * @param object The Sui object to display
   */
  printObject(object: SuiObject) {
    // Define rows to display
    const rows: [string, string, string?][] = [
      ['Type', object.type || 'N/A', object.type?.includes('::coin::') ? 'yellow' : 'green'],
      ['Owner', BoxDisplayUtil.formatOwner(object.owner), ''],
      ['Version', object.version || 'N/A', ''],
      ['Digest', object.digest, ''],
    ];

    // Add fields if content exists
    if (object.content && object.content.fields) {
      const fields = object.content.fields;
      const fieldKeys = Object.keys(fields);

      if (fieldKeys.length > 0) {
        // Add separator
        rows.push(['', '------------ Fields ------------', 'gray']);

        // Add each field as separate row
        fieldKeys.forEach((key, index) => {
          const value = fields[key];
          const formattedValue = this.formatFieldValue(value);

          // Only show 'Content' label for first row, blank for others
          const label = index === 0 ? 'Content' : '';
          rows.push([label, `${key}: ${formattedValue}`, '']);
        });
      }
    }

    console.log('');
    BoxDisplayUtil.displayBox(`Object: ${object.id}`, rows);
    console.log('');
  }

  /**
   * Print transaction information by digest
   * @param digest The transaction digest
   */
  async printTransaction(digest: string): Promise<void> {
    try {
      const tx = await this.getTransaction(digest);

      // Display basic transaction info
      BoxDisplayUtil.displayTransaction(tx);
      console.log('');

      // Display created objects if any
      if (tx.effects?.created && tx.effects.created.length > 0) {
        console.log(`💡  Created Objects (${tx.effects.created.length}):`);

        for (const obj of tx.effects.created) {
          if (obj.reference && obj.reference.objectId) {
            const objectId = obj.reference.objectId;
            const [suiObject] = await this.getObject([objectId]);

            if (suiObject) {
              this.printObject(suiObject);
              console.log('');
            }
          }
        }
      }

      // Display modified objects if any
      if (tx.effects?.mutated && tx.effects.mutated.length > 0) {
        console.log(`🔄  Modified Objects (${tx.effects.mutated.length}):`);

        for (const obj of tx.effects.mutated) {
          if (obj.reference && obj.reference.objectId) {
            const objectId = obj.reference.objectId;
            const [suiObject] = await this.getObject([objectId]);

            if (suiObject) {
              this.printObject(suiObject);
              console.log('');
            }
          }
        }
      }

      // Display deleted objects if any
      if (tx.effects?.deleted && tx.effects.deleted.length > 0) {
        console.log(`💥  Deleted Objects (${tx.effects.deleted.length}):`);
        console.log('');

        for (const obj of tx.effects.deleted) {
          if (obj.objectId) {
            console.log(`  Object ID: ${obj.objectId}`);
          }
        }
        console.log('');
      }
    } catch (error) {
      console.error(
        `   Failed to print transaction ${digest}: ${error instanceof Error ? error.message : String(error)}`,
      );
      console.log('');
    }
  }

  /**
   * Print coin balance information for an address
   * @param address The address to check balance for
   * @param coinType The coin type (default: SUI coin)
   */
  async printCoinBalance(address: string, coinType: string = '0x2::sui::SUI'): Promise<void> {
    const { balance, coinType: type } = await this.getCoinBalance(address, coinType);

    const rows: [string, string, string?][] = [
      ['Address', address, ''],
      ['Coin Type', BoxDisplayUtil.formatType(type), BoxDisplayUtil.getTypeColor(type)],
      ['Balance', balance.toString(), 'yellow'],
    ];

    BoxDisplayUtil.displayBox('Coin Balance', rows);
  }

  /**
   * Print all coin objects owned by an address
   * @param address The address to check
   */
  async printCoins(address: string): Promise<void> {
    try {
      const { data: coins, hasNextPage, nextCursor } = await this.getCoins(address);

      if (coins.length === 0) {
        console.log(`\n   No coins found for ${address}\n`);
        return;
      }

      // Group coins by type
      const coinsByType: Record<string, { count: number; totalBalance: bigint }> = {};

      for (const coin of coins) {
        const coinType = coin.coinType;
        if (!coinsByType[coinType]) {
          coinsByType[coinType] = { count: 0, totalBalance: BigInt(0) };
        }

        coinsByType[coinType].count += 1;
        coinsByType[coinType].totalBalance += BigInt(coin.balance);
      }

      // Display summary info
      const summaryRows: [string, string, string?][] = [
        ['Total', coins.length.toString(), 'yellow'],
        ['Coin Types', Object.keys(coinsByType).length.toString(), 'green'],
      ];

      BoxDisplayUtil.displayBox('Coin Summary', summaryRows);
      console.log('');

      // Display details for each coin type
      for (const [coinType, info] of Object.entries(coinsByType)) {
        const formattedType = BoxDisplayUtil.formatType(coinType);
        const typeColor = BoxDisplayUtil.getTypeColor(coinType);

        const coinRows: [string, string, string?][] = [
          ['Coin Type', formattedType, typeColor],
          ['Balance', info.totalBalance.toString(), ''],
          ['Objects', info.count.toString(), ''],
        ];

        BoxDisplayUtil.displayBox(`${formattedType} Coins`, coinRows);
        console.log('');
      }

      // Pagination info
      if (hasNextPage) {
        console.log(`   More coins available. Use cursor: ${nextCursor}\n`);
      }
    } catch (error) {
      console.error(
        `   Failed to print coins: ${error instanceof Error ? error.message : String(error)}`,
      );
      console.log('');
    }
  }

  // ===== Utility Methods =====
  /**
   * Convert SuiObjectResponse to SuiObject format
   * @param response The response from the Sui client
   * @returns Formatted SuiObject
   */
  private convertToSuiObject(response: SuiObjectResponse): SuiObject {
    if (response.error) {
      let objectId = '';

      if ('object_id' in response.error) {
        objectId = response.error.object_id;
      }

      return {
        id: objectId,
        version: '',
        digest: '',
        type: null,
        content: null,
        owner: null,
        previousTransaction: '',
        storageRebate: '',
        display: null,
      };
    }

    const data = response.data;
    return {
      id: data?.objectId || '',
      version: data?.version?.toString() || '',
      digest: data?.digest || '',
      type: data?.type || null,
      content: data?.content || null,
      owner: data?.owner || null,
      previousTransaction: data?.previousTransaction || '',
      storageRebate: data?.storageRebate?.toString() || '',
      display: data?.display || null,
    };
  }

  /**
   * Format field value for display
   * @param value The field value to format
   * @returns Formatted string representation
   */
  private formatFieldValue(value: any): string {
    if (value === null || value === undefined) {
      return 'null';
    }

    // Handle objects with nested fields
    if (typeof value === 'object') {
      if (Array.isArray(value)) {
        // For arrays, show up to 3 items and indicate total length
        const displayCount = Math.min(3, value.length);
        const items = value
          .slice(0, displayCount)
          .map((item) => this.formatFieldValue(item))
          .join(', ');
        return `[${items}${value.length > displayCount ? `, ... (${value.length} items)` : ''}]`;
      }

      // For objects with fields, show field count
      if (value.fields) {
        return JSON.stringify(value.fields); //`{${fieldCount} fields}`;
      }

      // For other objects, truncate if too long
      return JSON.stringify(value);
    }

    // For strings, limit length
    if (typeof value === 'string') {
      // if (value.length > 50) {
      //   return value.substring(0, 47) + '...';
      // }
      return value;
    }

    // For other primitive types, convert to string
    return String(value);
  }

  /**
   * Prints name record information in a formatted box
   * @param name The name being looked up
   * @param record The name record data
   */
  printNameRecord(name: string, record: NameRecord): void {
    const rows: [string, string, string?][] = [];

    // Add name and basic info
    rows.push(['Name', name, 'green']);

    // Add owner information if available
    if (record.nftId) {
      rows.push(['NFT ID', record.nftId, 'cyan']);
    }

    // Add address if available
    if (record.targetAddress) {
      rows.push(['Address', record.targetAddress, 'yellow']);
    }

    // Add expiration if available
    if (record.expirationTimestampMs) {
      rows.push(['Expires', record.expirationTimestampMs.toString(), '']);
    }

    if (record.data) {
      const formattedValue = BoxDisplayUtil.formatAsPrettyJson(record.data);
      const jsonLines = formattedValue.split('\n');

      // Add each line of the formatted JSON as a separate row
      jsonLines.forEach((line, i) => {
        const field = i === 0 ? 'Data' : '';
        const valueLine = i === 0 ? `${line}` : `       ${line}`;
        rows.push([field, valueLine, '']);
      });
    }

    if (record.avatar) {
      rows.push(['Avatar', record.avatar, '']);
    }

    if (record.contentHash) {
      rows.push(['Content Hash', record.contentHash, '']);
    }

    if (record.walrusSiteId) {
      rows.push(['Walrus Site', record.walrusSiteId, '']);
    }

    console.log('');
    BoxDisplayUtil.displayBox(`Name Record: ${name}`, rows);
  }

  /**
   * Prints name service price list information in a formatted box
   */
  async printPriceList(priceList: SuinsPriceList): Promise<void> {
    try {
      if (!priceList || priceList.size === 0) {
        console.log('\n⚠️  No price information available\n');
        return;
      }

      const rows: [string, string, string?][] = [];

      // Sort price list by name length for better display
      const sortedEntries = Array.from(priceList.entries()).sort(
        (a, b) => Number(a[0]) - Number(b[0]),
      ); // Sort by name length (key)

      // Add each length and price
      for (const [length, price] of sortedEntries) {
        // Format price with commas for better readability
        const formattedPrice = price.toLocaleString();
        const lengthStr = `${length[0]} ~ ${length[1]}`;
        rows.push([lengthStr, formattedPrice, '']);
      }

      BoxDisplayUtil.displayBox('SuiNS Registration Price List', rows);
    } catch (error) {
      console.error(
        `\n❌  Failed to fetch price list: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    }
  }

  /**
   * Prints coin type discount information in a formatted box
   */
  async printCoinTypeDiscount(discountMap: CoinTypeDiscount): Promise<void> {
    try {
      if (!discountMap || discountMap.size === 0) {
        console.log('\n⚠️  No discount information available\n');
        return;
      }

      const rows: [string, string, string?][] = [];

      // Add header
      rows.push(['Coin Type', 'Discount (%)', 'yellow']);

      // Sort by discount percentage (higher discount first)
      const sortedEntries = Array.from(discountMap.entries()).sort(
        (a, b) => Number(b[1]) - Number(a[1]),
      ); // Sort by discount percentage

      // Add each coin type and its discount percentage
      for (const [coinType, discount] of sortedEntries) {
        // Format the discount as a percentage
        const formattedDiscount = `${Number(discount)}%`;

        // Format coin type to be more readable
        const formattedCoinType = BoxDisplayUtil.formatType(coinType);

        rows.push([formattedCoinType, formattedDiscount, 'green']);
      }

      BoxDisplayUtil.displayBox('SuiNS Coin Type Discounts', rows);
      console.log(
        '📌  Note: These discounts apply when registering or renewing names using these coin types.',
      );
      console.log('📌  Use these coin types for registration/renewal to get discounted prices.\n');
    } catch (error) {
      console.error(
        `\n❌  Failed to fetch discount information: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    }
  }

  /**
   * Prints price info object details in a formatted box
   * @param priceInfoArray Array of price info object IDs
   * @param feedId The feed ID used for price info (optional)
   */
  async printPriceInfoObject(object: SuiObject): Promise<void> {
    try {
      if (!object) {
        console.log('\n⚠️  No price info objects available\n');
        return;
      }

      const typeDisplay = BoxDisplayUtil.formatType(object.type);

      // Define rows to display
      const rows: [string, string, string?][] = [
        ['Type', typeDisplay, object.type?.includes('::coin::') ? 'yellow' : 'green'],
      ];

      // Add fields if content exists
      if (object.content && object.content.fields) {
        const fields = object.content.fields;
        const fieldKeys = Object.keys(fields);

        if (fieldKeys.length > 0) {
          // Add each field as separate row
          fieldKeys.forEach((key) => {
            if (key === 'price_info') {
              const value = fields[key];
              const formattedValue = BoxDisplayUtil.formatAsPrettyJson(value);
              const jsonLines = formattedValue.split('\n');

              jsonLines.forEach((line, i) => {
                const field = i === 0 ? 'Data' : '';
                const valueLine = i === 0 ? `${line}` : `  ${line}`;
                rows.push([field, valueLine, '']);
              });
            }
          });
        }
      }

      console.log('');
      BoxDisplayUtil.displayBox(`Price Info: ${object.id}`, rows);
      console.log('');
    } catch (error) {
      console.error(
        `\n❌  Failed to display price info objects: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    }
  }

  /**
   * Prints object type information in a formatted box
   * @param objectId The object ID
   * @param objType The object type (if already known)
   */
  async printObjectType(objectId: string, objType?: string): Promise<void> {
    try {
      // If object type wasn't provided, fetch it
      const objectType = objType || (await this.getObjectType(objectId));

      if (!objectType) {
        console.log(`\n⚠️  No type information available for object: ${objectId}\n`);
        return;
      }

      const rows: [string, string, string?][] = [];

      // Add object ID
      rows.push(['Object ID', objectId, 'cyan']);

      // Parse type information
      const parts = objectType.split('::');
      if (parts.length === 3) {
        const [address, module, name] = parts;

        // Add detailed type information
        rows.push(['Package', address, 'yellow']);
        rows.push(['Module', module, 'green']);
        rows.push(['Type', name, 'purple']);
      } else {
        // Add raw type if not in standard format
        rows.push(['Type', objectType, 'blue']);
      }

      console.log('');
      BoxDisplayUtil.displayBox('Object Type Information', rows);
    } catch (error) {
      console.error(
        `\n❌  Failed to display object type: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    }
  }
}
