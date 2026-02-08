import { SuiWriter } from '../../sui/write';

/**
 * Script configuration class that provides easy access to YAML config values
 */
export class ScriptConfig {
  private config: any = {};
  network: string = '';

  constructor(configData: any, network: string) {
    this.config = configData || {};
    this.network = network;
  }

  /**
   * Get config value by key
   * @param key The key to get value for
   * @returns The value as string, or undefined if not found
   */
  public get(key: string): string | undefined {
    const value = this.config[key];
    return value !== undefined ? String(value) : undefined;
  }

  /**
   * Get config value by key with default
   * @param key The key to get value for
   * @param defaultValue Default value if key not found
   * @returns The value as string, or default value
   */
  public getOrDefault(key: string, defaultValue: string): string {
    const value = this.get(key);
    return value !== undefined ? value : defaultValue;
  }

  /**
   * Check if key exists
   * @param key The key to check
   * @returns True if key exists
   */
  public has(key: string): boolean {
    return this.config.hasOwnProperty(key);
  }

  /**
   * Get all keys
   * @returns Array of all keys
   */
  public keys(): string[] {
    return Object.keys(this.config);
  }

  /**
   * Get raw config object
   * @returns The raw config object
   */
  public raw(): any {
    return this.config;
  }
}

/**
 * Type definition for script functions
 */
export type ScriptFunction = (config: ScriptConfig, client: SuiWriter, rl?: any) => Promise<void>;

/**
 * Interface for script modules
 */
export interface ScriptModule {
  [key: string]: ScriptFunction;
}
