import sqlite3 from 'sqlite3';
import { open, Database } from 'sqlite';
import { Package, Module, DBClient, FunctionCall, FunctionObjectArg } from './types';
import { DbConfig } from '../config/config';
import { SuiMoveNormalizedModule } from '@mysten/sui/client';
import fs from 'fs';
import path from 'path';
import { SuiObject } from '../sui/read';

/**
 * SQLite client for database operations
 */
export class SQLiteClient implements DBClient {
  type: string = 'sqlite';
  isConnected: boolean = false;
  host?: string;
  port?: number;
  database?: string;
  private db: Database | null = null;

  /**
   * Create a new SQLite client
   * @param config Database configuration
   * @returns Promise that resolves to the initialized client
   */
  static async create(config: DbConfig): Promise<SQLiteClient> {
    const client = new SQLiteClient();
    await client.initialize(config);
    return client;
  }

  /**
   * Private constructor - use create() method instead
   */
  private constructor() {}

  /**
   * Initialize the database connection
   * @param config Database configuration
   */
  private async initialize(config: DbConfig): Promise<void> {
    this.database = config.name;
    // Ensure directory exists
    const dbDir = path.dirname(config.name);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
      fs.writeFileSync(config.name, '');
    }

    try {
      this.db = await open({
        filename: config.name,
        driver: sqlite3.Database,
      });

      if (this.db) {
        this.isConnected = true;
        console.log('   - SQLite connection successful');
        console.log(`   - Connected to ${config.name}\n`);

        // Enable foreign keys
        await this.db.exec('PRAGMA foreign_keys = ON');
      } else {
        console.log('❌ SQLite connection failed');
      }
    } catch (error) {
      console.error('❌ SQLite connection failed:', error);
    }

    await this.initDatabase();
  }

  /**
   * Close the database connection
   */
  async close(): Promise<void> {
    if (this.db) {
      await this.db.close();
      this.isConnected = false;
    }
  }

  /**
   * Check if both packages and modules tables exist
   * @returns true if both tables exist, false otherwise
   */
  async tablesExist(): Promise<boolean> {
    if (!this.db) return false;

    try {
      // Query to check if tables exist in SQLite
      const query = `
                SELECT COUNT(*) as count 
                FROM sqlite_master 
                WHERE type='table' 
                AND name IN ('packages', 'modules', 'function_call', 'function_object_arg')
            `;

      const result = await this.db.get(query);

      // Check if we found exactly 2 tables (packages and modules)
      return result && result.count === 4;
    } catch (error) {
      console.error('Error checking tables existence:', error);
      return false;
    }
  }

  /**
   * Create packages table if it doesn't exist
   */
  async initPackagesTable(): Promise<void> {
    if (!this.db) return;

    const query = `
            CREATE TABLE IF NOT EXISTS packages (
                package_id TEXT PRIMARY KEY,
                package_name TEXT NOT NULL,
                version INTEGER NOT NULL,
                digest TEXT NOT NULL,
                owner TEXT NOT NULL,
                modules TEXT NOT NULL,
                upgrade_cap_id TEXT NOT NULL,
                environment TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        `;
    await this.db.exec(query);
  }

  /**
   * Create modules table if it doesn't exist
   */
  async initModulesTable(): Promise<void> {
    if (!this.db) return;

    const query = `
            CREATE TABLE IF NOT EXISTS modules (
                module_id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                package_id TEXT NOT NULL,
                version INTEGER NOT NULL,
                abi TEXT NOT NULL,
                FOREIGN KEY (package_id) REFERENCES packages(package_id) ON DELETE CASCADE,
                UNIQUE (name, package_id)
            )
        `;
    await this.db.exec(query);
  }

  /**
   * Create function_call table if it doesn't exist
   */
  async initFunctionCallTable(): Promise<void> {
    if (!this.db) return;
    const query = `
            CREATE TABLE IF NOT EXISTS function_call (
                function_call_id INTEGER PRIMARY KEY AUTOINCREMENT,
                package_id TEXT NULL,
                version INTEGER NULL,
                module_name TEXT NULL,
                function_name TEXT NULL,
                is_entry INTEGER NULL,
                type_parameters TEXT NULL,
                created_at TEXT NULL,
                updated_at TEXT NULL,
                FOREIGN KEY (package_id, version) REFERENCES packages(package_id, version) ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `;
    await this.db.exec(query);
  }

  /**
   * Create function_object_arg table if it doesn't exist
   */
  async initFunctionObjectArg(): Promise<void> {
    if (!this.db) return;
    const query = `
            CREATE TABLE IF NOT EXISTS function_object_arg (
                arg_id INTEGER PRIMARY KEY AUTOINCREMENT,
                function_call_id INTEGER NOT NULL,
                object_id TEXT NOT NULL,
                package_id TEXT NOT NULL,
                module_name TEXT NOT NULL,
                function_name TEXT NOT NULL,
                param_index INTEGER NULL,
                parameter_name TEXT NULL,
                parameter_type TEXT NULL,
                category TEXT NULL,
                ownership TEXT NULL,
                is_mutable INTEGER NULL,
                status TEXT NULL,
                updated_at TEXT NULL,
                FOREIGN KEY (function_call_id) REFERENCES function_call(function_call_id) ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `;
    await this.db.exec(query);
  }

  /**
   * Initialize all database tables
   */
  async initDatabase(): Promise<void> {
    const tablesExist = await this.tablesExist();

    if (!tablesExist) {
      console.log('   - Creating database tables...');
      await this.initPackagesTable();
      await this.initModulesTable();
      await this.initFunctionCallTable();
      await this.initFunctionObjectArg();
      console.log('   - Database tables created successfully');
    }
  }

  // Package CRUD operations

  /**
   * Create a new package
   * @param pkg Package data
   * @returns The created package
   */
  async createPackage(pkg: Package): Promise<Package> {
    if (!this.db) throw new Error('Database not initialized');

    const query = `
            INSERT INTO packages (
                package_id, package_name, version, digest, owner, modules, upgrade_cap_id, 
                environment, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

    const values = [
      pkg.packageId,
      pkg.packageName,
      pkg.version,
      pkg.digest,
      pkg.owner,
      JSON.stringify(pkg.modules, null, 2),
      pkg.upgradeCapId,
      pkg.environment,
      pkg.createdAt,
    ];

    await this.db.run(query, values);
    return pkg;
  }

  /**
   * Get a package by ID
   * @param packageId Package ID
   * @returns The package or null if not found
   */
  async getPackage(packageId: string): Promise<Package | null> {
    if (!this.db) throw new Error('Database not initialized');

    const row = await this.db.get('SELECT * FROM packages WHERE package_id = ?', [packageId]);

    if (!row) {
      return null;
    }

    // Need to parse all fields to correct Package format
    return {
      packageId: row.package_id,
      packageName: row.package_name,
      version: row.version,
      digest: row.digest,
      owner: row.owner,
      modules: typeof row.modules === 'string' ? JSON.parse(row.modules) : row.modules,
      upgradeCapId: row.upgrade_cap_id,
      environment: row.environment,
      createdAt: row.created_at,
    };
  }

  /**
   * Get a package by name, returning the most recent one if multiple exist
   * @param packageName Package name
   * @returns The most recent package or null if not found
   */
  async getPackageByName(packageName: string): Promise<Package | null> {
    if (!this.db) throw new Error('Database not initialized');

    const row = await this.db.get(
      'SELECT * FROM packages WHERE package_name = ? ORDER BY created_at DESC LIMIT 1',
      [packageName],
    );

    if (!row) {
      return null;
    }

    // Need to parse all fields to correct Package format
    return {
      packageId: row.package_id,
      packageName: row.package_name,
      version: row.version,
      digest: row.digest,
      owner: row.owner,
      modules: typeof row.modules === 'string' ? JSON.parse(row.modules) : row.modules,
      upgradeCapId: row.upgrade_cap_id,
      environment: row.environment,
      createdAt: row.created_at,
    };
  }

  /**
   * Get a package by name, returning the most recent one if multiple exist
   * @param packageName Package name
   * @returns The most recent package or null if not found
   */
  async getPackageByNameAndVersion(packageName: string, version: number): Promise<Package | null> {
    if (!this.db) throw new Error('Database not initialized');

    const row = await this.db.get(
      'SELECT * FROM packages WHERE package_name = ? AND version = ? ORDER BY created_at DESC LIMIT 1',
      [packageName, version],
    );

    if (!row) {
      return null;
    }

    // Need to parse all fields to correct Package format
    return {
      packageId: row.package_id,
      packageName: row.package_name,
      version: row.version,
      digest: row.digest,
      owner: row.owner,
      modules: typeof row.modules === 'string' ? JSON.parse(row.modules) : row.modules,
      upgradeCapId: row.upgrade_cap_id,
      environment: row.environment,
      createdAt: row.created_at,
    };
  }

  /**
   * Get a package by name, returning the most recent one if multiple exist
   * @param packageName Package name
   * @returns The most recent package or null if not found
   */
  async getPackageIdOfModule(moduleName: string, network: string): Promise<string | null> {
    if (!this.db) throw new Error('Database not initialized');

    const row = await this.db.get(
      'SELECT package_id FROM modules WHERE name = ? AND package_id IN (SELECT package_id FROM packages WHERE environment = ?)',
      [moduleName, network],
    );

    if (!row) {
      return null;
    }

    return row.package_id;
  }

  /**
   * Get all packages
   * @returns Array of packages
   */
  async getAllPackages(): Promise<Package[]> {
    if (!this.db) throw new Error('Database not initialized');

    const rows = await this.db.all('SELECT * FROM packages');

    return rows.map((row: Record<string, any>) => {
      return {
        packageId: row.package_id,
        packageName: row.package_name,
        version: row.version,
        digest: row.digest,
        owner: row.owner,
        modules: typeof row.modules === 'string' ? JSON.parse(row.modules) : row.modules,
        upgradeCapId: row.upgrade_cap_id,
        environment: row.environment,
        createdAt: row.created_at,
      };
    });
  }

  /**
   * Update a package
   * @param packageId Package ID
   * @param updates Package updates
   * @returns The updated package or null if not found
   */
  async updatePackage(packageId: string, updates: Partial<Package>): Promise<Package | null> {
    if (!this.db) throw new Error('Database not initialized');

    const pkg = await this.getPackage(packageId);
    if (!pkg) {
      return null;
    }

    const updateFields: string[] = [];
    const values: any[] = [];

    Object.entries(updates).forEach(([key, value]) => {
      if (key !== 'package_id') {
        if (key === 'modules' || key === 'metadata') {
          updateFields.push(`${key} = ?`);
          values.push(JSON.stringify(value));
        } else {
          updateFields.push(`${key} = ?`);
          values.push(value);
        }
      }
    });

    if (updateFields.length === 0) {
      return pkg;
    }

    values.push(packageId);

    const query = `
            UPDATE packages 
            SET ${updateFields.join(', ')} 
            WHERE package_id = ?
        `;

    await this.db.run(query, values);
    return this.getPackage(packageId);
  }

  /**
   * Delete a package
   * @param packageId Package ID
   * @returns True if deleted, false if not found
   */
  async deletePackage(packageId: string): Promise<boolean> {
    if (!this.db) throw new Error('Database not initialized');

    const result = await this.db.run('DELETE FROM packages WHERE package_id = ?', [packageId]);

    return result.changes ? result.changes > 0 : false;
  }

  // Module CRUD operations

  /**
   * Create a new module
   * @param module Module data
   * @param normalized Normalized module data
   * @returns The created module
   */
  async createModule(module: Module, normalized: SuiMoveNormalizedModule): Promise<Module> {
    if (!this.db) throw new Error('Database not initialized');

    const query = `
            INSERT INTO modules (name, package_id, version, abi)
            VALUES (?, ?, ?, ?)
        `;

    const abi = {
      enums: normalized.enums,
      exposedFunctions: normalized.exposedFunctions,
      fileFormatVersion: normalized.fileFormatVersion,
      friends: normalized.friends,
      structs: normalized.structs,
    };

    const values = [module.name, module.packageId, module.version, JSON.stringify(abi, null, 2)];

    await this.db.run(query, values);

    const createdModule = await this.getModule(module.name, module.packageId);
    if (!createdModule) {
      throw new Error('Failed to create module');
    }

    return module;
  }

  /**
   * Get a module by name and package ID
   * @param name Module name
   * @param packageId Package ID
   * @returns The module with highest version or null if not found
   */
  async getModule(name: string, packageId: string): Promise<Module | null> {
    if (!this.db) throw new Error('Database not initialized');

    const row = await this.db.get(
      'SELECT * FROM modules WHERE name = ? AND package_id = ? ORDER BY version DESC, module_id DESC LIMIT 1',
      [name, packageId],
    );

    if (!row) {
      return null;
    }

    return {
      name: row.name,
      packageId: row.package_id,
      version: row.version,
      abi: typeof row.abi === 'string' ? JSON.parse(row.abi) : row.abi,
    };
  }

  /**
   * Get all modules for a package
   * @param packageId Package ID
   * @returns Array of modules with highest versions
   */
  async getModulesByPackage(packageId: string): Promise<Module[]> {
    if (!this.db) throw new Error('Database not initialized');

    // SQLite equivalent of the MySQL subquery
    const query = `
            SELECT m1.* 
            FROM modules m1
            JOIN (
                SELECT name, MAX(version) as max_version
                FROM modules
                WHERE package_id = ?
                GROUP BY name
            ) m2 ON m1.name = m2.name AND m1.version = m2.max_version
            WHERE m1.package_id = ?
            ORDER BY m1.name
        `;

    const rows = await this.db.all(query, [packageId, packageId]);

    return rows.map((row: Record<string, any>) => ({
      name: row.name,
      packageId: row.package_id,
      version: row.version,
      abi: typeof row.abi === 'string' ? JSON.parse(row.abi) : row.abi,
    }));
  }

  /**
   * Get all modules
   * @returns Array of all modules with their highest versions
   */
  async getAllModules(): Promise<Module[]> {
    if (!this.db) throw new Error('Database not initialized');

    // SQLite equivalent of the MySQL subquery
    const query = `
            SELECT m1.* 
            FROM modules m1
            JOIN (
                SELECT name, package_id, MAX(version) as max_version
                FROM modules
                GROUP BY name, package_id
            ) m2 ON m1.name = m2.name AND m1.package_id = m2.package_id AND m1.version = m2.max_version
            ORDER BY m1.package_id, m1.name
        `;

    const rows = await this.db.all(query);

    return rows.map((row: Record<string, any>) => ({
      name: row.name,
      packageId: row.package_id,
      version: row.version,
      abi: typeof row.abi === 'string' ? JSON.parse(row.abi) : row.abi,
    }));
  }

  /**
   * Update a module
   * @param name Module name
   * @param packageId Package ID
   * @param updates Module updates
   * @returns The updated module or null if not found
   */
  async updateModule(
    name: string,
    packageId: string,
    updates: Partial<Module>,
  ): Promise<Module | null> {
    if (!this.db) throw new Error('Database not initialized');

    const module = await this.getModule(name, packageId);
    if (!module) {
      return null;
    }

    const updateFields: string[] = [];
    const values: any[] = [];

    if (updates.abi) {
      updateFields.push('abi = ?');
      values.push(JSON.stringify(updates.abi));
    }

    if (updates.name && updates.name !== name) {
      updateFields.push('name = ?');
      values.push(updates.name);
    }

    if (updateFields.length === 0) {
      return module;
    }

    values.push(name);
    values.push(packageId);

    const query = `
            UPDATE modules 
            SET ${updateFields.join(', ')} 
            WHERE name = ? AND package_id = ?
        `;

    await this.db.run(query, values);
    return this.getModule(updates.name || name, packageId);
  }

  /**
   * Delete a module
   * @param name Module name
   * @param packageId Package ID
   * @returns True if deleted, false if not found
   */
  async deleteModule(name: string, packageId: string): Promise<boolean> {
    if (!this.db) throw new Error('Database not initialized');

    const result = await this.db.run('DELETE FROM modules WHERE name = ? AND package_id = ?', [
      name,
      packageId,
    ]);

    return result.changes ? result.changes > 0 : false;
  }

  // Function Call CRUD operations

  /**
   * Create a new function call
   * @param functionCall Function call data
   * @returns The created function call
   */
  async createFunctionCall(functionCall: FunctionCall): Promise<FunctionCall> {
    if (!this.db) return functionCall;
    const query = `
            INSERT INTO function_call (
                package_id, version, module_name, function_name, is_entry,
                type_parameters, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;

    const values = [
      functionCall.packageId,
      functionCall.version,
      functionCall.moduleName,
      functionCall.functionName,
      functionCall.isEntry ? 1 : 0,
      JSON.stringify(functionCall.typeParameters),
      functionCall.createdAt,
      functionCall.updatedAt,
    ];

    const result = await this.db.run(query, values);
    if (!result.lastID) {
      throw new Error('Failed to create function call: No lastID returned');
    }
    const created = await this.getFunctionCall(result.lastID.toString());
    if (!created) {
      throw new Error('Failed to create function call: Could not retrieve created record');
    }
    return created;
  }

  /**
   * Get a function call by ID
   * @param functionCallId Function call ID
   * @returns The function call or null if not found
   */
  async getFunctionCall(functionCallId: string): Promise<FunctionCall | null> {
    if (!this.db) return null;
    const row = await this.db.get('SELECT * FROM function_call WHERE function_call_id = ?', [
      functionCallId,
    ]);

    if (!row) {
      return null;
    }

    return {
      functionCallId: row.function_call_id.toString(),
      packageId: row.package_id,
      version: row.version,
      moduleName: row.module_name,
      functionName: row.function_name,
      isEntry: Boolean(row.is_entry),
      typeParameters:
        typeof row.type_parameters === 'string'
          ? JSON.parse(row.type_parameters)
          : row.type_parameters,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  /**
   * Get all function calls
   * @returns Array of function calls
   */
  async getAllFunctionCalls(): Promise<FunctionCall[]> {
    if (!this.db) return [];
    const rows = await this.db.all('SELECT * FROM function_call');

    return rows.map((row) => ({
      functionCallId: row.function_call_id.toString(),
      packageId: row.package_id,
      version: row.version,
      moduleName: row.module_name,
      functionName: row.function_name,
      isEntry: Boolean(row.is_entry),
      typeParameters:
        typeof row.type_parameters === 'string'
          ? JSON.parse(row.type_parameters)
          : row.type_parameters,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  /**
   * Update a function call
   * @param functionCallId Function call ID
   * @param updates Function call updates
   * @returns The updated function call or null if not found
   */
  async updateFunctionCall(
    functionCallId: string,
    updates: Partial<FunctionCall>,
  ): Promise<FunctionCall | null> {
    if (!this.db) return null;
    const functionCall = await this.getFunctionCall(functionCallId);
    if (!functionCall) {
      return null;
    }

    const updateFields: string[] = [];
    const values: any[] = [];

    Object.entries(updates).forEach(([key, value]) => {
      if (key !== 'function_call_id') {
        if (key === 'typeParameters') {
          updateFields.push(`${key} = ?`);
          values.push(JSON.stringify(value));
        } else if (key === 'isEntry') {
          updateFields.push(`${key} = ?`);
          values.push(value ? 1 : 0);
        } else {
          updateFields.push(`${key} = ?`);
          values.push(value);
        }
      }
    });

    if (updateFields.length === 0) {
      return functionCall;
    }

    values.push(functionCallId);

    const query = `
            UPDATE function_call 
            SET ${updateFields.join(', ')} 
            WHERE function_call_id = ?
        `;

    await this.db.run(query, values);
    return this.getFunctionCall(functionCallId);
  }

  /**
   * Delete a function call
   * @param functionCallId Function call ID
   * @returns True if deleted, false if not found
   */
  async deleteFunctionCall(functionCallId: string): Promise<boolean> {
    if (!this.db) return false;
    const result = await this.db.run('DELETE FROM function_call WHERE function_call_id = ?', [
      functionCallId,
    ]);

    return result.changes ? result.changes > 0 : false;
  }

  // Function Object Arg CRUD operations

  /**
   * Create a new function object argument
   * @param functionObjectArg Function object argument data
   * @returns The created function object argument
   */
  async createFunctionObjectArg(functionObjectArg: FunctionObjectArg): Promise<FunctionObjectArg> {
    if (!this.db) return functionObjectArg;
    const query = `
            INSERT INTO function_object_arg (
                function_call_id, object_id, package_id, module_name, function_name, param_index,
                parameter_type, category,
                is_mutable, version, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

    const values = [
      functionObjectArg.functionCallId,
      functionObjectArg.packageId,
      functionObjectArg.moduleName,
      functionObjectArg.functionName,
      functionObjectArg.index,
      functionObjectArg.parameterType,
      functionObjectArg.category,
      functionObjectArg.isMutable ? 1 : 0,
      functionObjectArg.version,
      functionObjectArg.updatedAt,
    ];

    const result = await this.db.run(query, values);
    if (!result.lastID) {
      throw new Error('Failed to create function object arg: No lastID returned');
    }
    const created = await this.getFunctionObjectArg(result.lastID.toString());
    if (!created) {
      throw new Error('Failed to create function object arg: Could not retrieve created record');
    }
    return created;
  }

  /**
   * Get a function object argument by ID
   * @param argId Argument ID
   * @returns The function object argument or null if not found
   */
  async getFunctionObjectArg(argId: string): Promise<FunctionObjectArg | null> {
    if (!this.db) return null;
    const row = await this.db.get('SELECT * FROM function_object_arg WHERE arg_id = ?', [argId]);

    if (!row) {
      return null;
    }

    return {
      argId: row.arg_id.toString(),
      functionCallId: row.function_call_id.toString(),
      packageId: row.package_id,
      moduleName: row.module_name,
      functionName: row.function_name,
      index: row.param_index,
      parameterType: row.parameter_type,
      category: row.category,
      isMutable: Boolean(row.is_mutable),
      version: row.version,
      updatedAt: row.updated_at,
    };
  }

  /**
   * Get function arguments by function name with parameter resolution
   * @param packageId Package ID
   * @param moduleName Module name
   * @param functionName Function name
   * @returns Array of resolved function arguments
   */
  async getFunctionArgsByFunctionName(
    packageId: string,
    moduleName: string,
    functionName: string,
  ): Promise<Array<{ index: number; type: string; value: string[] }>> {
    if (!this.db) return [];

    // Query 1: Get function arguments ordered by param_index
    const rows = await this.db.all(
      'SELECT * FROM function_object_arg WHERE package_id = ? AND module_name = ? AND function_name = ? ORDER BY param_index',
      [packageId, moduleName, functionName],
    );

    const functionArgs = rows.map((row) => ({
      index: row.param_index,
      parameterType: row.parameter_type,
      category: row.category,
      isMutable: Boolean(row.is_mutable),
    }));

    const resolvedArgs: Array<{ index: number; type: string; value: string[] }> = [];

    for (const arg of functionArgs) {
      const resolvedArg = {
        index: arg.index,
        type: arg.parameterType,
        value: [] as string[],
      };

      // Handle TxContext parameter
      if (arg.parameterType === '0x2::tx_context::TxContext') {
        resolvedArg.value = ['ctx'];
      }
      // Handle Clock parameter
      else if (arg.parameterType === '0x2::clock::Clock') {
        resolvedArg.value = ['0x6'];
      }
      // Handle primitive category
      else if (arg.category === 'primitive') {
        resolvedArg.value = [`Enter manually (${arg.parameterType})`];
      }
      // Handle object category
      else if (arg.category === 'object') {
        try {
          // Query 2: Get object from indexer_objects
          const objectRow = await this.db.get(
            'SELECT * FROM indexer_objects WHERE parameter_type = ?',
            [arg.parameterType],
          );

          if (objectRow) {
            if (objectRow.owner_type === 'Shared') {
              objectRow.forEach((row: any) => {
                resolvedArg.value.push(row.object_id);
              });
            } else {
              resolvedArg.value = [`Enter manually (object)`];
            }
          } else {
            resolvedArg.value = [`Enter manually (object)`];
          }
        } catch (error) {
          console.warn(`Failed to query indexer_objects for ${arg.parameterType}:`, error);
          resolvedArg.value = [`Enter manually`];
        }
      }
      // Default case
      else {
        resolvedArg.value = [`Enter manually`];
      }

      resolvedArgs.push(resolvedArg);
    }

    return resolvedArgs;
  }

  /**
   * Get all function object arguments for a function call
   * @param functionCallId Function call ID
   * @returns Array of function object arguments
   */
  async getFunctionObjectArgsByFunctionCall(functionCallId: string): Promise<FunctionObjectArg[]> {
    if (!this.db) return [];
    const rows = await this.db.all('SELECT * FROM function_object_arg WHERE function_call_id = ?', [
      functionCallId,
    ]);

    return rows.map((row) => ({
      argId: row.arg_id.toString(),
      functionCallId: row.function_call_id.toString(),
      packageId: row.package_id,
      moduleName: row.module_name,
      functionName: row.function_name,
      index: row.param_index,
      parameterType: row.parameter_type,
      category: row.category,
      isMutable: Boolean(row.is_mutable),
      version: row.version,
      updatedAt: row.updated_at,
    }));
  }

  /**
   * Get all function object arguments
   * @returns Array of function object arguments
   */
  async getAllFunctionObjectArgs(): Promise<FunctionObjectArg[]> {
    if (!this.db) return [];
    const rows = await this.db.all('SELECT * FROM function_object_arg');

    return rows.map((row) => ({
      argId: row.arg_id.toString(),
      functionCallId: row.function_call_id.toString(),
      packageId: row.package_id,
      moduleName: row.module_name,
      functionName: row.function_name,
      index: row.param_index,
      parameterType: row.parameter_type,
      category: row.category,
      isMutable: Boolean(row.is_mutable),
      version: row.version,
      updatedAt: row.updated_at,
    }));
  }

  /**
   * Update a function object argument
   * @param argId Argument ID
   * @param updates Function object argument updates
   * @returns The updated function object argument or null if not found
   */
  async updateFunctionObjectArg(
    argId: string,
    updates: Partial<FunctionObjectArg>,
  ): Promise<FunctionObjectArg | null> {
    if (!this.db) return null;
    const functionObjectArg = await this.getFunctionObjectArg(argId);
    if (!functionObjectArg) {
      return null;
    }

    const updateFields: string[] = [];
    const values: any[] = [];

    Object.entries(updates).forEach(([key, value]) => {
      if (key !== 'arg_id') {
        if (key === 'isMutable') {
          updateFields.push(`${key} = ?`);
          values.push(value ? 1 : 0);
        } else {
          updateFields.push(`${key} = ?`);
          values.push(value);
        }
      }
    });

    if (updateFields.length === 0) {
      return functionObjectArg;
    }

    values.push(argId);

    const query = `
            UPDATE function_object_arg 
            SET ${updateFields.join(', ')} 
            WHERE arg_id = ?
        `;

    await this.db.run(query, values);
    return this.getFunctionObjectArg(argId);
  }

  /**
   * Delete a function object argument
   * @param argId Argument ID
   * @returns True if deleted, false if not found
   */
  async deleteFunctionObjectArg(argId: string): Promise<boolean> {
    if (!this.db) return false;
    const result = await this.db.run('DELETE FROM function_object_arg WHERE arg_id = ?', [argId]);

    return result.changes ? result.changes > 0 : false;
  }

  // Object CRUD operations

  /**
   * Insert an object
   * @param object Object data
   * @returns The inserted object
   */
  async insertObject(object: SuiObject, digest: string): Promise<void> {
    if (!this.db) return;
    const query = `
            INSERT INTO indexer_objects (object_id, version, digest, owner_type, owner_address, tx_digest, object_type, parameter_type, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

    let ownerType = '';
    let ownerAddress = '';
    if (object.owner.AddressOwner) {
      ownerType = 'AddressOwner';
      ownerAddress = object.owner.AddressOwner;
    } else if (object.owner.ObjectOwner) {
      ownerType = 'ObjectOwner';
      ownerAddress = object.owner.ObjectOwner;
    } else if (object.owner.Shared) {
      ownerType = 'Shared';
      ownerAddress = object.owner.Shared.initial_shared_version;
    } else if (object.owner.Immutable) {
      ownerType = 'Immutable';
      ownerAddress = object.owner.Immutable;
    }

    const values = [
      object.id,
      object.version,
      object.digest,
      ownerType,
      ownerAddress,
      digest,
      'created',
      object.type,
      new Date().toISOString().slice(0, 19).replace('T', ' '),
    ];

    await this.db.run(query, values);
  }
}
