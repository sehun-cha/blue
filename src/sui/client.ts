import { Network, SuinsClient } from '@mysten/suins';
import { getFullnodeUrl, SuiClient } from '@mysten/sui/client';
import { WalrusClient } from '@mysten/walrus';

/**
 * Base Sui client class with common client configuration
 * Used as a foundation for reader and writer clients
 */
export class BlueClient {
  client: SuiClient;
  nsClient: SuinsClient;
  walrusClient?: WalrusClient;

  // Common options for object queries
  DEFAULT_OBJECT_OPTIONS = {
    showType: true,
    showContent: true,
    showOwner: true,
    showDisplay: true,
  };

  // Common options for transaction queries
  DEFAULT_TRANSACTION_OPTIONS = {
    showInput: true,
    showEffects: true,
    showEvents: true,
  };

  /**
   * Initialize the Sui client with network configuration
   * @param net The network name (mainnet, testnet, devnet, or localnet)
   * @param url The custom fullnode url
   */
  constructor(net: string, url?: string) {
    if (url) {
      console.log(`   - Using custom fullnode url: ${url}\n`);
    }
    const network = net as 'mainnet' | 'testnet' | 'devnet' | 'localnet';
    const fullnodeUrl = getFullnodeUrl(network);
    this.client = new SuiClient({
      url: url || fullnodeUrl,
      network: network,
    });

    if (network === 'mainnet' || network === 'testnet') {
      this.nsClient = new SuinsClient({
        client: this.client,
        network: network as Network,
      });
    } else {
      this.nsClient = new SuinsClient({
        client: this.client,
      });
    }
  }
}
