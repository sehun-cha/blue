import { ClientWithExtensions } from '@mysten/sui/dist/cjs/experimental';
import { SuiOptions } from '../options';
import { ConsoleCommand } from './console';
import * as CONSOLE_CONST from './const';
import { WalrusClient } from '@mysten/walrus';
import { SuiClient } from '@mysten/sui/dist/cjs/client';
import { Signer } from '@mysten/sui/dist/cjs/cryptography';
import { BoxDisplayUtil } from '../../utils/display';
import fs from 'fs';
import { promptInput } from '../../utils/prompt';

/**
 * WalrusConsoleCommand - Walrus specialized console
 */
export class WalrusConsoleCommand extends ConsoleCommand {
  /**
   * Creates a new WalrusConsoleCommand instance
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

    this.client.walrusClient = new WalrusClient({
      network: this.config.chain.network as 'mainnet' | 'testnet',
      suiClient: this.client.client as ClientWithExtensions<{ jsonRpc: SuiClient }>,
    });
  }

  registerCommands() {
    super.registerCommands();
    // help command with alias
    this.registerWithAliases(
      async () => {
        console.log(CONSOLE_CONST.WALRUS_CONSOLE_COMMNADS_BOX);
      },
      'help',
      'h',
    );

    this.commands.set('cost', async (args) => {
      await this.executeWithErrorHandling(async () => {
        const filePath = args[0].trim();
        const epochs = parseInt(args[1].trim());

        // Read file to get its size
        const file = fs.readFileSync(filePath);
        const sizeInBytes = file.length;

        const result = await this.client.walrusClient?.storageCost(sizeInBytes, epochs);

        if (result) {
          const rows: [string, string, string?][] = [
            [
              'File Size',
              `${(sizeInBytes / (1024 * 1024)).toFixed(2)} MB (${sizeInBytes.toLocaleString()} bytes)`,
              'green',
            ],
            ['Storage Epochs', epochs.toString(), 'blue'],
            [
              'Storage Cost',
              `${result.storageCost} MIST (${Number(result.storageCost) / 1000000000} WAL)`,
            ],
            [
              'Write Cost',
              `${result.writeCost} MIST (${Number(result.writeCost) / 1000000000} WAL)`,
            ],
            [
              'Total Cost',
              `${result.totalCost} MIST (${Number(result.totalCost) / 1000000000} WAL)`,
              'yellow',
            ],
          ];
          BoxDisplayUtil.displayBox('Storage Cost Estimation', rows);
        } else {
          console.log('Failed to get storage cost');
        }
      });
    });

    this.commands.set('upload', async (args) => {
      await this.executeWithErrorHandling(async () => {
        const filePath = args[0].trim();
        const epochs = parseInt(args[1].trim());
        const file = fs.readFileSync(filePath);

        const sizeInBytes = file.length;

        try {
          const result = await this.client.walrusClient?.storageCost(sizeInBytes, epochs);

          if (result) {
            const rows: [string, string, string?][] = [
              [
                'File Size',
                `${(sizeInBytes / (1024 * 1024)).toFixed(2)} MB (${sizeInBytes.toLocaleString()} bytes)`,
                'green',
              ],
              ['Storage Epochs', epochs.toString(), 'blue'],
              [
                'Storage Cost',
                `${result.storageCost} MIST (${Number(result.storageCost) / 1000000000} WAL)`,
              ],
              [
                'Write Cost',
                `${result.writeCost} MIST (${Number(result.writeCost) / 1000000000} WAL)`,
              ],
              [
                'Total Cost',
                `${result.totalCost} MIST (${Number(result.totalCost) / 1000000000} WAL)`,
                'yellow',
              ],
            ];
            BoxDisplayUtil.displayBox('Storage Cost Estimation', rows);

            const writeBlob = await promptInput(
              'Are you sure you want to write the blob? (y/n): ',
              this.rl,
            );
            console.log('');

            if (!this.client.keypair) {
              await this.client.importKeypair(this.rl);
            }

            if (writeBlob.toLowerCase() === 'y') {
              const isDeletable = await promptInput('Make deletable? (y/n): ', this.rl);
              const isImage = await promptInput('Is this an image? (y/n): ', this.rl);
              const imgType = await promptInput('Image type (png/jpg/jpeg): ', this.rl);

              console.log('\nPlease wait for the blob to be uploaded...\n');
              const writeResult = await this.client.walrusClient?.writeBlob({
                blob: file,
                deletable: isDeletable.toLowerCase() === 'y',
                epochs: epochs,
                signer: this.client.keypair as Signer,
                attributes: {
                  'content-type':
                    isImage.toLowerCase() === 'y' ? `image/${imgType}` : 'application/octet-stream',
                },
              });

              if (writeResult?.blobId) {
                const blobObject = writeResult.blobObject;
                const link =
                  this.config.chain.network === 'mainnet'
                    ? 'https://walrus.blockscope.net'
                    : 'https://walrus-testnet.blockscope.net';
                const rows: [string, string, string?][] = [
                  ['Blob ID', writeResult.blobId, 'cyan'],
                  ['Object ID', blobObject.id?.id || 'N/A', 'yellow'],
                  [
                    'Size',
                    blobObject.size
                      ? `${(parseInt(blobObject.size) / (1024 * 1024)).toFixed(2)} MB (${parseInt(blobObject.size).toLocaleString()} bytes)`
                      : 'N/A',
                    'green',
                  ],
                  ['Link', `${link}/v1/blobs/${writeResult.blobId}`, 'purple'],
                  ['Start Epoch', blobObject.storage?.start_epoch?.toString() || 'N/A', 'cyan'],
                  ['End Epoch', blobObject.storage?.end_epoch?.toString() || 'N/A', 'cyan'],
                  ['Encoding Type', blobObject.encoding_type?.toString() || 'N/A'],
                  ['Certified Epoch', blobObject.certified_epoch?.toString() || 'N/A'],
                  ['Deletable', blobObject.deletable ? 'Yes' : 'No'],
                  ['Storage ID', blobObject.storage?.id?.id || 'N/A'],
                  [
                    'Storage Size',
                    blobObject.storage?.storage_size
                      ? `${(parseInt(blobObject.storage.storage_size) / (1024 * 1024)).toFixed(2)} MB`
                      : 'N/A',
                  ],
                ];
                BoxDisplayUtil.displayBox('Upload Result', rows);
              } else {
                throw new Error('Failed to write blob');
              }
            }
          } else {
            throw new Error('Failed to get storage cost');
          }
        } catch (error) {
          throw new Error(`Failed to upload blob : ${String(error)}`);
        }
      });
    });
  }
}
