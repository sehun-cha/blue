import { Pool, PoolClient } from 'pg';
import { Package, Module, DBClient, FunctionCall, FunctionObjectArg } from './types';
import { DbConfig } from '../config/config';
import { SuiMoveNormalizedModule } from '@mysten/sui/client';
import * as fs from 'fs';
import { createTunnel } from 'tunnel-ssh';
import { exec, ChildProcess } from 'child_process';
import { SuiObject } from '../sui/read';
/**
 * PostgreSQL client for database operations
 */
export class PostgreSQLClient implements DBClient {
  type: string = 'postgresql';
  isConnected: boolean = false;
  host?: string;
  port?: number;
  database?: string;
  private pool: Pool | null = null;
  private sshServer: any = null;
  private sshProcess: ChildProcess | null = null;
  private sshProcessPid: number | null = null;

  /**
   * Create a new PostgreSQL client
   * @param config Database configuration
   * @returns Promise that resolves to the initialized client
   */
  static async create(config: DbConfig): Promise<PostgreSQLClient> {
    const client = new PostgreSQLClient();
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

    // Check if SSH tunneling is required
    if (this.shouldUseSSHTunnel(config)) {
      console.log('   - Using SSH tunnel for connection');

      // Execute SSH tunnel command and track the process
      await new Promise<void>((resolve, reject) => {
        const sshCommand = `ssh -i ${config.sshKey} -f -N -L ${config.port}:${config.host}:${config.port} ${config.sshUser}@${config.sshHost}`;
        console.log(`   - Executing SSH tunnel: ${sshCommand}`);

        this.sshProcess = exec(sshCommand, (error) => {
          if (error) {
            console.error('SSH tunnel setup failed:', error);
            reject(error);
          } else {
            console.log('   - SSH tunnel process started');
            resolve();
          }
        });

        // Store the process PID for later termination
        if (this.sshProcess.pid) {
          this.sshProcessPid = this.sshProcess.pid;
          console.log(`   - SSH tunnel process PID: ${this.sshProcessPid}`);
        }
      });

      await new Promise<void>((resolve, reject) => {
        createTunnel(
          {
            // tunnelOptions
            autoClose: true,
            reconnectOnError: false,
          },
          {}, // serverOptions
          {
            // sshOptions
            username: config.sshUser,
            host: config.sshHost,
            port: config.sshPort || 22,
            privateKey: fs.readFileSync(config.sshKey || ''),
          },
          {
            // forwardOptions
            srcAddr: '127.0.0.1',
            srcPort: config.port || 5432,
            dstAddr: config.host,
            dstPort: config.port || 5432,
          },
        )
          .then(async (server: any) => {
            this.sshServer = server;
            console.log(
              `   - SSH tunnel: 127.0.0.1:${config.port || 5432}` +
                ` -> ${config.host}:${config.port || 5432}`,
            );

            try {
              // Wait for the tunnel to be fully ready
              await this.waitForTunnelReady(config.port || 5432);
              console.log('   - SSH tunnel fully established and ready');
              resolve();
            } catch (error) {
              reject(error);
            }
          })
          .catch((error: any) => {
            console.error('SSH tunnel error:', error);
            reject(error);
          });
      });
    }

    this.pool = new Pool({
      host: this.sshServer ? '127.0.0.1' : config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      database: config.name,
      max: 20, // Maximum number of clients in the pool
      idleTimeoutMillis: 30000, // How long a client is allowed to remain idle before being closed
      connectionTimeoutMillis: 10000, // How long to wait for a connection
      // ssl: { rejectUnauthorized: false },
    });

    if (this.sshServer) {
      this.pool.options.ssl = { rejectUnauthorized: false };
    }

    try {
      const client = await this.pool.connect();
      this.isConnected = true;
      console.log('   - PostgreSQL connection successful');
      console.log(`   - Connected to ${config.name} on ${config.host}:${config.port}\n`);
      this.host = config.host;
      this.port = config.port;
      this.database = config.name;
      client.release();
    } catch (error) {
      console.log('❌  PostgreSQL connection failed');
      throw error;
    }

    await this.initDatabase();
  }

  /**
   * Check if SSH tunneling should be used
   */
  private shouldUseSSHTunnel(config: DbConfig): boolean {
    return !!(config.sshHost && config.sshUser && config.sshKey);
  }

  /**
   * Wait for SSH tunnel to be ready by testing local port connectivity
   */
  private async waitForTunnelReady(port: number, maxAttempts: number = 10): Promise<void> {
    const net = require('net');

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await new Promise<void>((resolve, reject) => {
          const socket = new net.Socket();
          const timeout = setTimeout(() => {
            socket.destroy();
            reject(new Error('Connection timeout'));
          }, 1000);

          socket.connect(port, '127.0.0.1', () => {
            clearTimeout(timeout);
            socket.destroy();
            resolve();
          });

          socket.on('error', () => {
            clearTimeout(timeout);
            socket.destroy();
            reject(new Error('Connection failed'));
          });
        });

        console.log(`   - SSH tunnel ready (attempt ${attempt})`);
        return;
      } catch (error) {
        if (attempt === maxAttempts) {
          throw new Error(`SSH tunnel not ready after ${maxAttempts} attempts`);
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
  }

  /**
   * Find and kill SSH tunnel processes by port
   */
  private async killSSHTunnelByPort(port: number): Promise<void> {
    const { exec } = require('child_process');

    return new Promise((resolve) => {
      // Find SSH processes using the specific port with ps command
      const findCommand = `ps -ef | grep "ssh.*-L.*${port}:" | grep -v grep`;

      exec(findCommand, (error: any, stdout: string) => {
        if (error || !stdout.trim()) {
          console.log(`   - No SSH tunnel processes found on port ${port}`);
          resolve();
          return;
        }

        const lines = stdout.trim().split('\n');
        console.log(`   - Found SSH tunnel processes on port ${port}:`);

        lines.forEach((line: string) => {
          const parts = line.trim().split(/\s+/);
          if (parts.length >= 2) {
            const pid = parts[1];
            console.log(`   - Process: ${line.trim()}`);

            try {
              process.kill(parseInt(pid), 'SIGTERM');
              console.log(`   - Killed SSH tunnel process (PID: ${pid})`);
            } catch (error) {
              console.log(`   - Failed to kill SSH tunnel process (PID: ${pid})`);
            }
          }
        });

        resolve();
      });
    });
  }

  /**
   * Close SSH tunnel
   */
  private async closeSSHTunnel(): Promise<void> {
    // Kill the SSH tunnel process created by exec
    if (this.sshProcessPid) {
      console.log(`   - Killing SSH tunnel process (PID: ${this.sshProcessPid})`);
      try {
        process.kill(this.sshProcessPid, 'SIGTERM');
        console.log('   - SSH tunnel process terminated');
      } catch (error) {
        console.log('   - SSH tunnel process already terminated or not found');
      }
      this.sshProcessPid = null;
    }

    // Fallback: Kill SSH tunnel processes by port
    if (this.port) {
      await this.killSSHTunnelByPort(this.port);
    }

    console.log('   - SSH tunnel closed');
  }

  /**
   * Close the database connection
   */
  async close(): Promise<void> {
    // Close SSH tunnel if it exists
    await this.closeSSHTunnel();

    if (this.pool) {
      console.log('   - Closing PostgreSQL connection...');
      await this.pool.end();
      this.isConnected = false;
    }
  }

  /**
   * Check if both packages and modules tables exist
   * @returns true if both tables exist, false otherwise
   */
  async tablesExist(): Promise<boolean> {
    if (!this.pool) return false;
    try {
      const query = `
                SELECT COUNT(*) as count 
                FROM information_schema.tables 
                WHERE table_schema = 'public' 
                AND table_name IN ('packages', 'modules', 'function_call', 'function_object_arg')
            `;

      const result = await this.pool.query(query);
      return result.rows[0].count === '4';
    } catch (error) {
      console.error('Error checking tables existence:', error);
      return false;
    }
  }

  /**
   * Create packages table if it doesn't exist
   */
  async initPackagesTable(): Promise<void> {
    if (!this.pool) return;
    const query = `
            CREATE TABLE IF NOT EXISTS packages (
                package_id VARCHAR(255) PRIMARY KEY,
                package_name VARCHAR(255) NOT NULL,
                version INTEGER NOT NULL,
                digest VARCHAR(255) NOT NULL,
                owner VARCHAR(255) NOT NULL,
                modules JSONB NOT NULL,
                upgrade_cap_id VARCHAR(255) NOT NULL,
                environment VARCHAR(50) NOT NULL,
                created_at TIMESTAMP NOT NULL,
            )
        `;
    await this.pool.query(query);
  }

  /**
   * Create modules table if it doesn't exist
   */
  async initModulesTable(): Promise<void> {
    if (!this.pool) return;
    const query = `
            CREATE TABLE IF NOT EXISTS modules (
                module_id SERIAL PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                package_id VARCHAR(255) NOT NULL,
                version INTEGER NOT NULL,
                abi JSONB NOT NULL,
                FOREIGN KEY (package_id) REFERENCES packages(package_id) ON DELETE CASCADE ON UPDATE NO ACTION,
                UNIQUE (name, package_id)
            )
        `;
    await this.pool.query(query);
  }

  /**
   * Create function_call table if it doesn't exist
   */
  async initFunctionCallTable(): Promise<void> {
    if (!this.pool) return;
    const query = `
            CREATE TABLE IF NOT EXISTS function_call (
                function_call_id SERIAL PRIMARY KEY,
                package_id VARCHAR(255) NULL,
                version INTEGER NULL,
                module_name VARCHAR(255) NULL,
                function_name VARCHAR(255) NULL,
                is_entry boolean NULL,
                type_parameters JSONB NULL, 
                created_at TIMESTAMP NULL,
                updated_at TIMESTAMP NULL,
                FOREIGN KEY (package_id, version) REFERENCES packages(package_id, version) ON DELETE CASCADE ON UPDATE NO ACTION
            );
        `;
    await this.pool.query(query);
  }

  /**
   * Create function_object_arg table if it doesn't exist
   */
  async initFunctionObjectArg(): Promise<void> {
    if (!this.pool) return;
    const query = `
            CREATE TABLE IF NOT EXISTS function_object_arg (
                arg_id SERIAL PRIMARY KEY,               
                function_call_id bigint NOT NULL,
                package_id VARCHAR(255) NOT NULL,
                module_name VARCHAR(255) NOT NULL,
                function_name VARCHAR(255) NOT NULL,
                param_index int NULL,
                parameter_type VARCHAR(255) NULL,
                category VARCHAR(20) NULL,
                is_mutable BOOLEAN NULL,
                updated_at TIMESTAMP NULL,
                FOREIGN KEY (function_call_id) REFERENCES function_call(function_call_id) ON DELETE CASCADE ON UPDATE NO ACTION
            );
        `;
    await this.pool.query(query);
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
    if (!this.pool) return pkg;
    const query = `
            INSERT INTO packages (
                package_id, package_name, version, digest, owner, modules, upgrade_cap_id, 
                environment, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING *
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

    const result = await this.pool.query(query, values);
    return result.rows[0];
  }

  /**
   * Get a package by ID
   * @param packageId Package ID
   * @returns The package or null if not found
   */
  async getPackage(packageId: string): Promise<Package | null> {
    if (!this.pool) return null;
    const result = await this.pool.query('SELECT * FROM packages WHERE package_id = $1', [
      packageId,
    ]);

    if (result.rows.length === 0) {
      return null;
    }

    const pkg = result.rows[0];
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
    if (!this.pool) return null;
    const result = await this.pool.query(
      'SELECT * FROM packages WHERE package_name = $1 ORDER BY created_at DESC LIMIT 1',
      [packageName],
    );

    if (result.rows.length === 0) {
      return null;
    }

    const pkg = result.rows[0];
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
  async getPackageByNameAndVersion(packageName: string, version: number): Promise<Package | null> {
    if (!this.pool) return null;
    const result = await this.pool.query(
      'SELECT * FROM packages WHERE package_name = $1 AND version = $2 ORDER BY created_at DESC LIMIT 1',
      [packageName, version],
    );

    if (result.rows.length === 0) {
      return null;
    }

    const pkg = result.rows[0];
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
   * Get package ID of a module by name and network
   * @param moduleName Module name
   * @param network Network name
   * @returns Package ID or null if not found
   */
  async getPackageIdOfModule(moduleName: string, network: string): Promise<string | null> {
    if (!this.pool) return null;
    const result = await this.pool.query(
      `SELECT p.package_id
             FROM packages p 
             JOIN modules m ON p.package_id = m.package_id 
             WHERE m.name = $1 AND p.environment = $2 
             ORDER BY p.created_at DESC LIMIT 1`,
      [moduleName, network],
    );

    return result.rows.length > 0 ? result.rows[0].package_id : null;
  }

  /**
   * Get all packages
   * @returns Array of packages
   */
  async getAllPackages(): Promise<Package[]> {
    if (!this.pool) return [];
    const result = await this.pool.query('SELECT * FROM packages');
    return result.rows.map((pkg) => ({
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
    if (!this.pool) return null;
    const pkg = await this.getPackage(packageId);
    if (!pkg) {
      return null;
    }

    const updateFields: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    Object.entries(updates).forEach(([key, value]) => {
      if (key !== 'package_id') {
        updateFields.push(`${key} = $${paramCount}`);
        values.push(value);
        paramCount++;
      }
    });

    if (updateFields.length === 0) {
      return pkg;
    }

    values.push(packageId);

    const query = `
            UPDATE packages 
            SET ${updateFields.join(', ')} 
            WHERE package_id = $${paramCount}
            RETURNING *
        `;

    await this.pool.query(query, values);
    return this.getPackage(packageId);
  }

  /**
   * Delete a package
   * @param packageId Package ID
   * @returns True if deleted, false if not found
   */
  async deletePackage(packageId: string): Promise<boolean> {
    if (!this.pool) return false;
    const result = await this.pool.query('DELETE FROM packages WHERE package_id = $1', [packageId]);

    return result.rowCount ? result.rowCount > 0 : false;
  }

  // Module CRUD operations

  /**
   * Create a new module
   * @param module Module data
   * @param normalized Normalized module data
   * @returns The created module
   */
  async createModule(module: Module, normalized: SuiMoveNormalizedModule): Promise<Module> {
    if (!this.pool) return module;
    const query = `
            INSERT INTO modules (name, package_id, version, abi)
            VALUES ($1, $2, $3, $4)
            RETURNING *
        `;

    const abi = {
      enums: normalized.enums,
      exposedFunctions: normalized.exposedFunctions,
      fileFormatVersion: normalized.fileFormatVersion,
      friends: normalized.friends,
      structs: normalized.structs,
    };

    const values = [module.name, module.packageId, module.version, JSON.stringify(abi, null, 2)];

    await this.pool.query(query, values);

    const createdModule = await this.getModule(module.name, module.packageId);
    if (!createdModule) {
      throw new Error('Failed to create module');
    }

    return createdModule;
  }

  /**
   * Get a module by name and package ID
   * @param name Module name
   * @param packageId Package ID
   * @returns The module with highest version or null if not found
   */
  async getModule(name: string, packageId: string): Promise<Module | null> {
    if (!this.pool) return null;
    const result = await this.pool.query(
      'SELECT * FROM modules WHERE name = $1 AND package_id = $2 ORDER BY version DESC, module_id DESC LIMIT 1',
      [name, packageId],
    );

    if (result.rows.length === 0) {
      return null;
    }

    const module = result.rows[0];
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
   * @returns Array of modules
   */
  async getModulesByPackage(packageId: string): Promise<Module[]> {
    if (!this.pool) return [];
    const query = `
            SELECT m1.* 
            FROM modules m1
            INNER JOIN (
            SELECT name, MAX(version) as max_version
            FROM modules
            WHERE package_id = $1
            GROUP BY name
            ) m2 ON m1.name = m2.name AND m1.version = m2.max_version
            WHERE m1.package_id = $2
            ORDER BY m1.name
        `;
    const result = await this.pool.query(query, [packageId, packageId]);

    return result.rows.map((module) => ({
      name: module.name,
      packageId: module.package_id,
      version: module.version,
      abi: typeof module.abi === 'string' ? JSON.parse(module.abi) : module.abi,
    }));
  }

  /**
   * Get all modules
   * @returns Array of modules
   */
  async getAllModules(): Promise<Module[]> {
    if (!this.pool) return [];
    const query = `
            SELECT m1.* 
            FROM modules m1
            INNER JOIN (
                SELECT name, package_id, MAX(version) as max_version
                FROM modules
                GROUP BY name, package_id
            ) m2 ON m1.name = m2.name AND m1.package_id = m2.package_id AND m1.version = m2.max_version
            ORDER BY m1.packageId, m1.name
        `;
    const result = await this.pool.query(query);
    return result.rows.map((module) => ({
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
    if (!this.pool) return null;
    const module = await this.getModule(name, packageId);
    if (!module) {
      return null;
    }

    const updateFields: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    Object.entries(updates).forEach(([key, value]) => {
      if (key !== 'name' && key !== 'package_id') {
        updateFields.push(`${key} = $${paramCount}`);
        values.push(value);
        paramCount++;
      }
    });

    if (updateFields.length === 0) {
      return module;
    }

    values.push(name, packageId);

    const query = `
            UPDATE modules 
            SET ${updateFields.join(', ')} 
            WHERE name = $${paramCount} AND package_id = $${paramCount + 1}
            RETURNING *
        `;

    await this.pool.query(query, values);
    return this.getModule(updates.name || name, packageId);
  }

  /**
   * Delete a module
   * @param name Module name
   * @param packageId Package ID
   * @returns True if deleted, false if not found
   */
  async deleteModule(name: string, packageId: string): Promise<boolean> {
    if (!this.pool) return false;
    const result = await this.pool.query(
      'DELETE FROM modules WHERE name = $1 AND package_id = $2',
      [name, packageId],
    );

    return result.rowCount ? result.rowCount > 0 : false;
  }

  // Function Call CRUD operations

  /**
   * Create a new function call
   * @param functionCall Function call data
   * @returns The created function call
   */
  async createFunctionCall(functionCall: FunctionCall): Promise<FunctionCall> {
    if (!this.pool) return functionCall;
    const query = `
            INSERT INTO function_call (
                package_id, version, module_name, function_name, is_entry, 
                type_parameters, created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING *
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

    const result = await this.pool.query(query, values);
    const createdFunctionCall = await this.getFunctionCall(result.rows[0].function_call_id);
    if (!createdFunctionCall) {
      throw new Error('Failed to create function call');
    }
    return createdFunctionCall;
  }

  /**
   * Get a function call by ID
   * @param functionCallId Function call ID
   * @returns The function call or null if not found
   */
  async getFunctionCall(functionCallId: string): Promise<FunctionCall | null> {
    if (!this.pool) return null;
    const result = await this.pool.query(
      'SELECT * FROM function_call WHERE function_call_id = $1',
      [functionCallId],
    );

    if (result.rows.length === 0) {
      return null;
    }

    const functionCall = result.rows[0];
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
    if (!this.pool) return [];
    const result = await this.pool.query('SELECT * FROM function_call');
    return result.rows.map((functionCall) => ({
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
    if (!this.pool) return null;
    const functionCall = await this.getFunctionCall(functionCallId);
    if (!functionCall) {
      return null;
    }

    const updateFields: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    Object.entries(updates).forEach(([key, value]) => {
      if (key !== 'function_call_id') {
        updateFields.push(`${key} = $${paramCount}`);
        values.push(value);
        paramCount++;
      }
    });

    if (updateFields.length === 0) {
      return functionCall;
    }

    values.push(functionCallId);

    const query = `
            UPDATE function_call 
            SET ${updateFields.join(', ')} 
            WHERE function_call_id = $${paramCount}
            RETURNING *
        `;

    await this.pool.query(query, values);
    return this.getFunctionCall(functionCallId);
  }

  /**
   * Delete a function call
   * @param functionCallId Function call ID
   * @returns True if deleted, false if not found
   */
  async deleteFunctionCall(functionCallId: string): Promise<boolean> {
    if (!this.pool) return false;
    const result = await this.pool.query('DELETE FROM function_call WHERE function_call_id = $1', [
      functionCallId,
    ]);

    return result.rowCount ? result.rowCount > 0 : false;
  }

  // Function Object Arg CRUD operations

  /**
   * Create a new function object argument
   * @param functionObjectArg Function object argument data
   * @returns The created function object argument
   */
  async createFunctionObjectArg(functionObjectArg: FunctionObjectArg): Promise<FunctionObjectArg> {
    if (!this.pool) return functionObjectArg;
    const query = `
            INSERT INTO function_object_arg (
                function_call_id, package_id, module_name, function_name, param_index,
                parameter_type, category,
                is_mutable, version, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            RETURNING *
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

    const result = await this.pool.query(query, values);
    return result.rows[0];
  }

  /**
   * Get a function object argument by ID
   * @param argId Argument ID
   * @returns The function object argument or null if not found
   */
  async getFunctionObjectArg(argId: string): Promise<FunctionObjectArg | null> {
    if (!this.pool) return null;
    const result = await this.pool.query('SELECT * FROM function_object_arg WHERE arg_id = $1', [
      argId,
    ]);

    if (result.rows.length === 0) {
      return null;
    }

    return {
      argId: result.rows[0].arg_id,
      functionCallId: result.rows[0].function_call_id,
      packageId: result.rows[0].package_id,
      moduleName: result.rows[0].module_name,
      functionName: result.rows[0].function_name,
      index: result.rows[0].param_index,
      parameterType: result.rows[0].parameter_type,
      category: result.rows[0].category,
      isMutable: result.rows[0].is_mutable,
      version: result.rows[0].version,
      updatedAt: result.rows[0].updated_at,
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
    typeArgs?: string,
  ): Promise<Array<{ index: number; type: string; value: string[] }>> {
    if (!this.pool) return [];
    // Query 1: Get function arguments ordered by param_index
    const result = await this.pool.query(
      'SELECT * FROM function_object_arg WHERE package_id = $1 AND module_name = $2 AND function_name = $3 ORDER BY param_index',
      [packageId, moduleName, functionName],
    );

    const functionArgs = result.rows.map((row) => ({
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

      if (arg.parameterType.includes('[object Object]') && typeArgs !== '') {
        arg.parameterType = arg.parameterType.replace('[object Object]', typeArgs);
      }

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
          const objectResult = await this.pool.query(
            'SELECT DISTINCT ON (object_id) * FROM indexer_objects WHERE parameter_type = $1 ORDER BY object_id, created_at DESC',
            [arg.parameterType],
          );

          if (objectResult.rows.length > 0) {
            const objectData = objectResult.rows[0];
            if (objectData.owner_type === 'Shared') {
              objectResult.rows.forEach((row) => {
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
    if (!this.pool) return [];
    const result = await this.pool.query(
      'SELECT * FROM function_object_arg WHERE function_call_id = $1',
      [functionCallId],
    );

    return result.rows.map((arg) => ({
      argId: arg.arg_id,
      functionCallId: arg.function_call_id,
      packageId: arg.package_id,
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
    if (!this.pool) return [];
    const result = await this.pool.query('SELECT * FROM function_object_arg');
    return result.rows.map((arg) => ({
      argId: arg.arg_id,
      functionCallId: arg.function_call_id,
      packageId: arg.package_id,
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
    if (!this.pool) return null;
    const functionObjectArg = await this.getFunctionObjectArg(argId);
    if (!functionObjectArg) {
      return null;
    }

    const updateFields: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    Object.entries(updates).forEach(([key, value]) => {
      if (key !== 'arg_id') {
        updateFields.push(`${key} = $${paramCount}`);
        values.push(value);
        paramCount++;
      }
    });

    if (updateFields.length === 0) {
      return functionObjectArg;
    }

    values.push(argId);

    const query = `
            UPDATE function_object_arg 
            SET ${updateFields.join(', ')} 
            WHERE arg_id = $${paramCount}
            RETURNING *
        `;

    const result = await this.pool.query(query, values);
    return {
      argId: result.rows[0].arg_id,
      functionCallId: result.rows[0].function_call_id,
      packageId: result.rows[0].package_id,
      moduleName: result.rows[0].module_name,
      functionName: result.rows[0].function_name,
      index: result.rows[0].param_index,
      parameterType: result.rows[0].parameter_type,
      category: result.rows[0].category,
      isMutable: result.rows[0].is_mutable,
      version: result.rows[0].version,
      updatedAt: result.rows[0].updated_at,
    };
  }

  /**
   * Delete a function object argument
   * @param argId Argument ID
   * @returns True if deleted, false if not found
   */
  async deleteFunctionObjectArg(argId: string): Promise<boolean> {
    if (!this.pool) return false;
    const result = await this.pool.query('DELETE FROM function_object_arg WHERE arg_id = $1', [
      argId,
    ]);

    return result.rowCount ? result.rowCount > 0 : false;
  }

  // Object CRUD operations

  /**
   * Insert an object
   * @param object Object data
   * @returns The inserted object
   */
  async insertObject(object: SuiObject, digest: string): Promise<void> {
    if (!this.pool) return;
    const query = `
            INSERT INTO indexer_objects (object_id, version, digest, owner_type, owner_address, tx_digest, object_type, parameter_type, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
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

    const result = await this.pool.query(query, values);
    return result.rows[0];
  }
}
