import fs from 'fs';
import path from 'path';
import { Transaction } from '@mysten/sui/transactions';

/**
 * Saves a Sui Transaction object to a JSON file
 *
 * @param tx - The Sui Transaction object to save
 * @param filePath - Path where the file should be saved (can be relative or absolute)
 * @returns The absolute path to the saved file
 */
export async function saveTransactionToFile(tx: Transaction, filePath: string): Promise<string> {
  try {
    // Ensure the directory exists
    const directory = path.dirname(filePath);
    if (!fs.existsSync(directory)) {
      fs.mkdirSync(directory, { recursive: true });
    }

    const serializedTx = await tx.serialize();

    // Write to file
    fs.writeFileSync(
      filePath,
      JSON.stringify({ data: tx.getData(), serialized: serializedTx.toString() }, null, 2),
      'utf8',
    );

    // Return the absolute path
    return path.resolve(filePath);
  } catch (error) {
    throw new Error(`Failed to save transaction to file: ${(error as Error).message}`);
  }
}

/**
 * Saves a Sui Transaction object to a JSON file
 *
 * @param tx - The Sui Transaction object to save
 * @param filePath - Path where the file should be saved (can be relative or absolute)
 * @returns The absolute path to the saved file
 */
export async function saveTransactionWithSignatureToFile(
  tx: Transaction,
  signature: string,
  filePath: string,
): Promise<string> {
  try {
    // Ensure the directory exists
    const directory = path.dirname(filePath);
    if (!fs.existsSync(directory)) {
      fs.mkdirSync(directory, { recursive: true });
    }

    const serializedTx = await tx.serialize();

    // Write to file
    fs.writeFileSync(
      filePath,
      JSON.stringify(
        { data: tx.getData(), signature: signature, serialized: serializedTx.toString() },
        null,
        2,
      ),
      'utf8',
    );

    // Return the absolute path
    return path.resolve(filePath);
  } catch (error) {
    throw new Error(`Failed to save transaction to file: ${(error as Error).message}`);
  }
}

/**
 * Loads a Sui Transaction object from a JSON file
 *
 * @param filePath - Path to the file containing the saved transaction
 * @returns The restored Sui Transaction object
 */
export function loadTransactionFromFile(filePath: string): Transaction {
  try {
    // Read the file
    const fileContent = fs.readFileSync(filePath, 'utf8');

    // Parse the JSON
    const data = JSON.parse(fileContent);

    // Deserialize the transaction
    const tx = Transaction.from(data.serialized);

    return tx;
  } catch (error) {
    throw new Error(`Failed to load transaction from file: ${(error as Error).message}`);
  }
}

/**
 * Loads a Sui Transaction object from a JSON file
 *
 * @param filePath - Path to the file containing the saved transaction
 * @returns The restored Sui Transaction object
 */
export function loadTransactionWithSignatureFromFile(filePath: string): {
  tx: Transaction;
  signature: string;
} {
  try {
    // Read the file
    const fileContent = fs.readFileSync(filePath, 'utf8');

    // Parse the JSON
    const data = JSON.parse(fileContent);

    // Deserialize the transaction
    const tx = Transaction.from(data.serialized);

    return { tx: tx, signature: data.signature };
  } catch (error) {
    throw new Error(`Failed to load transaction from file: ${(error as Error).message}`);
  }
}

export function loadFiles(filePath: string): string[] {
  const paths = fs.readdirSync(filePath);
  const files = paths.map((file) => path.join(filePath, file));
  files.forEach((file, index) => {
    console.log(`  - ${index} : ${file}`);
  });
  return files;
}
