import * as common from '../common';
import { SuiWriter } from '../../sui/write';

const PAYMENT_TOKEN =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiYWRtaW4iOnRydWUsImlhdCI6MTUxNjIzOTAyMn0.KMUFsIDTnFmyG3nMiGM6H9FNFUROf3wh7SmqJp-QV30';

async function createTicket(client: SuiWriter) {
  await client.ptb.moveCall(
    common.PACKAGE_ID,
    'payment',
    'create_payment_ticket',
    [common.RECORDER_ID, common.PAYMENT_REGISTRY_ID, PAYMENT_TOKEN, common.ROUND_ID, common.CLOCK],
    [],
  );

  await client.writeTx();
}

async function main() {
  const client = common.newClient();
  // await common.createGame(client);
  // await common.createLeague(client, '0xcfc238e83a09904988d93e39727f0bcde9b1e4df4fc805c711ae67c9b66af5db')
  // await common.createSeason(client, '0xfd3d71b26af05704651de47f473afbfe5c6add2e0462e90810cea57ba61b2c4a')
  // await common.createRound(client, '0x1ef9a216aaa4fb51360ea913de18832fbcc7d83c5826dfcad2254e2691840866')

  await common.mintDP(client, 1000000000000);
  //await createTicket(client);
}

main();
