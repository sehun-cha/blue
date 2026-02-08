import { SuiWriter } from '../../sui/write';
import { PTB } from './ptb';
import { SuinsTransaction } from '@mysten/suins';
import * as TX_TYPES from '../types';

/**
 * NSPTB is a PTB for the Name Service
 */
export class NSPTB extends PTB {
  constructor(client: SuiWriter) {
    super(client);
  }

  /**
   * Registers a name on the blockchain
   * @param name The name to register
   * @param years The number of years to register the name for
   * @param payType The type of coin to use for payment
   * @returns True if the name was registered successfully, false otherwise
   * @throws Error if the name registration fails
   */
  async registerName(name: string, years: number, payType: string) {
    try {
      const { coinConfig, coin, priceInfo } = await this.prepareSuinsPayment(payType, years);
      const suinsTx = new SuinsTransaction(this.client.nsClient, this.tx);

      // Build the transaction to register the name
      const nft = suinsTx.register({
        domain: name,
        years: years,
        coinConfig,
        coin,
        priceInfoObjectId: priceInfo?.[0] || null, // Only required for SUI/NS
      });

      // Transfer the name's NFT
      if (nft) {
        const sender = this.tx.getData()?.sender ?? '';
        if (!sender) {
          throw new Error('Transaction sender is not set');
        }
        await this.tx.transferObjects([nft], sender);

        const command: TX_TYPES.RegisterNameCommand = {
          type: TX_TYPES.TransactionType.REGISTER_NAME,
          name: name,
          years: years,
          sender: sender,
        };

        const result = await this.simulate([command]);
        if (result == false) {
          return false;
        }
        return true;
      } else {
        throw new Error('Failed to register name');
      }
    } catch (error) {
      throw error;
    }
  }

  /**
   * Renews a name on the blockchain
   * @param nftId The ID of the name NFT to renew
   * @param years The number of years to renew the name for
   * @param payType The type of coin to use for payment
   * @returns True if the name was renewed successfully, false otherwise
   * @throws Error if the name renewal fails
   */
  async renewName(nftId: string, years: number, payType: string) {
    try {
      const { coinConfig, coin, priceInfo } = await this.prepareSuinsPayment(payType, years);
      const suinsTx = new SuinsTransaction(this.client.nsClient, this.tx);

      // Build the transaction to renew the name
      suinsTx.renew({
        nft: nftId,
        years: years,
        coinConfig,
        coin,
        priceInfoObjectId: priceInfo?.[0] || null, // Only required for SUI/NS
      });

      const command: TX_TYPES.RenewNameCommand = {
        type: TX_TYPES.TransactionType.RENEW_NAME,
        nftId: nftId,
        years: years,
        sender: this.tx.getData()?.sender ?? '',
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

  /**
   * Sets the target address for a name
   * @param nftId The ID of the name NFT
   * @param address The target address to set
   * @returns True if the target was set successfully, false otherwise
   * @throws Error if the target setting fails
   */
  async setTarget(nftId: string, address: string) {
    try {
      const suinsTx = new SuinsTransaction(this.client.nsClient, this.tx);
      suinsTx.setTargetAddress({
        nft: nftId,
        address: address,
        isSubname: false,
      });

      const command: TX_TYPES.SetTargetCommand = {
        type: TX_TYPES.TransactionType.SET_TARGET,
        nftId: nftId,
        address: address,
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

  /**
   * Sets a name as the default name for the sender
   * @param name The name to set as default
   * @returns True if the name was set as default successfully, false otherwise
   * @throws Error if setting the default name fails
   */
  async setDefaultName(name: string) {
    try {
      const suinsTx = new SuinsTransaction(this.client.nsClient, this.tx);
      suinsTx.setDefault(name);

      const command: TX_TYPES.SetDefaultNameCommand = {
        type: TX_TYPES.TransactionType.SET_DEFAULT_NAME,
        name: name,
        sender: this.tx.getData()?.sender ?? '',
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

  /**
   * Creates a subname
   * @param parentNftId The ID of the parent name NFT
   * @param subName The subname to create
   * @param expirationMs The expiration timestamp in milliseconds
   * @param allowChildCreation Whether to allow the subname to create more nested subnames
   * @param allowTimeExtension Whether to allow the subname to extend its expiration time
   * @returns True if the subname was created successfully, false otherwise
   * @throws Error if the subname creation fails
   */
  async createSubName(
    parentNftId: string,
    subName: string,
    expirationMs: number,
    allowChildCreation: boolean = true,
    allowTimeExtension: boolean = true,
  ) {
    try {
      const suinsTx = new SuinsTransaction(this.client.nsClient, this.tx);

      // Build the transaction to create a subname
      const subNameNft = suinsTx.createSubName({
        parentNft: parentNftId,
        name: subName,
        expirationTimestampMs: expirationMs,
        allowChildCreation: allowChildCreation,
        allowTimeExtension: allowTimeExtension,
      });

      // Transfer the subname's NFT
      if (subNameNft) {
        const sender = this.tx.getData()?.sender ?? '';
        if (!sender) {
          throw new Error('Transaction sender is not set');
        }
        await this.tx.transferObjects([subNameNft], sender);

        const command: TX_TYPES.CreateSubNameCommand = {
          type: TX_TYPES.TransactionType.CREATE_SUBNAME,
          parentNftId: parentNftId,
          subName: subName,
          expirationMs: expirationMs,
          allowChildCreation: allowChildCreation,
          allowTimeExtension: allowTimeExtension,
          sender: sender,
        };

        const result = await this.simulate([command]);
        if (result == false) {
          return false;
        }
        return true;
      } else {
        throw new Error('Failed to create subname');
      }
    } catch (error) {
      throw error;
    }
  }

  /**
   * Edits a subname's setup (allows the parent holder to modify settings)
   * @param name The subname to edit
   * @param parentNftId The ID of the parent name NFT
   * @param allowChildCreation Whether to allow the subname to create more nested subnames
   * @param allowTimeExtension Whether to allow the subname to extend its expiration time
   * @returns True if the subname setup was edited successfully, false otherwise
   * @throws Error if editing the subname setup fails
   */
  async editSubNameSetup(
    name: string,
    parentNftId: string,
    allowChildCreation: boolean,
    allowTimeExtension: boolean,
  ) {
    try {
      const suinsTx = new SuinsTransaction(this.client.nsClient, this.tx);

      // Build the transaction to edit the setup of a subname
      suinsTx.editSetup({
        name: name,
        parentNft: parentNftId,
        allowChildCreation: allowChildCreation,
        allowTimeExtension: allowTimeExtension,
      });

      const command: TX_TYPES.EditSubNameSetupCommand = {
        type: TX_TYPES.TransactionType.EDIT_SUBNAME_SETUP,
        name: name,
        parentNftId: parentNftId,
        allowChildCreation: allowChildCreation,
        allowTimeExtension: allowTimeExtension,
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

  /**
   * Extends a subname's expiration (only available if the parent allows time extension)
   * @param nftId The ID of the subname NFT
   * @param expirationMs The new expiration timestamp in milliseconds
   * @returns True if the expiration was extended successfully, false otherwise
   * @throws Error if extending the expiration fails
   */
  async extendSubNameExpiration(nftId: string, expirationMs: number) {
    try {
      const suinsTx = new SuinsTransaction(this.client.nsClient, this.tx);

      // Build the transaction to extend the expiration of a subname
      suinsTx.extendExpiration({
        nft: nftId,
        expirationTimestampMs: expirationMs,
      });

      const command: TX_TYPES.ExtendSubNameExpirationCommand = {
        type: TX_TYPES.TransactionType.EXTEND_SUBNAME_EXPIRATION,
        nftId: nftId,
        expirationMs: expirationMs,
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

  /**
   * Creates a leaf subname (a subname with a target address and no NFT of its own)
   * @param parentNftId The ID of the parent name NFT
   * @param name The leaf subname to create
   * @param targetAddress The target address for the leaf subname
   * @returns True if the leaf subname was created successfully, false otherwise
   * @throws Error if the leaf subname creation fails
   */
  async createLeafSubName(parentNftId: string, name: string, targetAddress: string) {
    try {
      const suinsTx = new SuinsTransaction(this.client.nsClient, this.tx);

      // Build the transaction to create a leaf subname
      suinsTx.createLeafSubName({
        parentNft: parentNftId,
        name: name,
        targetAddress: targetAddress,
      });

      const command: TX_TYPES.CreateLeafSubNameCommand = {
        type: TX_TYPES.TransactionType.CREATE_LEAF_SUBNAME,
        parentNftId: parentNftId,
        name: name,
        targetAddress: targetAddress,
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

  /**
   * Removes a leaf subname
   * @param parentNftId The ID of the parent name NFT
   * @param name The leaf subname to remove
   * @returns True if the leaf subname was removed successfully, false otherwise
   * @throws Error if removing the leaf subname fails
   */
  async removeLeafSubName(parentNftId: string, name: string) {
    try {
      const suinsTx = new SuinsTransaction(this.client.nsClient, this.tx);

      // Build the transaction to remove a leaf subname
      suinsTx.removeLeafSubName({
        parentNft: parentNftId,
        name: name,
      });

      const command: TX_TYPES.RemoveLeafSubNameCommand = {
        type: TX_TYPES.TransactionType.REMOVE_LEAF_SUBNAME,
        parentNftId: parentNftId,
        name: name,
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

  /**
   * Sets user data for a name (currently supports AVATAR and IPFS hash and Walrus site ID)
   * @param nftId The ID of the name NFT
   * @param key The metadata key (avatar, contentHash, or walrusSiteId)
   * @param value The value to set
   * @param isSubname Whether this is a subname
   * @returns True if the user data was set successfully, false otherwise
   * @throws Error if setting user data fails
   */
  async setUserData(nftId: string, key: string, value: string, isSubname: boolean = false) {
    try {
      const suinsTx = new SuinsTransaction(this.client.nsClient, this.tx);

      // Build the transaction to set the metadata
      suinsTx.setUserData({
        nft: nftId,
        key: key,
        value: value,
        isSubname: isSubname,
      });

      const command: TX_TYPES.SetUserDataCommand = {
        type: TX_TYPES.TransactionType.SET_USER_DATA,
        nftId: nftId,
        key: key,
        value: value,
        isSubname: isSubname,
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

  /**
   * Burns an expired name to get back storage rebates
   * @param nftId The ID of the expired name NFT
   * @param isSubname Whether this is a subname
   * @returns True if the name was burned successfully, false otherwise
   * @throws Error if burning the expired name fails
   */
  async burnExpiredName(nftId: string, isSubname: boolean = false) {
    try {
      const suinsTx = new SuinsTransaction(this.client.nsClient, this.tx);

      // Build the transaction to burn the expired name
      suinsTx.burnExpired({
        nft: nftId,
        isSubname: isSubname,
      });

      const command: TX_TYPES.BurnExpiredNameCommand = {
        type: TX_TYPES.TransactionType.BURN_EXPIRED_NAME,
        nftId: nftId,
        isSubname: isSubname,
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
