import { loadConfig, Config } from '../config/config';
import * as path from 'path';

// 비동기 실행을 위한 메인 함수
async function runExamples() {
  try {
    // Example 1: Load config from a file
    console.log('Example 1: Loading config from a file');
    const configPath = path.resolve(__dirname, '../../config.example.yaml');
    const fileConfig = await loadConfig(configPath);
    console.log('Config loaded from file:');
    console.log(fileConfig);
    console.log('');

    // Example 2: Load config from environment variables
    console.log('Example 2: Loading config from environment variables');
    // These would typically be set by the environment or .env file
    process.env.NETWORK = 'testnet';
    process.env.AUTH_SENDER = '0xe1dcd37184281df061760cbaa3e98bd40cef7f85c68fa275c0b963762314cfa6';
    process.env.AUTH_KEYSTORE = './keystores/keystore.json';
    process.env.AUTH_THRESHOLD = '1';
    process.env.AUTH_PASSWORD = '1';
    process.env.DB_HOST = 'localhost';
    process.env.DB_USER = 'postgres';
    process.env.DB_PASSWORD = 'postgres';
    process.env.DB_PORT = '5432';
    process.env.DB_NAME = 'postgres';
    process.env.LOG_LEVEL = 'debug';
    process.env.LOG_OUTPUT_DIR = './custom-output';

    const envConfig = await loadConfig();
    console.log('Config loaded from environment:');
    console.log(envConfig);
    console.log('');

    // Example 3: Create a config manually
    console.log('Example 3: Creating a config manually');
    const manualConfig = new Config({
      chain: {
        network: 'devnet',
      },
      auth: {
        sender: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
        keystore: './keystores/custom-keystore.json',
        threshold: 2,
        password: '1',
      },
      db: {
        type: 'mysql',
        user: 'admin',
        password: 'secret',
        host: '127.0.0.1',
        port: 3306,
        name: 'devdb',
      },
      log: {
        logLevel: 'debug',
        logToFile: true,
        outputDir: './custom-output',
      },
    });

    // Validate the config
    try {
      manualConfig.validate();
      console.log('Config is valid!');
    } catch (error) {
      console.error('Config validation failed:', error);
    }

    console.log('Manual config:');
    console.log(manualConfig);
    console.log('');

    // Example 4: Using the config in your application
    console.log('Example 4: Using the config in your application');
    function connectToNetwork(config: Config) {
      console.log(`Connecting to network: ${config.chain.network}`);
      console.log(`Using sender address: ${config.auth.sender}`);

      if (config.db) {
        console.log(
          `Database connection: ${config.db.user}@${config.db.host}:${config.db.port}/${config.db.name}`,
        );
      }

      console.log(`Log level: ${config.log.logLevel}`);
      // ... actual connection logic would go here
      return true;
    }

    const connected = connectToNetwork(manualConfig);
    console.log(`Connection successful: ${connected}`);
  } catch (error) {
    console.error('Error running examples:', error);
  }
}

// 메인 함수 실행
runExamples();
