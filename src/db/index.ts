import { SQLiteClient } from './sqlite';
import { MySQLClient } from './mysql';
import { DBClient, Package, Module, PublishStatus, PublishEnvironment } from './types';
import { DbConfig } from '../config/config';
import { PostgreSQLClient } from './postgresql';

/**
 * Create a database client based on the configuration
 * @param config Database configuration
 * @returns Database client instance (either SQLite, MySQL, or PostgreSQL)
 */
export async function createDbClient(config: DbConfig): Promise<DBClient> {
  // If type is explicitly set, use it
  console.log(`\n🌀  Initializing database(${config.type})...`);
  if (config.type === 'sqlite') {
    return await SQLiteClient.create(config);
  } else if (config.type === 'mysql') {
    return await MySQLClient.create(config);
  } else if (config.type === 'postgresql') {
    return await PostgreSQLClient.create(config);
  } else {
    // Default to SQLite if type is not specified or is invalid
    return await SQLiteClient.create(config);
  }
}

export {
  SQLiteClient,
  MySQLClient,
  PostgreSQLClient,
  DBClient,
  Package,
  Module,
  PublishStatus,
  PublishEnvironment,
};
