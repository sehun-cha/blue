import { decryptPrivateKey, KeystoreData, createKeypairFromPrivateKey } from '../keystore/keystore';
import { SuiWriter } from '../sui/write';
import { BlueLogger } from '../utils/logger';
import fs from 'fs';

const network = 'devnet';
const sender = '0xb64b18500f189cd5a9d7de7567e84246083a3fe330419f7c610903aa0b418ee5';
const keystorePath =
  '/Users/zzase/Desktop/ug/test/devnet_owner/0xb64b18500f189cd5a9d7de7567e84246083a3fe330419f7c610903aa0b418ee5_keystore.json';
const password = 'Tkrtmtlqekffj11!';
const threshold = 1;

const user = '0x3282cf3020934596acd747067fb216406ce53e840f34bad8540819ab69c9a5e0';
const userKeystorePath =
  '/Users/zzase/Desktop/ug/test/0x3282cf3020934596acd747067fb216406ce53e840f34bad8540819ab69c9a5e0_keystore.json';
const userPassword = '1';

export const PACKAGE_ID = '0x3869c65d09be15ebfc7f94852396258ad7532e304d85c138bb9808db095766b6';
export const RECORDER_ID = '0x9af9d78434ab8f07f978be5bc26b4c7e2752abca395c7ff5a29c93dbff352e98';
export const PAYMENT_REGISTRY_ID =
  '0x37030ed9aa6c48abeec9d6198fe8f2f24b18ebdac703fba2a87708489ad36bdd';
export const ROUND_ID = '0x3310bc605323f524bd96a5b49aa971084a5f7c1a5eeeced5c2cc9ac80d0d18b9';
export const REVENUE_VAULT_ID =
  '0x7fe9432549580e909730aff337b5f61139491e6103c8d02a123850d334842a9b';
export const TOKEN_POLICY_ID = '0x8bd12bd44c0387431915ec4d352801f0d67d952c27e5670b74b54fb945914aa5';
export const PRIZE_POOL_ID = '0x1a134933f442694bb5262878e6a7f78a48bf3f1a0cbd29ba030959046bdb8ace';
export const DRACHMA_TREASURY_CAP_ID =
  '0xc32c3f35b530b635d9e9ccb22e2b30aa063213b8b100326a9364aac227265f22';
export const CLOCK = '0x6';

const TICKET_PRICE = 1000000000;

export function newClient() {
  let keystoreData: KeystoreData = {
    scheme: 'ed25519',
    encrypted: '',
    iv: '',
    shared: 0,
    threshold: 0,
    index: 0,
    address: '',
  };

  const logger = BlueLogger.getLogger('simulator', {
    logLevel: 'debug',
    logToFile: false,
    outputDir: './logs/simulator',
  });

  const writer = new SuiWriter(network, sender, threshold, logger);
  keystoreData = JSON.parse(fs.readFileSync(keystorePath, 'utf8'));
  let privateKeyHex = decryptPrivateKey(keystoreData.encrypted, keystoreData.iv, password);

  const keypair = createKeypairFromPrivateKey(keystoreData.scheme, privateKeyHex);

  writer.keypair = keypair;

  return writer;
}

export function newUserClient() {
  let keystoreData: KeystoreData = {
    scheme: 'ed25519',
    encrypted: '',
    iv: '',
    shared: 0,
    threshold: 0,
    index: 0,
    address: '',
  };

  const logger = BlueLogger.getLogger('simulator', {
    logLevel: 'debug',
    logToFile: false,
    outputDir: './logs/simulator',
  });

  const writer = new SuiWriter(network, user, threshold, logger);
  keystoreData = JSON.parse(fs.readFileSync(userKeystorePath, 'utf8'));
  let privateKeyHex = decryptPrivateKey(keystoreData.encrypted, keystoreData.iv, userPassword);

  const keypair = createKeypairFromPrivateKey(keystoreData.scheme, privateKeyHex);

  writer.keypair = keypair;

  return writer;
}

export async function mintDP(client: SuiWriter, amount: number) {
  await client.ptb.moveCall(
    PACKAGE_ID,
    'drachma',
    'mint_and_transfer',
    [DRACHMA_TREASURY_CAP_ID, amount.toString(), user],
    [],
  );

  await client.writeTx();
}

export async function createGame(client: SuiWriter) {
  await client.ptb.moveCall(
    PACKAGE_ID,
    'league_book',
    'create_and_share_game',
    [RECORDER_ID, 'Sky Hill'],
    [],
  );

  await client.writeTx();
}

export async function createLeague(client: SuiWriter, gameId: string) {
  await client.ptb.moveCall(
    PACKAGE_ID,
    'league_book',
    'create_and_share_league',
    [RECORDER_ID, gameId, 'Iron League'],
    [],
  );

  await client.writeTx();
}

export async function createSeason(client: SuiWriter, leagueId: string) {
  const startDate = getCurrentTimeStamp() + 60 * 1000; // 1 minute later
  const endDate = startDate + 60 * 60 * 24 * 30 * 1000; // 30 days later

  await client.ptb.moveCall(
    PACKAGE_ID,
    'league_book',
    'create_and_share_season',
    [RECORDER_ID, leagueId, startDate.toString(), endDate.toString(), CLOCK],
    [],
  );

  await client.writeTx();
}

export async function createRound(client: SuiWriter, seasonId: string) {
  const startDate = getCurrentTimeStamp() + 60 * 1000; // 1 minute later
  const endDate = startDate + 60 * 60 * 24 * 7 * 1000; // 7 days later

  await client.ptb.moveCall(
    PACKAGE_ID,
    'league_book',
    'create_and_share_round',
    [
      RECORDER_ID,
      seasonId,
      startDate.toString(),
      endDate.toString(),
      TICKET_PRICE.toString(),
      CLOCK,
    ],
    [],
  );

  await client.writeTx();
}

export function getCurrentTimeStamp(): number {
  return Date.now();
}
