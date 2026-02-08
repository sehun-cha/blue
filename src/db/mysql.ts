import mysql from 'mysql2/promise';
import { Package, Module, DBClient, FunctionCall, FunctionObjectArg } from './types';
import { DbConfig } from '../config/config';
import { SuiMoveNormalizedModule } from '@mysten/sui/client';
import { SuiObject } from '../sui/read';

/**
 * MySQL client for database operations
 */
export class MySQLClient implements DBClient {
  type: string = 'mysql';
  isConnected: boolean = false;
  host?: string;
  port?: number;
  database?: string;
  private connection: mysql.Pool = mysql.createPool({});

  /**
   * Create a new MySQL client
   * @param config Database configuration
   * @param options MySQL connection options
   * @returns Promise that resolves to the initialized client
   */
  static async create(config: DbConfig, options: mysql.PoolOptions = {}): Promise<MySQLClient> {
    const client = new MySQLClient();
    await client.initialize(config, options);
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
  private async initialize(config: DbConfig, options: mysql.PoolOptions = {}): Promise<void> {
    this.database = config.name;

    this.connection = mysql.createPool({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      database: config.name,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      ...options,
    });

    if (this.connection.pool) {
      this.isConnected = true;
      console.log('   - MySQL connection successful');
      console.log(`   - Connected to ${config.name} on ${config.host}:${config.port}`);
      this.host = config.host;
      this.port = config.port;
      this.database = config.name;
    } else {
      console.log('❌  MySQL connection failed');
    }

    await this.initDatabase();
  }

  /**
   * Check if both packages and modules tables exist
   * @returns true if both tables exist, false otherwise
   */
  async tablesExist(): Promise<boolean> {
    try {
      // Query to check if tables exist in the current database
      const query = `
                SELECT COUNT(*) as count 
                FROM information_schema.tables 
                WHERE table_schema = ? 
                AND table_name IN ('packages', 'modules', 'function_call', 'function_object_arg')
            `;

      const [rows] = await this.connection.execute(query, [this.database]);

      // Check if we found exactly 2 tables (packages and modules)
      const count = (rows as any[])[0].count;
      return count === 4;
    } catch (error) {
      console.error('Error checking tables existence:', error);
      return false;
    }
  }

  /**
   * Initialize database tables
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
    } else {
      console.log('   - Database tables already exist');
    }
  }

  /**
   * Close the database connection
   */
  async close(): Promise<void> {
    await this.connection.end();
  }

  /**
   * Create packages table if it doesn't exist
   */
  async initPackagesTable(): Promise<void> {
    const query = `
            CREATE TABLE IF NOT EXISTS packages (
                package_id VARCHAR(255) PRIMARY KEY,
                package_name VARCHAR(255) NOT NULL,
                version int NOT NULL,
                digest VARCHAR(255) NOT NULL,
                owner VARCHAR(255) NOT NULL,
                modules JSON NOT NULL,
                upgrade_cap_id VARCHAR(255) NOT NULL,
                environment VARCHAR(50) NOT NULL,
                created_at TIMESTAMP NOT NULL
            )
        `;
    await this.connection.execute(query);
  }

  /**
   * Create modules table if it doesn't exist
   */
  async initModulesTable(): Promise<void> {
    const query = `
            CREATE TABLE IF NOT EXISTS modules (
                module_id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                package_id VARCHAR(255) NOT NULL,
                version int NOT NULL,
                abi JSON NOT NULL,
                FOREIGN KEY (package_id) REFERENCES packages(package_id) ON DELETE CASCADE,
                UNIQUE KEY unique_module_package (name, package_id)
            )
        `;
    await this.connection.execute(query);
  }

  /**
   * Create function_call table if it doesn't exist
   */
  async initFunctionCallTable(): Promise<void> {
    const query = `
            CREATE TABLE IF NOT EXISTS function_call (
                function_call_id INT AUTO_INCREMENT PRIMARY KEY,
                package_id VARCHAR(255) NOT NULL,
                version int NOT NULL,
                module_name VARCHAR(255) NULL,
                function_name VARCHAR(255) NULL,
                is_entry BOOLEAN NULL,
                type_parameters JSON NULL,
                created_at TIMESTAMP NULL,
                updated_at TIMESTAMP NULL,
                FOREIGN KEY (package_id, version) REFERENCES packages(package_id, version) ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `;
    await this.connection.execute(query);
  }

  /**
   * Create function_object_arg table if it doesn't exist
   */
  async initFunctionObjectArg(): Promise<void> {
    const query = `
            CREATE TABLE IF NOT EXISTS function_object_arg (
                arg_id INT AUTO_INCREMENT PRIMARY KEY,
                function_call_id BIGINT NOT NULL,
                package_id VARCHAR(255) NOT NULL,
                module_name VARCHAR(255) NOT NULL,
                function_name VARCHAR(255) NOT NULL,
                param_index INT NULL,
                parameter_type VARCHAR(255) NULL,
                category VARCHAR(20) NULL,
                is_mutable BOOLEAN NULL,
                updated_at TIMESTAMP NULL,
                FOREIGN KEY (function_call_id) REFERENCES function_call(function_call_id) ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `;
    await this.connection.execute(query);
  }

  // Package CRUD operations

  /**
   * Create a new package
   * @param pkg Package data
   * @returns The created package
   */
  async createPackage(pkg: Package): Promise<Package> {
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

    await this.connection.execute(query, values);
    return pkg;
  }

  /**
   * Get a package by ID
   * @param packageId Package ID
   * @returns The package or null if not found
   */
  async getPackage(packageId: string): Promise<Package | null> {
    const [rows] = await this.connection.execute('SELECT * FROM packages WHERE package_id = ?', [
      packageId,
    ]);

    const results = rows as any[];
    if (results.length === 0) {
      return null;
    }

    const pkg = results[0];
    return {
      packageId: pkg.package_id,
      packageName: pkg.package_name,
      version: pkg.version,
      digest: pkg.digest,
      owner: pkg.owner,
      upgradeCapId: pkg.upgrade_cap_id,
      environment: pkg.environment,
      createdAt: pkg.created_at,
      modules: typeof pkg.modules === 'string' ? JSON.parse(pkg.modules) : pkg.modules,
    };
  }

  /**
   * Get a package by name, returning the most recent one if multiple exist
   * @param packageName Package name
   * @returns The most recent package or null if not found
   */
  async getPackageByName(packageName: string): Promise<Package | null> {
    const [rows] = await this.connection.execute(
      'SELECT * FROM packages WHERE package_name = ? ORDER BY created_at DESC LIMIT 1',
      [packageName],
    );

    const results = rows as any[];
    if (results.length === 0) {
      return null;
    }

    const pkg = results[0];
    return {
      packageId: pkg.package_id,
      packageName: pkg.package_name,
      version: pkg.version,
      digest: pkg.digest,
      owner: pkg.owner,
      upgradeCapId: pkg.upgrade_cap_id,
      environment: pkg.environment,
      createdAt: pkg.created_at,
      modules: typeof pkg.modules === 'string' ? JSON.parse(pkg.modules) : pkg.modules,
    };
  }

  /**
   * Get a package by name and version, returning the most recent one if multiple exist
   * @param packageName Package name
   * @param version Package version
   * @returns The most recent package or null if not found
   */
  async getPackageByNameAndVersion(packageName: string, version: number): Promise<Package | null> {
    const [rows] = await this.connection.execute(
      'SELECT * FROM packages WHERE package_name = ? AND version = ? ORDER BY created_at DESC LIMIT 1',
      [packageName, version],
    );

    const results = rows as any[];
    if (results.length === 0) {
      return null;
    }

    const pkg = results[0];
    return {
      packageId: pkg.package_id,
      packageName: pkg.package_name,
      version: pkg.version,
      digest: pkg.digest,
      owner: pkg.owner,
      upgradeCapId: pkg.upgrade_cap_id,
      environment: pkg.environment,
      createdAt: pkg.created_at,
      modules: typeof pkg.modules === 'string' ? JSON.parse(pkg.modules) : pkg.modules,
    };
  }

  /**
   * Get a package by name, returning the most recent one if multiple exist
   * @param packageName Package name
   * @returns The most recent package or null if not found
   */
  async getPackageIdOfModule(moduleName: string, network: string): Promise<string | null> {
    const [rows] = await this.connection.execute(
      'SELECT package_id FROM modules WHERE name = ? AND package_id IN (SELECT package_id FROM packages WHERE environment = ?)',
      [moduleName, network],
    );

    const results = rows as any[];
    if (results.length === 0) {
      return null;
    }

    return results[0].package_id;
  }

  /**
   * Get all packages
   * @returns Array of packages
   */
  async getAllPackages(): Promise<Package[]> {
    const [rows] = await this.connection.execute('SELECT * FROM packages');

    return (rows as any[]).map((pkg) => ({
      packageId: pkg.package_id,
      packageName: pkg.package_name,
      version: pkg.version,
      digest: pkg.digest,
      owner: pkg.owner,
      upgradeCapId: pkg.upgrade_cap_id,
      environment: pkg.environment,
      createdAt: pkg.created_at,
      modules: typeof pkg.modules === 'string' ? JSON.parse(pkg.modules) : pkg.modules,
    }));
  }

  /**
   * Update a package
   * @param packageId Package ID
   * @param updates Package updates
   * @returns The updated package or null if not found
   */
  async updatePackage(packageId: string, updates: Partial<Package>): Promise<Package | null> {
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

    await this.connection.execute(query, values);
    return this.getPackage(packageId);
  }

  /**
   * Delete a package
   * @param packageId Package ID
   * @returns True if deleted, false if not found
   */
  async deletePackage(packageId: string): Promise<boolean> {
    const [result] = (await this.connection.execute('DELETE FROM packages WHERE package_id = ?', [
      packageId,
    ])) as [mysql.ResultSetHeader, any];

    return result.affectedRows > 0;
  }

  // Module CRUD operations

  /**
   * Create a new module
   * @param module Module data
   * @returns The created module
   */
  async createModule(module: Module, nomarlized: SuiMoveNormalizedModule): Promise<Module> {
    const query = `
            INSERT INTO modules (name, package_id, version, abi)
            VALUES (?, ?, ?, ?)
        `;

    const abi = {
      enums: nomarlized.enums,
      exposedFunctions: nomarlized.exposedFunctions,
      fileFormatVersion: nomarlized.fileFormatVersion,
      friends: nomarlized.friends,
      structs: nomarlized.structs,
    };

    const values = [module.name, module.packageId, module.version, JSON.stringify(abi, null, 2)];

    await this.connection.execute(query, values);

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
    const [rows] = await this.connection.execute(
      'SELECT * FROM modules WHERE name = ? AND package_id = ? ORDER BY version DESC, module_id DESC LIMIT 1',
      [name, packageId],
    );

    const results = rows as any[];
    if (results.length === 0) {
      return null;
    }

    const module = results[0];
    return {
      name: module.name,
      packageId: module.package_id,
      version: module.version,
      abi: typeof module.abi === 'string' ? JSON.parse(module.abi) : module.abi,
    };
  }

  /**
   * Get all modules for a package
   * @param packageId Package ID
   * @returns Array of modules with highest versions
   */
  async getModulesByPackage(packageId: string): Promise<Module[]> {
    // 모듈 이름별로 가장 높은 버전만 가져오는 서브쿼리 사용
    const query = `
            SELECT m1.* 
            FROM modules m1
            INNER JOIN (
                SELECT name, MAX(version) as max_version
                FROM modules
                WHERE package_id = ?
                GROUP BY name
            ) m2 ON m1.name = m2.name AND m1.version = m2.max_version
            WHERE m1.package_id = ?
            ORDER BY m1.name
        `;

    const [rows] = await this.connection.execute(query, [packageId, packageId]);

    return (rows as any[]).map((module) => ({
      name: module.name,
      packageId: module.package_id,
      version: module.version,
      abi: typeof module.abi === 'string' ? JSON.parse(module.abi) : module.abi,
    }));
  }

  /**
   * Get all modules
   * @returns Array of all modules with their highest versions
   */
  async getAllModules(): Promise<Module[]> {
    // 모듈 이름과 패키지별로 가장 높은 버전만 가져오는 서브쿼리 사용
    const query = `
            SELECT m1.* 
            FROM modules m1
            INNER JOIN (
                SELECT name, package_id, MAX(version) as max_version
                FROM modules
                GROUP BY name, package_id
            ) m2 ON m1.name = m2.name AND m1.package_id = m2.package_id AND m1.version = m2.max_version
            ORDER BY m1.package_id, m1.name
        `;

    const [rows] = await this.connection.execute(query);

    return (rows as any[]).map((module) => ({
      name: module.name,
      packageId: module.package_id,
      version: module.version,
      abi: typeof module.abi === 'string' ? JSON.parse(module.abi) : module.abi,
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

    await this.connection.execute(query, values);
    return this.getModule(updates.name || name, packageId);
  }

  /**
   * Delete a module
   * @param name Module name
   * @param packageId Package ID
   * @returns True if deleted, false if not found
   */
  async deleteModule(name: string, packageId: string): Promise<boolean> {
    const [result] = (await this.connection.execute(
      'DELETE FROM modules WHERE name = ? AND package_id = ?',
      [name, packageId],
    )) as [mysql.ResultSetHeader, any];

    return result.affectedRows > 0;
  }

  // Function Call CRUD operations

  /**
   * Create a new function call
   * @param functionCall Function call data
   * @returns The created function call
   */
  async createFunctionCall(functionCall: FunctionCall): Promise<FunctionCall> {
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
      functionCall.isEntry,
      JSON.stringify(functionCall.typeParameters),
      functionCall.createdAt,
      functionCall.updatedAt,
    ];

    const [result] = (await this.connection.execute(query, values)) as [mysql.ResultSetHeader, any];
    const created = await this.getFunctionCall(result.insertId.toString());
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
    const [rows] = await this.connection.execute(
      'SELECT * FROM function_call WHERE function_call_id = ?',
      [functionCallId],
    );

    const results = rows as any[];
    if (results.length === 0) {
      return null;
    }

    const functionCall = results[0];
    return {
      functionCallId: functionCall.function_call_id.toString(),
      packageId: functionCall.package_id,
      version: functionCall.version,
      moduleName: functionCall.module_name,
      functionName: functionCall.function_name,
      isEntry: functionCall.is_entry,
      typeParameters:
        typeof functionCall.type_parameters === 'string'
          ? JSON.parse(functionCall.type_parameters)
          : functionCall.type_parameters,
      createdAt: functionCall.created_at,
      updatedAt: functionCall.updated_at,
    };
  }

  /**
   * Get all function calls
   * @returns Array of function calls
   */
  async getAllFunctionCalls(): Promise<FunctionCall[]> {
    const [rows] = await this.connection.execute('SELECT * FROM function_call');

    return (rows as any[]).map((functionCall) => ({
      functionCallId: functionCall.function_call_id.toString(),
      packageId: functionCall.package_id,
      version: functionCall.version,
      moduleName: functionCall.module_name,
      functionName: functionCall.function_name,
      isEntry: functionCall.is_entry,
      typeParameters:
        typeof functionCall.type_parameters === 'string'
          ? JSON.parse(functionCall.type_parameters)
          : functionCall.type_parameters,
      createdAt: functionCall.created_at,
      updatedAt: functionCall.updated_at,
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

    await this.connection.execute(query, values);
    return this.getFunctionCall(functionCallId);
  }

  /**
   * Delete a function call
   * @param functionCallId Function call ID
   * @returns True if deleted, false if not found
   */
  async deleteFunctionCall(functionCallId: string): Promise<boolean> {
    const [result] = (await this.connection.execute(
      'DELETE FROM function_call WHERE function_call_id = ?',
      [functionCallId],
    )) as [mysql.ResultSetHeader, any];

    return result.affectedRows > 0;
  }

  // Function Object Arg CRUD operations

  /**
   * Create a new function object argument
   * @param functionObjectArg Function object argument data
   * @returns The created function object argument
   */
  async createFunctionObjectArg(functionObjectArg: FunctionObjectArg): Promise<FunctionObjectArg> {
    const query = `
            INSERT INTO function_object_arg (
                function_call_id, package_id, module_name, function_name, param_index,
                parameter_type, category, is_mutable, version, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

    const values = [
      functionObjectArg.functionCallId,
      functionObjectArg.packageId,
      functionObjectArg.moduleName,
      functionObjectArg.functionName,
      functionObjectArg.index,
      functionObjectArg.parameterType,
      functionObjectArg.category,
      functionObjectArg.isMutable,
      functionObjectArg.version,
      functionObjectArg.updatedAt,
    ];

    const [result] = (await this.connection.execute(query, values)) as [mysql.ResultSetHeader, any];
    const created = await this.getFunctionObjectArg(result.insertId.toString());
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
    const [rows] = await this.connection.execute(
      'SELECT * FROM function_object_arg WHERE arg_id = ?',
      [argId],
    );

    const results = rows as any[];
    if (results.length === 0) {
      return null;
    }

    const arg = results[0];
    return {
      argId: arg.arg_id.toString(),
      functionCallId: arg.function_call_id.toString(),
      packageId: arg.packageId,
      moduleName: arg.module_name,
      functionName: arg.function_name,
      index: arg.param_index,
      parameterType: arg.parameter_type,
      category: arg.category,
      isMutable: arg.is_mutable,
      version: arg.version,
      updatedAt: arg.updated_at,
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
    if (!this.connection) return [];

    // Query 1: Get function arguments ordered by param_index
    const [rows] = await this.connection.execute(
      'SELECT * FROM function_object_arg WHERE package_id = ? AND module_name = ? AND function_name = ? ORDER BY param_index',
      [packageId, moduleName, functionName],
    );

    const functionArgs = (rows as any[]).map((row) => ({
      index: row.param_index,
      parameterType: row.parameter_type,
      category: row.category,
      isMutable: row.is_mutable,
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
          const [objectRows] = await this.connection.execute(
            'SELECT * FROM indexer_objects WHERE parameter_type',
            [arg.parameterType],
          );

          const objectResults = objectRows as any[];
          if (objectResults.length > 0) {
            const objectData = objectResults[0];
            if (objectData.owner_type === 'Shared') {
              objectResults.forEach((row) => {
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
    const [rows] = await this.connection.execute(
      'SELECT * FROM function_object_arg WHERE function_call_id = ?',
      [functionCallId],
    );

    return (rows as any[]).map((arg) => ({
      argId: arg.arg_id.toString(),
      functionCallId: arg.function_call_id.toString(),
      packageId: arg.packageId,
      moduleName: arg.module_name,
      functionName: arg.function_name,
      index: arg.param_index,
      parameterType: arg.parameter_type,
      category: arg.category,
      isMutable: arg.is_mutable,
      version: arg.version,
      updatedAt: arg.updated_at,
    }));
  }

  /**
   * Get all function object arguments
   * @returns Array of function object arguments
   */
  async getAllFunctionObjectArgs(): Promise<FunctionObjectArg[]> {
    const [rows] = await this.connection.execute('SELECT * FROM function_object_arg');

    return (rows as any[]).map((arg) => ({
      argId: arg.arg_id.toString(),
      functionCallId: arg.function_call_id.toString(),
      packageId: arg.packageId,
      moduleName: arg.module_name,
      functionName: arg.function_name,
      index: arg.param_index,
      parameterType: arg.parameter_type,
      category: arg.category,
      isMutable: arg.is_mutable,
      version: arg.version,
      updatedAt: arg.updated_at,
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
    const functionObjectArg = await this.getFunctionObjectArg(argId);
    if (!functionObjectArg) {
      return null;
    }

    const updateFields: string[] = [];
    const values: any[] = [];

    Object.entries(updates).forEach(([key, value]) => {
      if (key !== 'argId') {
        updateFields.push(`${key} = ?`);
        values.push(value);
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

    await this.connection.execute(query, values);
    return this.getFunctionObjectArg(argId);
  }

  /**
   * Delete a function object argument
   * @param argId Argument ID
   * @returns True if deleted, false if not found
   */
  async deleteFunctionObjectArg(argId: string): Promise<boolean> {
    const [result] = (await this.connection.execute(
      'DELETE FROM function_object_arg WHERE arg_id = ?',
      [argId],
    )) as [mysql.ResultSetHeader, any];

    return result.affectedRows > 0;
  }

  // Object CRUD operations

  /**
   * Insert an object
   * @param object Object data
   * @returns The inserted object
   */
  async insertObject(object: SuiObject, digest: string): Promise<void> {
    if (!this.connection) return;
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

    await this.connection.execute(query, values);
  }
}
