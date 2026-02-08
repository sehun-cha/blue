#!/usr/bin/env node

import { program, Option } from 'commander';
import { ConsoleCommand } from './commands/console/console';
import {
  SuiOptions,
  PublishCommandOptions,
  GenKeyCommandOptions,
  UpgradeOptions,
  GenPkgCommandOptions,
  ExportKeyCommandOptions,
  ImportKeyCommandOptions,
  ScriptCommandOptions,
} from './commands/options';
import { ScriptCommand } from './commands/script/script';
import { GenKeyCommand } from './commands/gen-key';
import { PublishCommand } from './commands/publish';
import { UpgradeCommand } from './commands/upgrade';
import { CONFIG_PATH } from './commands/console/const';
import { GenPkgCommand } from './commands/gen-pkg';
import { NSConsoleCommand } from './commands/console/ns-console';
import { ImportKeyCommand } from './commands/import-key';
import { ExportKeyCommand } from './commands/export-key';
import { EncryptSSSCommand } from './commands/encrypt-sss';
import { WalrusConsoleCommand } from './commands/console/walrus-console';
import { CheckKeyCommand } from './commands/check-key';
import { ChangePasswordCommand } from './commands/change-password';
import { AirdropCommand } from './commands/airdrop';

// Define CLI version and description
program.name('blue').description('A TypeScript CLI tool with multiple commands').version('1.0.0');

// Define the genkey command that will use our new prompting system
program
  .command('gen-key')
  .description('Generate a keystore with the specified scheme')
  .addOption(
    new Option('-s, --scheme <scheme>', 'Keypair scheme')
      .choices(['ed25519', 'secp256k1', 'secp256r1'])
      .default('ed25519')
      .makeOptionMandatory(),
  )
  .action(async (options: GenKeyCommandOptions) => {
    const command = new GenKeyCommand(options);
    await command.execute();
  });

program
  .command('check-key')
  .description('Check a private key with the specified scheme')
  .addOption(
    new Option('-a, --address <address>', 'The address of the key to check').makeOptionMandatory(),
  )
  .addOption(
    new Option('-t, --threshold <threshold>', 'The threshold of the key to check')
      .default(1)
      .makeOptionMandatory(),
  )
  .action(async (options: ExportKeyCommandOptions) => {
    const command = new CheckKeyCommand(options);
    await command.execute();
  });

program
  .command('import-key')
  .description('Import a private key with the specified scheme')
  .addOption(
    new Option('-s, --scheme <scheme>', 'The scheme of the key to import')
      .choices(['ed25519', 'secp256k1', 'secp256r1'])
      .default('ed25519')
      .makeOptionMandatory(),
  )
  .addOption(
    new Option('-t, --threshold <threshold>', 'The threshold of the key to import')
      .default(1)
      .makeOptionMandatory(),
  )
  .action(async (options: ImportKeyCommandOptions) => {
    const command = new ImportKeyCommand(options);
    await command.execute();
  });

program
  .command('export-key')
  .description('Export keystore to private key')
  .option('--address <address>', 'The address of the key to export')
  .option('--threshold <threshold>', 'The threshold of the key to export')
  .action(async (options: ExportKeyCommandOptions) => {
    const command = new ExportKeyCommand(options);
    await command.execute();
  });

program
  .command('gen-pkg')
  .description('Generate a Move package')
  .addOption(new Option('-n, --name <name>', 'The name of the package').makeOptionMandatory())
  .addOption(new Option('-a, --author <author>', 'The author of the package').default('blue'))

  .action(async (options: GenPkgCommandOptions) => {
    const command = new GenPkgCommand(options);
    await command.execute();
  });

program
  .command('encrypt-sss')
  .description('Encrypt a SSS')
  .option('--address <address>', 'The address of the key to encrypt')
  .option('--threshold <threshold>', 'The threshold of the key to encrypt')
  .action(async (options: ExportKeyCommandOptions) => {
    const command = new EncryptSSSCommand(options);
    await command.execute();
  });

program
  .command('change-password')
  .description('Change the password of a key')
  .option('--address <address>', 'The address of the key to encrypt')
  .option('--threshold <threshold>', 'The threshold of the key to encrypt')
  .action(async (options: ExportKeyCommandOptions) => {
    const command = new ChangePasswordCommand(options);
    await command.execute();
  });

// Define the 'console' command
program
  .command('console')
  .description('Start an interactive console')
  .option('--config <config>', 'The config file to use', CONFIG_PATH)
  .option('--active', 'The sender address is active', false)
  .action(async (options: SuiOptions) => {
    const command = new ConsoleCommand(options);
    await command.execute();
  });

// Define the 'script' command
program
  .command('script')
  .description('Execute predefined script functions')
  .option('--config <config>', 'The config file to use', CONFIG_PATH)
  .option('--active', 'The sender address is active', false)
  .addOption(
    new Option('-n, --number <number>', 'Script number to execute')
      .argParser(parseInt)
      .makeOptionMandatory(),
  )
  .option('--script-config <script-config>', 'JSON config for the script')
  .action(async (options: ScriptCommandOptions) => {
    // Show available scripts if number is not valid
    if (!Number.isInteger(options.number) || options.number < 1) {
      console.log('❌ Invalid script number!');
      return;
    }

    const command = new ScriptCommand(options);
    await command.execute();
  });

// Define the 'console' command
program
  .command('ns-console')
  .description('Start an interactive console for SuiNS')
  .option('--config <config>', 'The config file to use', CONFIG_PATH)
  .option('--active', 'The sender address is active', false)
  .action(async (options: SuiOptions) => {
    const command = new NSConsoleCommand(options);
    await command.execute();
  });

program
  .command('walrus-console')
  .description('Start an interactive console for Walrus')
  .option('--config <config>', 'The config file to use', CONFIG_PATH)
  .option('--active', 'The sender address is active', false)
  .action(async (options: SuiOptions) => {
    const command = new WalrusConsoleCommand(options);
    await command.execute();
  });
// Define the 'publish' command
program
  .command('publish')
  .description('Publish a Move package')
  .option('--config <config>', 'The config file to use', CONFIG_PATH)
  .option('--path <path>', 'The path to the Move package')
  .action(async (options: PublishCommandOptions) => {
    const command = new PublishCommand(options);
    await command.execute();
  });

// Define the 'upgrade' command
program
  .command('upgrade')
  .description('Upgrade a Move package')
  .option('--config <config>', 'The config file to use', CONFIG_PATH)
  .option('--path <path>', 'The path to the Move package')
  .option('--package-id <package-id>', 'The ID of the package to upgrade')
  .option('--upgrade-cap-id <upgrade-cap-id>', 'The ID of the upgrade cap')
  .option('--upgrade-policy <upgrade-policy>', 'The policy to use for the upgrade', 'COMPATIBLE')
  .action(async (options: UpgradeOptions) => {
    const command = new UpgradeCommand(options);
    await command.execute();
  });

program
  .command('airdrop')
  .description('Airdrop to a list of addresses')
  .option('--config <config>', 'The config file to use', CONFIG_PATH)
  .option('--active', 'The sender address is active', false)
  .option('--path <path>', 'The path to the csv file')
  .action(async (options: PublishCommandOptions) => {
    const command = new AirdropCommand(options);
    await command.execute();
  });

// Parse arguments
program.parse(process.argv);

// If no arguments, show help
if (process.argv.length <= 2) {
  program.help();
}
