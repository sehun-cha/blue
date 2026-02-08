import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import * as dotenv from 'dotenv';
import * as ini from 'ini';

export interface ChainConfig {
  network: string;
  url?: string;
}

/**
 * Auth configuration interface
 */
export interface AuthConfig {
  sender: string;
  threshold: number;
  keystore?: string;
  password?: string;
}

/**
 * Database configuration interface
 */
export interface DbConfig {
  type: string;
  name: string;
  host?: string | 'localhost';
  port?: number | 5432;
  user?: string | '';
  password?: string | '';
  sshHost?: string | '';
  sshUser?: string | '';
  sshPort?: number | 22;
  sshKey?: string | '';
}

/**
 * Log configuration interface
 */
export interface LogConfig {
  logLevel: string;
  logToFile: boolean;
  outputDir: string;
}

/**
 * Configuration class for the application
 */
export class Config {
  // Network configuration
  public chain: ChainConfig;

  // Auth configuration
  public auth: AuthConfig;

  // Database configuration
  public db?: DbConfig;

  // Logging configuration
  public log: LogConfig;

  constructor(data: Partial<Config> = {}) {
    this.chain = data.chain || {
      network: 'testnet',
      url: '',
    };

    this.auth = data.auth || {
      sender: '',
      keystore: '',
      threshold: 1,
    };
    this.db = data.db || {
      type: '',
      user: '',
      password: '',
      host: '',
      port: 0,
      name: '',
    };
    this.log = data.log || {
      logLevel: 'silly',
      logToFile: false,
      outputDir: './logs',
    };
  }

  /**
   * Validates the configuration
   * @returns true if valid, throws an error otherwise
   */
  public validate(): boolean {
    if (!this.chain.network) {
      throw new Error('Network configuration is required');
    }

    if (!this.auth || !this.auth.sender || !this.auth.keystore) {
      throw new Error('Auth configuration is required');
    }

    return true;
  }
}

/**
 * ConfigParser class to load configuration from various sources
 */
export class ConfigParser {
  /**
   * Ensures a value is treated as a string
   * This is particularly important for hexadecimal addresses which might be
   * misinterpreted as numbers by the YAML parser
   */
  private static ensureString(value: any): string {
    if (value === undefined || value === null) {
      return '';
    }
    return String(value);
  }

  /**
   * Ensures a value is treated as a boolean
   * @param value The value to convert to boolean
   * @returns boolean value
   */
  private static ensureBoolean(value: any): boolean {
    if (typeof value === 'boolean') {
      return value;
    }
    if (typeof value === 'string') {
      return value.toLowerCase() === 'true';
    }
    return Boolean(value);
  }

  /**
   * Load configuration from a file with INI-style sections
   * @param filePath Path to the configuration file
   * @returns Config instance
   */
  public static fromIniFile(filePath: string): Config {
    try {
      if (!fs.existsSync(filePath)) {
        throw new Error(`Config file not found: ${filePath}`);
      }

      const fullPath = path.resolve(process.cwd(), filePath);
      const fileContent = fs.readFileSync(fullPath, 'utf8');
      const parsed = ini.parse(fileContent);

      // Convert the parsed INI to our config structure
      const configData: Partial<Config> = {};

      if (parsed.chain) {
        configData.chain = parsed.chain;
      }

      if (parsed.auth) {
        // Convert string threshold to number if needed
        if (typeof parsed.auth.threshold === 'string') {
          parsed.auth.threshold = Number(parsed.auth.threshold);
        }

        // Create auth config with proper typing
        configData.auth = {
          sender: String(parsed.auth.sender || ''),
          keystore: String(parsed.auth.keystore || ''),
          threshold: Number(parsed.auth.threshold || 1),
        };
      }

      if (parsed.db) {
        // Convert string port to number if needed
        if (typeof parsed.db.port === 'string') {
          parsed.db.port = Number(parsed.db.port);
        }

        // Create db config with proper typing
        configData.db = {
          type: 'sqlite', // Default type is SQLite
          user: String(parsed.db.user || ''),
          password: String(parsed.db.password || ''),
          host: String(parsed.db.host || ''),
          port: Number(parsed.db.port || 5432),
          name: String(parsed.db.name || ''),
        };
      }

      if (parsed.log) {
        // Create log config with proper typing
        configData.log = {
          logLevel: String(parsed.log.logLevel || 'info'),
          logToFile: this.ensureBoolean(parsed.log.logToFile || false),
          outputDir: String(parsed.log.outputDir || './output'),
        };
      }

      return new Config(configData);
    } catch (error) {
      console.error(`Error loading config from ${filePath}:`, error);
      throw error;
    }
  }

  /**
   * Load configuration from a YAML file
   * @param filePath Path to the YAML configuration file
   * @returns Config instance
   */
  public static fromYamlFile(filePath: string): Config {
    try {
      const fullPath = path.resolve(process.cwd(), filePath);
      const fileContent = fs.readFileSync(fullPath, 'utf8');
      const parsed = yaml.load(fileContent) as any;

      // Convert the parsed YAML to our config structure
      const configData: Partial<Config> = {};

      // Handle top-level network property
      if (parsed.chain) {
        configData.chain = {
          network: this.ensureString(parsed.chain.network),
          url: this.ensureString(parsed.chain.url),
        };
      }

      // Handle auth section
      if (parsed.auth) {
        configData.auth = {
          sender: this.ensureString(parsed.auth.sender),
          threshold: Number(parsed.auth.threshold),
          keystore: parsed.auth.keystore ? this.ensureString(parsed.auth.keystore) : undefined,
          password: parsed.auth.password ? this.ensureString(parsed.auth.password) : undefined,
        };
      }

      // Handle db section
      if (parsed.db) {
        configData.db = {
          type: this.ensureString(parsed.db.type),
          user: this.ensureString(parsed.db.user),
          password: this.ensureString(parsed.db.password),
          host: this.ensureString(parsed.db.host),
          port:
            typeof parsed.db.port === 'number' ? parsed.db.port : Number(parsed.db.port || 5432),
          name: this.ensureString(parsed.db.name),
        };
      }

      // Handle log section
      if (parsed.log) {
        configData.log = {
          logLevel: this.ensureString(parsed.log.logLevel || 'info'),
          logToFile: this.ensureBoolean(parsed.log.logToFile || false),
          outputDir: this.ensureString(parsed.log.outputDir || './output'),
        };
      }

      return new Config(configData);
    } catch (error) {
      console.error(`Error loading config from ${filePath}:`, error);
      throw error;
    }
  }

  /**
   * Load configuration from a JSON file
   * @param filePath Path to the JSON configuration file
   * @returns Config instance
   */
  public static fromJsonFile(filePath: string): Config {
    try {
      const fullPath = path.resolve(process.cwd(), filePath);
      const fileContent = fs.readFileSync(fullPath, 'utf8');
      const parsed = JSON.parse(fileContent) as Partial<Config>;
      return new Config(parsed);
    } catch (error) {
      console.error(`Error loading config from ${filePath}:`, error);
      throw error;
    }
  }

  /**
   * Load configuration from environment variables or .env file
   * @param envPath Optional path to .env file
   * @returns Config instance
   */
  public static fromEnv(config: Config): Config {
    const envPath = `.env.${config.chain.network}.${config.db?.type}`;
    try {
      dotenv.config({ path: envPath });

      // Handle db section - improved logic for environment variables
      const hasDbHost = !!process.env.DB_HOST;
      const hasDbPort = !!process.env.DB_PORT;
      const hasDbUser = !!process.env.DB_USER;
      const hasDbName = !!process.env.DB_NAME;
      const hasDbPassword = !!process.env.DB_PASSWORD;
      const sshHost = !!process.env.SSH_HOST;
      const sshUser = !!process.env.SSH_USER;
      const sshKey = !!process.env.SSH_KEY;

      if (config.db) {
        if (hasDbPassword && !config.db.password) {
          config.db.password = process.env.DB_PASSWORD;
        }

        if (hasDbHost && !config.db.host) {
          config.db.host = process.env.DB_HOST;
        }

        if (hasDbPort && !config.db.port) {
          config.db.port = Number(process.env.DB_PORT);
        }

        if (hasDbUser && !config.db.user) {
          config.db.user = process.env.DB_USER;
        }

        if (hasDbName && !config.db.name) {
          config.db.name = process.env.DB_NAME || 'package_db';
        }

        if (sshHost) {
          config.db.sshHost = process.env.SSH_HOST;
        }

        if (sshUser) {
          config.db.sshUser = process.env.SSH_USER;
        }

        if (sshKey) {
          config.db.sshKey = process.env.SSH_KEY;
        }
      }

      return config;
    } catch (error) {
      console.error('Error loading config from environment:', error);
      throw error;
    }
  }

  /**
   * Merge multiple configurations with later configs taking precedence
   * Only merges non-empty values to avoid overriding with empty defaults
   * @param configs Array of Config objects to merge
   * @returns Merged Config instance
   */
  public static merge(...configs: Config[]): Config {
    // Initialize with defaults to ensure all required fields exist
    const mergedConfig: Partial<Config> = {
      chain: {
        network: '',
        url: '',
      },
      auth: {
        sender: '',
        keystore: '',
        threshold: 1,
      },
      log: {
        logLevel: '',
        logToFile: false,
        outputDir: '',
      },
    };

    for (const config of configs) {
      // Merge network
      if (config.chain) {
        mergedConfig.chain = config.chain;
      }

      // Merge auth section - only merge non-empty values
      if (config.auth) {
        if (config.auth.sender) {
          mergedConfig.auth!.sender = config.auth.sender;
        }

        if (config.auth.keystore) {
          mergedConfig.auth!.keystore = config.auth.keystore;
        }

        if (config.auth.threshold) {
          mergedConfig.auth!.threshold = config.auth.threshold;
        }

        if (config.auth.password !== undefined) {
          mergedConfig.auth!.password = config.auth.password;
        }
      }

      // Merge db section - only if it exists in the source config
      if (config.db) {
        if (!mergedConfig.db) {
          mergedConfig.db = {
            type: 'sqlite', // Default type is SQLite
            user: '',
            password: '',
            host: '',
            port: 5432,
            name: '',
          };
        }

        // Only merge non-empty values
        if (config.db.user) {
          mergedConfig.db.user = config.db.user;
        }

        if (config.db.password) {
          mergedConfig.db.password = config.db.password;
        }

        if (config.db.host) {
          mergedConfig.db.host = config.db.host;
        }

        if (config.db.port) {
          mergedConfig.db.port = config.db.port;
        }

        if (config.db.name) {
          mergedConfig.db.name = config.db.name;
        }
      }

      // Merge log section - only merge non-empty values
      if (config.log) {
        if (config.log.logLevel) {
          mergedConfig.log!.logLevel = config.log.logLevel;
        }

        if (config.log.outputDir) {
          mergedConfig.log!.outputDir = config.log.outputDir;
        }

        if (config.log.logToFile !== undefined) {
          mergedConfig.log!.logToFile = config.log.logToFile;
        }
      }
    }

    return new Config(mergedConfig);
  }
}

/**
 * Save configuration to a file
 * @param filePath Path to the file to save the configuration
 * @param config Config instance to save
 */
export function save(filePath: string, config: Config): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const ext = path.extname(filePath).toLowerCase();
  let configString: string;

  if (ext === '.json') {
    configString = JSON.stringify(config, null, 2);
  } else {
    // Default to YAML for .yaml, .yml, or any other extension
    configString = yaml.dump(config, {
      lineWidth: -1,
      noCompatMode: true,
      forceQuotes: false,
      schema: yaml.JSON_SCHEMA,
    });
  }

  fs.writeFileSync(filePath, configString);

  console.log(`\n✅  Configuration saved to ${filePath}`);
}

/**
 * Loads configuration from multiple sources in order of precedence:
 * 1. Environment variables (highest priority - for sensitive data)
 * 2. Configuration file (YAML, JSON, or INI)
 * 3. Default values
 *
 * @param configPath Optional path to configuration file (YAML or JSON)
 * @returns Loaded and merged Config instance
 */
export async function loadConfig(configPath?: string): Promise<Config> {
  // Add file configuration if provided
  let fileConfig: Config | null = null;
  if (configPath) {
    const ext = path.extname(configPath).toLowerCase();
    if (ext === '.yaml' || ext === '.yml') {
      fileConfig = ConfigParser.fromYamlFile(configPath);
    } else if (ext === '.json') {
      fileConfig = ConfigParser.fromJsonFile(configPath);
    } else if (ext === '.ini') {
      fileConfig = ConfigParser.fromIniFile(configPath);
    } else {
      throw new Error(`Unsupported configuration file format: ${ext}`);
    }

    // Security warning for sensitive data in config files
    if (fileConfig.db?.password) {
      console.warn(
        '⚠️  WARNING: Database password found in config file. Consider using environment variables for better security.',
      );
      console.warn('   Use DB_PASSWORD environment variable instead.');
    }
  }

  // Add environment configuration with highest precedence
  const envConfig = ConfigParser.fromEnv(fileConfig!);

  return envConfig;
}
