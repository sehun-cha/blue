import { PostgreSQLClient } from '../db/postgresql';
import { DbConfig, loadConfig } from '../config/config';

/**
 * SSH Tunnel PostgreSQL connection example
 *
 * This example demonstrates how to connect to a PostgreSQL database
 * through an SSH tunnel for enhanced security.
 *
 * Prerequisites:
 * 1. SSH server accessible
 * 2. PostgreSQL server running on the remote machine
 * 3. SSH key pair set up
 * 4. Database user with proper permissions
 *
 * Setup instructions:
 * - Generate SSH key: ssh-keygen -t rsa -b 4096 -f ~/.ssh/blue_db_key
 * - Add to remote server: ssh-copy-id -i ~/.ssh/blue_db_key.pub user@remote-server.com
 * - Test SSH connection: ssh -i ~/.ssh/blue_db_key user@remote-server.com
 * - Set up environment variables or modify the config below
 *
 * Environment variables (recommended):
 * export SSH_HOST=your-database-server.com
 * export SSH_USER=your-ssh-username
 * export SSH_PORT=22
 * export SSH_KEY=~/.ssh/blue_db_key
 * export DB_TYPE=postgresql
 * export DB_HOST=localhost
 * export DB_PORT=5432
 * export DB_USER=db_user
 * export DB_PASSWORD=db_password
 * export DB_NAME=database_name
 */
async function main() {
  try {
    // Database configuration with SSH tunneling
    const config = await loadConfig('../../configs/config_prod_postgresql.yaml');
    if (!config.db) {
      throw new Error('Database configuration not found');
    }
    const dbConfig = config.db;

    console.log('🔐 Connecting to PostgreSQL through SSH tunnel...');
    console.log(`   SSH: ${dbConfig.sshUser}@${dbConfig.sshHost}:${dbConfig.sshPort}`);
    console.log(`   Database: ${dbConfig.user}@${dbConfig.host}:${dbConfig.port}/${dbConfig.name}`);
    console.log(`   SSH Key: ${dbConfig.sshKey}`);
    console.log('   - This may take a few seconds while establishing the SSH tunnel...');

    const client = await PostgreSQLClient.create(dbConfig);

    // Test connection
    console.log('\n✅ Connection successful!');
    console.log('   - SSH tunnel established and verified');
    console.log('   - Database connection active');

    // Example: Get all packages
    const packages = await client.getAllPackages();
    console.log(`   - Found ${packages.length} packages in database`);

    // Example: Get all modules
    const modules = await client.getAllModules();
    console.log(`   - Found ${modules.length} modules in database`);

    // Close connection
    await client.close();
    console.log('\n🔒 Connection closed');
  } catch (error) {
    console.error('❌ Connection failed:', error);

    // Provide helpful error messages
    if (error instanceof Error) {
      if (error.message.includes('ENOENT')) {
        console.error('\n💡 SSH Key not found. Please check:');
        console.error('   - SSH key path is correct');
        console.error('   - SSH key file exists and has correct permissions (600)');
        console.error('   - Run: chmod 600 ~/.ssh/blue_db_key');
      } else if (error.message.includes('ECONNREFUSED')) {
        console.error('\n💡 Connection refused. Please check:');
        console.error('   - SSH server is running and accessible');
        console.error('   - SSH host and port are correct');
        console.error('   - Firewall allows SSH connections');
      } else if (error.message.includes('Authentication')) {
        console.error('\n💡 Authentication failed. Please check:');
        console.error('   - SSH username is correct');
        console.error('   - SSH key is added to remote server');
        console.error('   - Run: ssh-copy-id -i ~/.ssh/blue_db_key.pub user@remote-server.com');
      }
    }

    process.exit(1);
  }
}

// Run the example
if (require.main === module) {
  main();
}

export { main as sshTunnelExample };
