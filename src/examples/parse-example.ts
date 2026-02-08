import * as path from 'path';
import { parseMovePackage } from '../utils/parse';

/**
 * Example demonstrating how to use the parseMovePackage utility
 * to analyze Move packages in the codebase
 */
async function main() {
  try {
    console.log('====== Move Package Parser Example ======');

    // Get the absolute path to the Move package directories
    const counterPackagePath = path.resolve(__dirname, '../../src/move/counter');
    const voxPackagePath = path.resolve(__dirname, '../../src/move/vox');

    // Parse the counter package
    console.log('\nParsing Counter Package:');
    try {
      const counterPackage = parseMovePackage(counterPackagePath);
      console.log(`Package Name: ${counterPackage.packageName}`);
      console.log('Module Names:');
      counterPackage.moduleNames.forEach((moduleName) => {
        console.log(`  - ${moduleName}`);
      });
    } catch (error: any) {
      console.error(`Error parsing counter package: ${error.message}`);
    }

    // Parse the vox package
    console.log('\nParsing Vox Package:');
    try {
      const voxPackage = parseMovePackage(voxPackagePath);
      console.log(`Package Name: ${voxPackage.packageName}`);
      console.log('Module Names:');
      voxPackage.moduleNames.forEach((moduleName) => {
        console.log(`  - ${moduleName}`);
      });
    } catch (error: any) {
      console.error(`Error parsing vox package: ${error.message}`);
    }

    // Example with invalid path
    console.log('\nTesting with Invalid Path:');
    try {
      const invalidPackage = parseMovePackage(path.resolve(__dirname, '../nonexistent'));
      console.log(invalidPackage); // This should not execute
    } catch (error: any) {
      console.error(`Expected error: ${error.message}`);
    }

    console.log('\nExample complete!');
  } catch (error: any) {
    console.error(`Unexpected error: ${error}`);
  }
}

// Execute the example
main().catch(console.error);
