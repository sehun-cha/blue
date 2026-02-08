import { BLUE, CYAN, RESET, PURPLE, GRAY } from '../../utils/colors';
import { CommandItem, createBox } from '../../utils/art';

// Logo with applied colors
export const WELCOME_BLUE = `
                                                  ${CYAN}⚓ Welcome to BLUE ⚓${RESET}
${BLUE}                      ###                                                                                                    
                      ###                                                                                                    
                      ######                                                                                                 
                      ######                                                                                                 
                      ###              ##############     ######          ######       ######   ###############             
                  ############         #################  ######          ######       ######   ###############             
                      ###              #################  ######          ######       ######   ###############             
                    ########           ######     ######  ######          ######       ######   #####                       
                    ########           ######    #######  ######          ######       ######   ##############               
                  ##############       ###############    ######          ######       ######   ##############              
                ################       ################   ######          ######       ######   ##############              
                ################       ######     ####### ######          ######       ######   #####                       
                                       ######     ####### ######          #######     #######   #####                       
            #######################    ################## ################ #################    ###############             
            ############################################  ################  ###############     ###############             
           *#########################################     ################    ###########       ###############             
        ####################################                                                                            
      ########################################                                                                               
      #################                                                                                
                    ###########################                                                                               
    ######## #### #### #######################                                                                               
     ########################################                                                                                  
      ######################################                                                                                   
       ####################################${RESET}                                                                                `;

/**
 * Basic help commands for the console
 * Used to display available help options to the user
 */
export const CONSOLE_HELP: CommandItem[] = [
  [`${CYAN}help, h${RESET}`, 'Show commands of console'],
  [`${CYAN}quit, q, exit${RESET}`, 'Exit console'],
  [`${CYAN}clear, c${RESET}`, 'Clear screen'],
  [`${CYAN}active${RESET}`, 'If sender is not active, activate it'],
];

/**
 * Comprehensive list of all commands available in the console
 * Organized by category with descriptions and parameter details
 */
export const CONSOLE_COMMANDS: CommandItem[] = [
  [`${PURPLE}[Querying]${RESET}`, ''],
  [`${CYAN}balance${RESET} <address> <coin_type>`, 'Get balance of the address'],
  ['', `  - ${GRAY}<address> : address to get balance (default: sender)`],
  ['', `  - ${GRAY}<coin_type> : coin type to get balance, default is SUI`],
  [`${CYAN}coins${RESET} <address>`, 'Get all coins owned by the address'],
  ['', `  - ${GRAY}<address> : address to get coins (default: sender)`],
  [`${CYAN}obj${RESET} <object_ids>`, 'Get object by object ids (0x1,0x2,0x3,...)'],
  ['', `  - ${GRAY}<object_ids> : object ids to get object`],
  [`${CYAN}owned-obj${RESET} <address> <type>`, 'Get all objects owned by the address'],
  ['', `  - ${GRAY}<address> : owner address to get all objects (default: sender)`],
  ['', `  - ${GRAY}<type> : type of the object to get`],
  [`${CYAN}tx${RESET} <digest>`, 'Get transaction details by digest'],
  ['', `  - ${GRAY}<digest> : digest to get transaction`],
  [`${CYAN}movew${RESET}`, 'Move call, but do not execute. just print the return value'],
  [`${CYAN}commands${RESET}`, 'Show commands for transaction'],
  ['', ''],

  [`${PURPLE}[Transactions]${RESET}`, ''],
  [`${CYAN}transfer${RESET} <address> <amount>`, 'Transfer SUI to the address'],
  ['', `  - ${GRAY}<address> : address to transfer SUI`],
  ['', `  - ${GRAY}<amount> : amount to transfer SUI`],
  [`${CYAN}transfer-obj${RESET} <address> <object_ids>`, 'Transfer objects to the address'],
  ['', `  - ${GRAY}<address> : address to transfer objects`],
  ['', `  - ${GRAY}<object_ids> : object ids to transfer objects`],
  [`${CYAN}merge${RESET} <destination_coin_id> <coin_ids>`, 'Merge coins'],
  ['', `  - ${GRAY}<destination_coin_id> : destination coin id`],
  ['', `  - ${GRAY}<coin_ids> : coin ids to merge`],
  [`${CYAN}merge-all${RESET} <coin_type>`, 'Merge all coins of the type'],
  ['', `  - ${GRAY}<coin_type> : coin type to merge`],
  [`${CYAN}split${RESET} <coin_id> <amounts>`, 'Split coin'],
  ['', `  - ${GRAY}<coin_id> : coin id to split`],
  ['', `  - ${GRAY}<amounts> : amounts to split coin`],
  [`${CYAN}movec${RESET}`, 'Move call'],
  [`<package_id> <module> <function> <args>`, `  - ${GRAY}<package_id> : package id`],
  ['', `  - ${GRAY}<module> : module`],
  ['', `  - ${GRAY}<function> : function`],
  ['', `  - ${GRAY}<args> : args`],
  [`<package_id> <module> <function> <args>`, `  - ${GRAY}<package_id> : package id`],
  ['', `  - ${GRAY}<module> : module`],
  ['', `  - ${GRAY}<function> : function`],
  ['', `  - ${GRAY}<args> : args`],
  [`${CYAN}write${RESET}`, 'Write transaction with commands'],
  [`${CYAN}sign${RESET}`, 'Sign transaction'],
  [`${CYAN}send${RESET}`, 'Send transaction'],
  [`${CYAN}init${RESET}`, 'Initialize commands'],
];

export const NS_CONSOLE_COMMANDS: CommandItem[] = [
  [`${PURPLE}[Querying]${RESET}`, ''],
  [`${CYAN}price${RESET}`, 'Get price of the register domain'],
  [`${CYAN}renewal-price${RESET}`, 'Get renewal price'],
  [`${CYAN}discounts${RESET}`, 'Get discounts'],
  [`${CYAN}record${RESET} <n>`, 'Get record of the name'],
  ['', `  - ${GRAY}<n> : name to get record`],
  [`${CYAN}price-info${RESET} <coin_type>`, 'Get price info of the coin'],
  ['', `  - ${GRAY}<coin_type> : coin type to get price info (sui or ns)`],

  [`${PURPLE}[Transactions]${RESET}`, ''],
  [`${CYAN}register${RESET} <n> <years> <pay_type>`, 'Register name'],
  ['', `  - ${GRAY}<n> : name to register`],
  ['', `  - ${GRAY}<years> : years to register (1 ~ 5 / default : 1)`],
  ['', `  - ${GRAY}<pay_type> : pay type to register (sui, ns, usdc / default : sui)`],
  [`${CYAN}renew${RESET} <nft_id> <years> <pay_type>`, 'Renew name'],
  ['', `  - ${GRAY}<nft_id> : NFT ID of the name to renew`],
  ['', `  - ${GRAY}<years> : years to renew`],
  ['', `  - ${GRAY}<pay_type> : pay type to renew (sui, ns, usdc / default : sui)`],
  [`${CYAN}set-target${RESET} <nft_id> <address>`, 'Set name target address'],
  ['', `  - ${GRAY}<nft_id> : NFT ID of the name`],
  ['', `  - ${GRAY}<address> : target address to set`],
  [`${CYAN}set-default${RESET} <name>`, 'Set name as default for your address'],
  ['', `  - ${GRAY}<name> : name to set as default`],
  [`${CYAN}create-subname${RESET}`, 'Create a subname'],
  [
    `<parent_nft_id> <name> <exp_timestamp> `,
    `  - ${GRAY}<parent_nft_id> : NFT ID of the parent name`,
  ],
  [`[allow_child] [allow_extension]`, `  - ${GRAY}<name> : subname to create (without parent part`],
  ['', `  - ${GRAY}<exp_timestamp> : expiration timestamp in milliseconds`],
  ['', `  - ${GRAY}[allow_child] : allow child creation (true/false, default: true)`],
  ['', `  - ${GRAY}[allow_extension] : allow time extension (true/false, default: true)`],
  [`${CYAN}edit-subname${RESET}`, 'Edit subname setup'],
  [`<name> <parent_nft_id>`, `  - ${GRAY}<name> : full subname to edit`],
  [`[allow_child] [allow_extension]`, `  - ${GRAY}<parent_nft_id> : NFT ID of the parent name`],
  ['', `  - ${GRAY}<allow_child> : allow child creation (true/false)`],
  ['', `  - ${GRAY}<allow_extension> : allow time extension (true/false)`],
  [`${CYAN}extend-subname${RESET}`, 'Extend subname expiration'],
  [`<nft_id> <exp_timestamp>`, `  - ${GRAY}<nft_id> : NFT ID of the subname`],
  ['', `  - ${GRAY}<exp_timestamp> : new expiration timestamp in milliseconds`],
  [`${CYAN}create-leaf${RESET}`, 'Create a leaf subname'],
  [
    `<parent_nft_id> <name> <target_address>`,
    `  - ${GRAY}<parent_nft_id> : NFT ID of the parent name`,
  ],
  ['', `  - ${GRAY}<name> : leaf name to create (without parent part)`],
  ['', `  - ${GRAY}<target_address> : target address for the leaf subname`],
  [`${CYAN}remove-leaf${RESET} <parent_nft_id> <name>`, 'Remove a leaf subname'],
  ['', `  - ${GRAY}<parent_nft_id> : NFT ID of the parent name`],
  ['', `  - ${GRAY}<name> : leaf name to remove (without parent part)`],
  [`${CYAN}set-data${RESET}`, 'Set name metadata'],
  [`<nft_id> <key> <value> [is_subname]`, `  - ${GRAY}<nft_id> : NFT ID of the name`],
  ['', `  - ${GRAY}<key> : metadata key (avatar, contentHash, walrusSiteId)`],
  ['', `  - ${GRAY}<value> : metadata value to set`],
  ['', `  - ${GRAY}[is_subname] : is this a subname (true/false, default: false)`],
  [
    `${CYAN}burn-expired${RESET} <nft_id> [is_subname]`,
    'Burn expired name to get back storage rebates',
  ],
  ['', `  - ${GRAY}<nft_id> : NFT ID of the expired name`],
  ['', `  - ${GRAY}[is_subname] : is this a subname (true/false, default: false)`],
];

export const WALRUS_CONSOLE_COMMANDS: CommandItem[] = [
  [`${PURPLE}[Uploading]${RESET}`, ''],
  [`${CYAN}upload${RESET} <file_path> <epochs>`, 'Upload file to Walrus'],
  ['', `  - ${GRAY}<file_path> : file path to upload`],
  ['', `  - ${GRAY}<epochs> : epochs to upload`],
  [`${CYAN}cost${RESET} <file_path> <epochs>`, 'Get cost of uploading file to Walrus'],
  ['', `  - ${GRAY}<file_path> : file path to get cost`],
  ['', `  - ${GRAY}<epochs> : epochs to get cost`],
];

// ===== Helper Functions =====
/**
 * Function to display the currently active address
 * Shows wallet address with emoji
 */
export const PRINT_SENDER = function (address: string, active: boolean) {
  const sender = active ? `😎` : `🙂`;
  return `${sender}  Sender: ${address} (${active ? 'active' : 'inactive'})`;
};

export const PRINT_NETWORK = function (network: string) {
  return `🌊  Network: ${network}`;
};

export const PRINT_DB = function (host: string, port: number, dbType: string, database: string) {
  if (dbType === 'sqlite') {
    return `🛢  Database: ${dbType} - ${database}`;
  } else {
    return `🛢  Database: ${dbType} - ${database} (${host}:${port})`;
  }
};

/**
 * Creates a formatted box displaying all console commands
 * Used to present command help information to the user
 */
export const CONSOLE_COMMNADS_BOX = createBox('Commands', 116, 42, 74, CONSOLE_COMMANDS);
export const NS_CONSOLE_COMMNADS_BOX = createBox(
  'Sui NS Commands',
  116,
  42,
  74,
  NS_CONSOLE_COMMANDS,
);
export const WALRUS_CONSOLE_COMMNADS_BOX = createBox(
  'Walrus Commands',
  116,
  42,
  74,
  WALRUS_CONSOLE_COMMANDS,
);
export const CONSOLE_HELP_BOX = createBox('Commands', 116, 41, 74, CONSOLE_HELP);

/**
 * Console prompt string displayed before each user input
 */
export const CONSOLE_PROMPT = '⛴️  Blue >> ';

export const DEFAULT_PATH = process.env.HOME + '/.blue';
export const CONFIG_PATH = DEFAULT_PATH + '/configs/config.yaml';
export const KEYSTORE_PATH = DEFAULT_PATH + '/keystores';
export const LOG_PATH = DEFAULT_PATH + '/logs';
export const TX_PATH = DEFAULT_PATH + '/tx_files';
export const UNSIGNED_TX_PATH = TX_PATH + '/unsigned_txs';
export const SIGNED_TX_PATH = TX_PATH + '/signed_txs';
export const DB_PATH = DEFAULT_PATH + '/db/package.db';
export const PKG_PATH = DEFAULT_PATH + '/packages';
export const EXPORT_KEY_PATH = DEFAULT_PATH + '/export_keys';

export const DEFAULT_CONFIG = {
  network: 'testnet',
  auth: {
    sender: '',
    threshold: 1,
    keystore: '',
    password: '',
  },
  db: {
    type: 'sqlite',
    database: DB_PATH,
  },
  log: {
    logLevel: 'silly',
    logToFile: true,
  },
};
