import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { Secp256k1Keypair } from '@mysten/sui/keypairs/secp256k1';
import { Secp256r1Keypair } from '@mysten/sui/keypairs/secp256r1';
import { split, combine } from 'shamirs-secret-sharing-ts';
import { promptInput, promptPasswordHidden } from '../utils/prompt';
import { KEYSTORE_PATH } from '../commands/console/const';
export type KeypairScheme = 'ed25519' | 'secp256k1' | 'secp256r1';
export type KeypairType = Ed25519Keypair | Secp256k1Keypair | Secp256r1Keypair;

export interface KeystoreData {
  scheme: KeypairScheme;
  encrypted: string;
  iv: string;
  shared: number;
  threshold?: number;
  index?: number;
  address?: string; // Added to store the Sui address
}

// Interface for Shamir's Secret Sharing shares
interface Share {
  index: number;
  share: string;
}

/**
 * Generates a keystore and optionally splits it using Shamir's Secret Sharing
 * @param scheme - The keypair scheme ('ed25519', 'secp256k1', 'secp256r1')
 * @returns Path to the generated keystore file(s)
 */
export async function genKey(
  scheme: string,
  importKey?: boolean,
  rl?: any,
): Promise<{ paths: string[]; shared: number; threshold?: number }> {
  // Prompt for shared count
  let shared: number;
  while (true) {
    const sharedInput = await promptInput(
      'Enter number of shared keys (1 for single key, 3+ odd number for shared keys): ',
      rl,
    );
    shared = parseInt(sharedInput) || 1;

    // Validate shared input
    if (isNaN(shared) || shared < 1) {
      console.log('Shared count must be at least 1. Please try again.');
      continue;
    }

    if (shared > 1 && shared % 2 === 0) {
      console.log('Shared count must be odd when greater than 1. Please try again.');
      continue;
    }

    break;
  }

  // Prompt for threshold if shared > 1
  let threshold: number = 1;
  if (shared > 1) {
    const minThreshold = Math.floor(shared / 2) + 1;
    while (true) {
      const thresholdInput =
        (await promptInput(
          `Enter threshold (min(default): ${minThreshold}, max: ${shared}): `,
          rl,
        )) || `${minThreshold}`;
      threshold = parseInt(thresholdInput);

      // Validate threshold
      if (isNaN(threshold) || threshold < minThreshold || threshold > shared) {
        console.log(`Threshold must be between ${minThreshold} and ${shared}. Please try again.`);
        continue;
      }

      break;
    }
  }

  // Prompt for output path
  const outputPath =
    (await promptInput(
      `Enter output directory path (default: ${KEYSTORE_PATH}/${scheme}): `,
      rl,
    )) || `${KEYSTORE_PATH}/${scheme}`;
  console.log('');

  if (!fs.existsSync(outputPath)) {
    fs.mkdirSync(outputPath, { recursive: true });
  }

  // Generate keypair based on scheme
  let keypair: KeypairType;
  let secretKey = importKey ? await promptPasswordHidden('Enter your secret key: ') : '';

  switch (scheme) {
    case 'ed25519':
      keypair = importKey ? Ed25519Keypair.fromSecretKey(secretKey) : new Ed25519Keypair();
      break;
    case 'secp256k1':
      keypair = importKey ? Secp256k1Keypair.fromSecretKey(secretKey) : new Secp256k1Keypair();
      break;
    case 'secp256r1':
      keypair = importKey ? Secp256r1Keypair.fromSecretKey(secretKey) : new Secp256r1Keypair();
      break;
    default:
      throw new Error(`Invalid scheme: ${scheme}`);
  }

  const address = keypair.toSuiAddress();
  secretKey = keypair.getSecretKey();

  let decryptedKeyPair: KeypairType;
  let keyStorePaths: string[] = [];

  // Single key case
  if (shared === 1) {
    // Prompt for output file path
    let fileName =
      (await promptInput(
        `Enter filename for the keystore (default: ${address}_keystore.json): `,
        rl,
      )) || `${address}_keystore.json`;
    if (!fileName.includes('.json')) {
      fileName = fileName + '.json';
    }
    const keystorePath = path.join(outputPath, fileName.trim());

    // Prompt for password
    let password = '';
    let confirmPassword = '';

    while (true) {
      password = await promptPasswordHidden('Enter password to encrypt your keystore: ');
      confirmPassword = await promptPasswordHidden('Confirm password: ');

      if (checkPassword(password, confirmPassword)) {
        break;
      }
    }

    const { encrypted, iv } = encryptPrivateKey(secretKey, password);

    const keystoreData: KeystoreData = {
      scheme,
      encrypted,
      iv,
      shared: 1,
      address,
    };

    fs.writeFileSync(keystorePath, JSON.stringify(keystoreData, null, 2));

    // check
    const decrypted = decryptPrivateKey(encrypted, iv, password);
    decryptedKeyPair = createKeypairFromPrivateKey(scheme, decrypted);
    keyStorePaths.push(keystorePath);
  }
  // Shared key case using Shamir's Secret Sharing
  else {
    const secretBuffer = Buffer.from(secretKey);
    const shares = await split(secretBuffer, { shares: shared, threshold: threshold });
    const sharedKeyPaths: string[] = [];
    const shareEncryptions: { encrypted: string; iv: string; password: string }[] = [];
    const shareDecyptions: string[] = [];

    const _shares = convertSharesToStrings(shares);

    // Process each share with its own password
    for (let i = 0; i < _shares.length; i++) {
      console.log(`\n🔑  Setting up share ${i + 1} of ${_shares.length}:`);

      // Prompt for each share file path
      const defaultName = `${address}_shared_${i + 1}.json`;
      const fileName = await promptInput(
        `   - Enter filename for share ${i + 1} (default: ${defaultName}): `,
        rl,
      );
      const sharePath = path.join(outputPath, fileName.trim() || defaultName);

      let sharePassword = '';
      let confirmSharePassword = '';

      while (true) {
        sharePassword = await promptPasswordHidden(`   - Enter password for share ${i + 1}: `);
        confirmSharePassword = await promptPasswordHidden(
          `   - Confirm password for share ${i + 1}: `,
        );

        if (checkPassword(sharePassword, confirmSharePassword)) {
          break;
        }
      }

      try {
        const { encrypted, iv, decryptedShare } = encryptAndValidateShare(
          _shares[i],
          sharePassword,
        );

        const shareData: KeystoreData = {
          scheme,
          encrypted,
          iv,
          shared,
          threshold: threshold,
          index: i + 1, // Store the index directly in the share file
          address, // Include address for reference
        };

        fs.writeFileSync(sharePath, JSON.stringify(shareData, null, 2));
        sharedKeyPaths.push(sharePath);
        shareEncryptions.push({ encrypted, iv, password: sharePassword });
        shareDecyptions.push(decryptedShare);
      } catch (error) {
        console.error(`Error processing share ${i + 1}: ${error}`);
        return { paths: [], shared: 1, threshold: 1 };
      }
    }

    const reconstructedBuffers = processSharesForReconstruction(shareDecyptions, threshold);
    const reconstructedSecret = await reconstructSecret(reconstructedBuffers);

    decryptedKeyPair = createKeypairFromPrivateKey(scheme, reconstructedSecret);
    keyStorePaths = sharedKeyPaths;
  }

  console.log('🔄  Check generated keypair and decrypted keypair');
  console.log('  - created address : ', keypair.toSuiAddress());
  console.log('  - decrypted address : ', decryptedKeyPair.toSuiAddress());

  if (keypair.toSuiAddress() !== decryptedKeyPair.toSuiAddress()) {
    console.error('❌ WARNING: Generated keypair and decrypted keypair addresses do not match!\n');
    return { paths: [], shared: 1, threshold: 1 };
  } else {
    console.log('✅  Generated keypair and decrypted keypair addresses match!\n');
  }

  return { paths: keyStorePaths, shared: shared, threshold: threshold };
}

export async function importPrivateKey(
  scheme: KeypairScheme,
  rl?: any,
): Promise<{ paths: string[]; shared: number; threshold?: number }> {
  const privateKey = await promptPasswordHidden('Enter your private key: ', rl);
  const keypair = createKeypairFromPrivateKey(scheme, privateKey);

  return importPrivateKeyDirectly(keypair, rl);
}

/**
 * Imports a keystore file and returns the appropriate keypair
 * @returns The imported keypair
 */
export async function importKeystore(
  address: string,
  threshold: number = 1,
  rl?: any,
): Promise<KeypairType> {
  let keystoreData: KeystoreData = {
    scheme: 'ed25519',
    encrypted: '',
    iv: '',
    shared: 0,
    threshold: 0,
    index: 0,
    address: '',
  };

  let privateKeyHex: string;

  // Single keystore case (threshold = 1)
  if (threshold == 1) {
    console.log(`\n🚀  Importing single keystore file\n`);
    const defaultPath = `${KEYSTORE_PATH}/ed25519/${address}_keystore.json`;
    const keystorePath =
      (await promptInput(
        `Enter the path to the keystore file path (default: ${defaultPath}): `,
        rl,
      )) || defaultPath;

    if (!fs.existsSync(keystorePath)) {
      throw new Error(`File not found: ${keystorePath}`);
    }

    keystoreData = JSON.parse(fs.readFileSync(keystorePath, 'utf8'));
    console.log(`Keystore file contains address: ${keystoreData.address || '(not specified)'}`);

    try {
      const password = await promptPasswordHidden('Enter password to decrypt your keystore: ', rl);
      privateKeyHex = decryptPrivateKey(keystoreData.encrypted, keystoreData.iv, password);
    } catch (error) {
      throw new Error(`Failed to decrypt keystore: ${error}`);
    }
  } else {
    // Shared keystore case
    console.log(`\n🚀  Importing shared keystore file\n`);

    // Collect all shares
    const shares: Share[] = [];
    const decryptedShares: string[] = [];

    for (let i = 0; i < threshold; i++) {
      console.log(`\n🔎  Collecting share ${i + 1} of ${threshold}:`);
      const sharePath = await promptInput(` - Enter path for share file ${i + 1}: `, rl);

      if (!fs.existsSync(sharePath)) {
        throw new Error(`File not found: ${sharePath}`);
      }

      const shareData = JSON.parse(fs.readFileSync(sharePath, 'utf8'));

      if (shareData.index === undefined) {
        throw new Error(`File ${sharePath} is not a valid share file`);
      }

      if (i === 0) {
        keystoreData = shareData;
        console.log(
          `First share file contains address: ${keystoreData.address || '(not specified)'}`,
        );
      }

      // Decrypt the share
      const password = await promptPasswordHidden(
        ` - Enter password for share ${shareData.index}: `,
        rl,
      );
      const decryptedShare = decryptPrivateKey(shareData.encrypted, shareData.iv, password);

      shares.push({
        index: shareData.index,
        share: decryptedShare,
      });

      // 복호화된 공유키 저장
      decryptedShares.push(decryptedShare);

      console.log(`\n✅  Share ${i + 1} of ${threshold} collected.\n`);
    }

    // Ensure we have enough unique shares
    const uniqueIndices = new Set(shares.map((s) => s.index));
    if (uniqueIndices.size < threshold) {
      throw new Error(
        `Need ${threshold} unique shares, but got only ${uniqueIndices.size} unique shares`,
      );
    }

    const reconstructedBuffers = processSharesForReconstruction(decryptedShares, threshold);

    // Reconstruct the secret using the threshold number of shares
    privateKeyHex = await reconstructSecret(reconstructedBuffers);
  }

  // Create and return the keypair
  const keypair = createKeypairFromPrivateKey(keystoreData.scheme, privateKeyHex);
  const generatedAddress = keypair.toSuiAddress();

  if (
    (keystoreData.address && keystoreData.address !== generatedAddress) ||
    (address && address !== generatedAddress)
  ) {
    console.warn(`\n⚠️  WARNING: Address mismatch!`);
    console.warn(`⚠️  Keystore address: ${keystoreData.address}`);
    console.warn(`⚠️  Imported address: ${address}`);
    console.warn(`This indicates an issue with key serialization/deserialization.`);
  } else if (keystoreData.address) {
    console.log(`\n🎉  KeyPair imported successfully: ${generatedAddress}\n`);
    console.log(`✅  Address verified: Keystore address matches generated address.`);
  }

  return keypair;
}

/**
 * Encrypts a private key using AES-256-GCM
 * @param privateKey - Private key as a hex string
 * @param password - Password for encryption
 * @returns Object containing the encrypted data and initialization vector
 */
function encryptPrivateKey(
  privateKey: string,
  password: string,
): { encrypted: string; iv: string } {
  // Generate a salt and derive a key from the password
  const salt = crypto.randomBytes(16);
  const key = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256');

  // Generate an initialization vector
  const iv = crypto.randomBytes(16);

  // Create cipher and encrypt
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

  // Encrypt the private key
  let encrypted = cipher.update(privateKey, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  // Get the auth tag and append it to the encrypted data
  const authTag = cipher.getAuthTag();

  // Combine the salt, encrypted data, and auth tag
  const encryptedData = Buffer.concat([salt, Buffer.from(encrypted, 'hex'), authTag]).toString(
    'base64',
  );

  return {
    encrypted: encryptedData,
    iv: iv.toString('base64'),
  };
}

/**
 * Decrypts an encrypted private key
 * @param encryptedData - Base64-encoded encrypted data
 * @param iv - Base64-encoded initialization vector
 * @param password - Password for decryption
 * @returns Decrypted private key as a hex string
 */
export function decryptPrivateKey(encryptedData: string, iv: string, password: string): string {
  try {
    // Decode the encrypted data
    const encryptedBuffer = Buffer.from(encryptedData, 'base64');

    // Extract salt, encrypted data, and auth tag
    const salt = encryptedBuffer.subarray(0, 16);
    const authTag = encryptedBuffer.subarray(encryptedBuffer.length - 16);
    const encrypted = encryptedBuffer.subarray(16, encryptedBuffer.length - 16).toString('hex');

    // Derive the key from the password
    const key = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256');

    // Create decipher
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
    decipher.setAuthTag(authTag);

    // Decrypt
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  } catch (error) {
    throw new Error(`Decryption failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Reconstructs a secret from Shamir's Secret Sharing shares
 * @param shares - Array of shares
 * @param threshold - Minimum number of shares needed to reconstruct the secret
 * @returns Reconstructed secret as a hex string
 */
export async function reconstructSecret(shares: Buffer[]): Promise<string> {
  const reconstructedSecret = await combine(shares);
  const reconstructedSecretKey = Buffer.from(reconstructedSecret).toString();
  return reconstructedSecretKey;
}

/**
 * Creates a keypair from a private key
 * @param scheme - The keypair scheme
 * @param privateKeyHex - Private key as a hex string
 * @returns The created keypair
 */
export function createKeypairFromPrivateKey(
  scheme: KeypairScheme,
  privateKeyHex: string,
): KeypairType {
  switch (scheme) {
    case 'ed25519':
      return Ed25519Keypair.fromSecretKey(privateKeyHex);
    case 'secp256k1':
      return Secp256k1Keypair.fromSecretKey(privateKeyHex);
    case 'secp256r1':
      return Secp256r1Keypair.fromSecretKey(privateKeyHex);
    default:
      console.error(`Unsupported key scheme: ${scheme}`);
      throw new Error(`Unsupported key scheme: ${scheme}`);
  }
}

export async function encryptSSS(address: string, threshold: number, rl?: any): Promise<string> {
  let keyPair = await importKeystore(address, threshold, rl);
  const secretKey = keyPair.getSecretKey();

  let password = '';
  let confirmPassword = '';

  while (true) {
    password = await promptPasswordHidden('Enter password to encrypt your keystore: ');
    confirmPassword = await promptPasswordHidden('Confirm password: ');

    if (checkPassword(password, confirmPassword)) {
      break;
    }
  }

  const { encrypted, iv } = encryptPrivateKey(secretKey, password);
  const scheme = keyPair.getKeyScheme() as string;

  const keystoreData: KeystoreData = {
    scheme: scheme.toLowerCase() as KeypairScheme,
    encrypted,
    iv,
    shared: 1,
    address,
  };

  return JSON.stringify(keystoreData);
}

export async function changePassword(address: string, threshold: number, rl?: any) {
  let keyPair = await importKeystore(address, threshold, rl);

  importPrivateKeyDirectly(keyPair, rl);
}

export async function importPrivateKeyDirectly(
  keyPair: KeypairType,
  rl?: any,
): Promise<{ paths: string[]; shared: number; threshold?: number }> {
  const address = keyPair.toSuiAddress();
  const scheme = keyPair.getKeyScheme().toLowerCase() as KeypairScheme;

  // Prompt for shared count
  let shared: number;
  while (true) {
    const sharedInput = await promptInput(
      'Enter number of shared keys (1 for single key, 3+ odd number for shared keys): ',
      rl,
    );
    shared = parseInt(sharedInput) || 1;

    // Validate shared input
    if (isNaN(shared) || shared < 1) {
      console.log('Shared count must be at least 1. Please try again.');
      continue;
    }

    if (shared > 1 && shared % 2 === 0) {
      console.log('Shared count must be odd when greater than 1. Please try again.');
      continue;
    }

    break;
  }

  // Prompt for threshold if shared > 1
  let threshold: number = 1;
  if (shared > 1) {
    const minThreshold = Math.floor(shared / 2) + 1;
    while (true) {
      const thresholdInput =
        (await promptInput(
          `Enter threshold (min(default): ${minThreshold}, max: ${shared}): `,
          rl,
        )) || `${minThreshold}`;
      threshold = parseInt(thresholdInput);

      // Validate threshold
      if (isNaN(threshold) || threshold < minThreshold || threshold > shared) {
        console.log(`Threshold must be between ${minThreshold} and ${shared}. Please try again.`);
        continue;
      }

      break;
    }
  }

  // Prompt for output path
  const outputPath =
    (await promptInput(
      `Enter output directory path (default: ${KEYSTORE_PATH}/${scheme}): `,
      rl,
    )) || `${KEYSTORE_PATH}/${scheme}`;
  console.log('');

  if (!fs.existsSync(outputPath)) {
    fs.mkdirSync(outputPath, { recursive: true });
  }

  const secretKey = keyPair.getSecretKey();

  let decryptedKeyPair: KeypairType;
  let keyStorePaths: string[] = [];

  // Single key case
  if (shared === 1) {
    // Prompt for output file path
    let fileName =
      (await promptInput(
        `Enter filename for the keystore (default: ${address}_keystore.json): `,
        rl,
      )) || `${address}_keystore.json`;
    if (!fileName.includes('.json')) {
      fileName = fileName + '.json';
    }
    const keystorePath = path.join(outputPath, fileName.trim());

    // Prompt for password
    let password = '';
    let confirmPassword = '';

    while (true) {
      password = await promptPasswordHidden('Enter password to encrypt your keystore: ');
      confirmPassword = await promptPasswordHidden('Confirm password: ');

      if (checkPassword(password, confirmPassword)) {
        break;
      }
    }

    const { encrypted, iv } = encryptPrivateKey(secretKey, password);

    const keystoreData: KeystoreData = {
      scheme,
      encrypted,
      iv,
      shared: 1,
      address,
    };

    fs.writeFileSync(keystorePath, JSON.stringify(keystoreData, null, 2));

    // check
    const decrypted = decryptPrivateKey(encrypted, iv, password);
    decryptedKeyPair = createKeypairFromPrivateKey(scheme, decrypted);
    keyStorePaths.push(keystorePath);
  }
  // Shared key case using Shamir's Secret Sharing
  else {
    const secretBuffer = Buffer.from(secretKey);
    const shares = await split(secretBuffer, { shares: shared, threshold: threshold });
    const sharedKeyPaths: string[] = [];
    const shareEncryptions: { encrypted: string; iv: string; password: string }[] = [];
    const shareDecyptions: string[] = [];

    const _shares = convertSharesToStrings(shares);

    // Process each share with its own password
    for (let i = 0; i < _shares.length; i++) {
      console.log(`\n🔑  Setting up share ${i + 1} of ${_shares.length}:`);

      // Prompt for each share file path
      const defaultName = `${address}_shared_${i + 1}.json`;
      const fileName = await promptInput(
        `   - Enter filename for share ${i + 1} (default: ${defaultName}): `,
        rl,
      );
      const sharePath = path.join(outputPath, fileName.trim() || defaultName);

      let sharePassword = '';
      let confirmSharePassword = '';

      while (true) {
        sharePassword = await promptPasswordHidden(`   - Enter password for share ${i + 1}: `);
        confirmSharePassword = await promptPasswordHidden(
          `   - Confirm password for share ${i + 1}: `,
        );

        if (checkPassword(sharePassword, confirmSharePassword)) {
          break;
        }
      }

      try {
        const { encrypted, iv, decryptedShare } = encryptAndValidateShare(
          _shares[i],
          sharePassword,
        );

        const shareData: KeystoreData = {
          scheme,
          encrypted,
          iv,
          shared,
          threshold: threshold,
          index: i + 1, // Store the index directly in the share file
          address, // Include address for reference
        };

        fs.writeFileSync(sharePath, JSON.stringify(shareData, null, 2));
        sharedKeyPaths.push(sharePath);
        shareEncryptions.push({ encrypted, iv, password: sharePassword });
        shareDecyptions.push(decryptedShare);
      } catch (error) {
        console.error(`Error processing share ${i + 1}: ${error}`);
        return { paths: [], shared: 1, threshold: 1 };
      }
    }

    const reconstructedBuffers = processSharesForReconstruction(shareDecyptions, threshold);
    const reconstructedSecret = await reconstructSecret(reconstructedBuffers);

    decryptedKeyPair = createKeypairFromPrivateKey(scheme, reconstructedSecret);
    keyStorePaths = sharedKeyPaths;
  }

  console.log('🔄  Check generated keypair and decrypted keypair');
  console.log('  - created address : ', keyPair.toSuiAddress());
  console.log('  - decrypted address : ', decryptedKeyPair.toSuiAddress());

  if (keyPair.toSuiAddress() !== decryptedKeyPair.toSuiAddress()) {
    console.error('❌ WARNING: Generated keypair and decrypted keypair addresses do not match!\n');
    return { paths: [], shared: 1, threshold: 1 };
  } else {
    console.log('✅  Generated keypair and decrypted keypair addresses match!\n');
  }

  return { paths: keyStorePaths, shared: shared, threshold: threshold };
}

function checkPassword(password: string, confirmPassword: string): boolean {
  if (password !== confirmPassword) {
    console.log('❌  Passwords do not match. Please try again.\n');
    return false;
  }

  // Password strength validation
  const errors: string[] = [];

  // Check minimum length (8 characters)
  if (password.length < 8) {
    errors.push('Password must be at least 8 characters long');
  }

  // Check for uppercase letter
  if (!/[A-Z]/.test(password)) {
    errors.push('Password must contain at least one uppercase letter (A-Z)');
  }

  // Check for lowercase letter
  if (!/[a-z]/.test(password)) {
    errors.push('Password must contain at least one lowercase letter (a-z)');
  }

  // Check for number
  if (!/\d/.test(password)) {
    errors.push('Password must contain at least one number (0-9)');
  }

  // Check for special character
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
    errors.push(
      'Password must contain at least one special character (!@#$%^&*()_+-=[]{}|;:,.<>?)',
    );
  }

  // If there are validation errors, display them
  if (errors.length > 0) {
    console.log('❌  Password does not meet the requirements:');
    errors.forEach((error) => {
      console.log(`   - ${error}`);
    });
    console.log('');
    return false;
  }

  console.log('✅  Passwords match and meet all requirements. Proceeding...\n');
  return true;
}

/**
 * 공유키를 문자열 형식으로 변환합니다
 * @param share - 변환할 공유키 (Buffer)
 * @returns 16진수 문자열로 변환된 공유키
 */
function convertShareToString(share: Buffer): string {
  return share.toString('hex');
}

/**
 * 공유키 배열을 문자열 배열로 변환합니다
 * @param shares - 변환할 공유키 배열
 * @returns 16진수 문자열 배열로 변환된 공유키 배열
 */
function convertSharesToStrings(shares: Buffer[]): string[] {
  return shares.map((share) => convertShareToString(share));
}

/**
 * 문자열 공유키를 Buffer로 변환합니다
 * @param shareStr - 변환할 공유키 문자열
 * @returns Buffer로 변환된 공유키
 */
function convertStringToShare(shareStr: string): Buffer {
  return Buffer.from(shareStr, 'hex');
}

/**
 * 문자열 공유키 배열을 Buffer 배열로 변환합니다
 * @param shareStrs - 변환할 공유키 문자열 배열
 * @returns Buffer 배열로 변환된 공유키
 */
function convertStringsToShares(shareStrs: string[]): Buffer[] {
  return shareStrs.map((shareStr) => convertStringToShare(shareStr));
}

/**
 * 문자열 공유키를 결합해서 원래 키를 복원하는 함수
 * @param shareStrs - 결합할 공유키 문자열 배열
 * @param threshold - 임계값
 * @returns Buffer 배열로 변환된 재구성 공유키
 */
function processSharesForReconstruction(shareStrs: string[], threshold: number): Buffer[] {
  const merged = shareStrs.slice(0, threshold).join('');
  const shareLength = merged.length / threshold;
  const reconstructedShares = Array.from({ length: threshold }, (_, i) =>
    merged.substring(i * shareLength, (i + 1) * shareLength),
  );

  return convertStringsToShares(reconstructedShares);
}

/**
 * 공유키를 암호화하고 테스트하는 함수
 * @param shareStr - 암호화할 공유키 문자열
 * @param password - 암호화에 사용할 비밀번호
 * @returns 암호화된 공유키와, 복호화된 공유키
 */
function encryptAndValidateShare(
  shareStr: string,
  password: string,
): {
  encrypted: string;
  iv: string;
  decryptedShare: string;
} {
  const shareEncryption = encryptPrivateKey(shareStr, password);
  const decryptedShare = decryptPrivateKey(shareEncryption.encrypted, shareEncryption.iv, password);

  if (shareStr !== decryptedShare) {
    console.error('❌ WARNING: Share decryption failed!\n');
    throw new Error('Share decryption failed');
  }

  return {
    encrypted: shareEncryption.encrypted,
    iv: shareEncryption.iv,
    decryptedShare,
  };
}
