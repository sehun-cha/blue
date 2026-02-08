import { Command, SuiCommand, ScriptCommandOptions } from '../options';
import { ScriptConfig, ScriptFunction } from './script-types';
import * as fs from 'fs';
import * as yaml from 'js-yaml';
import * as path from 'path';

/**
 * Load script configuration from YAML file
 * @param configPath Path to the YAML config file
 * @param network Network name (e.g., 'testnet', 'mainnet')
 * @returns ScriptConfig instance for easy access to config values
 */
function loadScriptConfig(configPath: string, network: string): ScriptConfig {
  try {
    // Check if file exists
    if (!fs.existsSync(configPath)) {
      console.log(`⚠️  Script config file not found: ${configPath}`);
      return new ScriptConfig({}, network);
    }

    // Read and parse YAML file
    const fileContent = fs.readFileSync(configPath, 'utf8');
    const yamlData = yaml.load(fileContent) as any;

    if (!yamlData) {
      console.log(`⚠️  Empty or invalid YAML file: ${configPath}`);
      return new ScriptConfig({}, network);
    }

    // Get network-specific config
    const networkConfig = yamlData[network];
    if (!networkConfig) {
      console.log(
        `⚠️  Network '${network}' not found in config file. Available networks: ${Object.keys(yamlData).join(', ')}`,
      );
      return new ScriptConfig({}, network);
    }

    console.log(`  📋  Loaded script config for network '${network}' from: ${configPath}`);
    console.log(`  🔧  Available config keys: ${Object.keys(networkConfig).join(', ')}`);

    return new ScriptConfig(networkConfig, network);
  } catch (error) {
    console.log(`❌ Failed to load script config: ${error}`);
    return new ScriptConfig({}, network);
  }
}

/**
 * ScriptCommand - Command that executes predefined scripts
 */
export class ScriptCommand extends SuiCommand implements Command {
  private scriptFunctions: Map<number, ScriptFunction> = new Map();

  /**
   * Creates a new ScriptCommand instance
   * @param options Configuration options for the script
   */
  constructor(private options: ScriptCommandOptions) {
    super('script', options.active);
  }

  /**
   * Dynamically loads script functions from user-scripts directory
   */
  private async loadUserScripts(): Promise<void> {
    const userScriptsDir = path.join(__dirname, '../../user-scripts');

    if (!fs.existsSync(userScriptsDir)) {
      console.log('⚠️  No user-scripts directory found. Creating...');
      fs.mkdirSync(userScriptsDir, { recursive: true });
      console.log('📁 Created user-scripts directory. Please add your custom scripts there.');
      return;
    }

    const files = fs.readdirSync(userScriptsDir);
    const scriptFiles = files.filter((file) => file.endsWith('.ts') || file.endsWith('.js'));

    for (const file of scriptFiles) {
      const match = file.match(/^(\d+)_.*\.(ts|js)$/);

      if (match) {
        const scriptNumber = parseInt(match[1]);
        const scriptPath = path.join(userScriptsDir, file);

        try {
          // Dynamic import of the script module
          const scriptModule = await import(scriptPath);
          const scriptFunction = scriptModule[`script`];

          if (typeof scriptFunction === 'function') {
            this.scriptFunctions.set(scriptNumber, scriptFunction);
            console.log(`📜 Loaded script ${scriptNumber} from ${file}`);
          } else {
            console.log(`⚠️  Script ${scriptNumber} not found in ${file}. Expected export: script`);
          }
        } catch (error) {
          console.log(`❌ Failed to load script from ${file}: ${error}`);
        }
      }
    }

    if (this.scriptFunctions.size === 0) {
      console.log('📋 No user scripts found. Please copy examples from src/user-scripts.example/');
    }
  }

  /**
   * Executes the script command
   */
  async execute(): Promise<void> {
    try {
      // Initialize the command
      await this.init('script', this.options.config);

      console.log(`\n🚀  Executing script ${this.options.number}...`);

      // Load user scripts dynamically
      await this.loadUserScripts();

      // Load script config
      let scriptConfig: ScriptConfig;
      const network = this.config.chain?.network || 'mainnet'; // Get network from chain config
      if (this.options.scriptConfig) {
        // Check if scriptConfig is a file path (ends with .yaml or .yml)

        if (
          this.options.scriptConfig.endsWith('.yaml') ||
          this.options.scriptConfig.endsWith('.yml')
        ) {
          // Load from YAML file
          const configPath = path.resolve(this.options.scriptConfig);

          scriptConfig = loadScriptConfig(configPath, network);
        } else {
          // Parse as JSON string (legacy support)
          try {
            const jsonData = JSON.parse(this.options.scriptConfig);
            scriptConfig = new ScriptConfig(jsonData, network);
            console.log(`📋 Loaded script config from JSON string`);
          } catch (error) {
            console.log(`⚠️  Invalid script config JSON, using empty config: ${error}`);
            scriptConfig = new ScriptConfig({}, network);
          }
        }
      } else {
        // No config provided
        scriptConfig = new ScriptConfig({}, network);
      }

      // Execute the mapped script function
      const scriptFunction = this.scriptFunctions.get(this.options.number);
      if (!scriptFunction) {
        console.log(`❌ Script ${this.options.number} not found!`);
        console.log(`Available scripts: ${Array.from(this.scriptFunctions.keys()).join(', ')}`);
        await this.client.db?.close();
        process.exit(0);
      }

      await scriptFunction(scriptConfig, this.client, this.rl);

      console.log(`✅  Script ${this.options.number} executed successfully!\n`);
      await this.client.db?.close();
      process.exit(0);
    } catch (error) {
      console.log(`❌ Script execution failed: ${error}`);
      await this.client.db?.close();
      throw error;
    }
  }
}
