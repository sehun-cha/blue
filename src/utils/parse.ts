import * as fs from 'fs';
import * as path from 'path';
import * as toml from 'toml';
import { Module, Abi, Params } from '../db/types';

/**
 * Parses a Move package directory and returns the package name and module names.
 *
 * @param packagePath - Path to the Move package directory
 * @returns An object containing the package name and an array of module names
 * @throws Error if Move.toml is not found or sources directory is missing
 */
export function parseMovePackage(packagePath: string): {
  packageName: string;
  moduleNames: string[];
} {
  // Check if Move.toml exists
  const tomlPath = path.join(packagePath, 'Move.toml');
  if (!fs.existsSync(tomlPath)) {
    throw new Error(`Move.toml not found in ${packagePath}`);
  }

  // Parse Move.toml to get package name
  const tomlContent = fs.readFileSync(tomlPath, 'utf-8');
  const parsedToml = toml.parse(tomlContent);

  if (!parsedToml.package || !parsedToml.package.name) {
    throw new Error('Package name not found in Move.toml');
  }

  const packageName = parsedToml.package.name;

  // Check if sources directory exists
  const sourcesDir = path.join(packagePath, 'sources');
  if (!fs.existsSync(sourcesDir)) {
    throw new Error(`Sources directory not found in ${packagePath}`);
  }

  // Get all .move files from sources directory
  const files = fs.readdirSync(sourcesDir);
  const moduleNames = files
    .filter((file) => path.extname(file) === '.move')
    .map((file) => path.basename(file, '.move'));

  return {
    packageName,
    moduleNames,
  };
}

/**
 * Parse a Move source file content into Abi objects
 * @param fileContent The content of the Move source file
 * @param moduleName The name of the module
 * @param packageId The package ID
 * @returns An array of Abi objects
 */
function parseFileContent(fileContent: string, moduleName: string, packageId: string): Abi[] {
  const abis: Abi[] = [];

  // Extract module name from the file content
  const moduleNameMatch = fileContent.match(/module\s+([^:]+)::([^{\s]+)/);
  if (!moduleNameMatch || moduleNameMatch.length < 3) {
    console.warn('Failed to parse module name from file content');
    return abis;
  }

  const moduleNamespace = moduleNameMatch[1].trim();
  const actualModuleName = moduleNameMatch[2].trim();

  // Parse structs
  const structRegex = /struct\s+([^\s{]+)(?:\s+has\s+[^{]+)?\s*{([^}]*)}/g;
  let structMatch;

  while ((structMatch = structRegex.exec(fileContent)) !== null) {
    const structName = structMatch[1].trim();
    const structBody = structMatch[2];
    const type = structName.includes('Event') ? 'event' : 'struct';

    // Parse struct fields
    const inputs: Params[] = parseParams(structBody);

    // Determine visibility
    let visibility = 'private';
    const publicMatch = new RegExp(`public\\s+struct\\s+${structName}`).test(fileContent);
    if (publicMatch) {
      visibility = 'public';
    }

    abis.push({
      name: structName,
      type,
      inputs,
      outputs: [],
      visibility,
    });
  }

  // Parse functions
  const functionRegex =
    /(?:(public(?:\s+entry)?)\s+)?fun\s+([^\s(]+)\s*\(([^)]*)\)(?:\s*:\s*([^{]*))?/g;
  let functionMatch;

  while ((functionMatch = functionRegex.exec(fileContent)) !== null) {
    const visibilityKeyword = functionMatch[1] || '';
    const functionName = functionMatch[2].trim();
    const functionParams = functionMatch[3];
    const returnType = functionMatch[4] ? functionMatch[4].trim() : '';

    // Determine visibility
    let visibility = 'private';
    if (visibilityKeyword.includes('public entry')) {
      visibility = 'public_entry';
    } else if (visibilityKeyword.includes('public')) {
      visibility = 'public';
    }

    // Parse function parameters
    const inputs: Params[] = parseParams(functionParams);

    // Parse function return type
    const outputs: Params[] = parseReturnType(returnType);

    abis.push({
      name: functionName,
      type: 'function',
      inputs,
      outputs,
      visibility,
    });
  }

  return abis;
}

/**
 * Parse parameter string into an array of Params objects
 * @param paramsStr The parameter string to parse
 * @returns An array of Params objects
 */
function parseParams(paramsStr: string): Params[] {
  const params: Params[] = [];

  if (!paramsStr || paramsStr.trim() === '') {
    return params;
  }

  // Split by commas, but handle potential nested commas in generic types
  const paramList = paramsStr.split(',');

  for (const param of paramList) {
    const trimmed = param.trim();
    if (trimmed === '') continue;

    // Extract name and type
    const parts = trimmed.split(':');
    if (parts.length < 2) continue;

    const name = parts[0].trim();
    let type = parts[1].trim();

    // Handle references and mutable references
    if (type.includes('&mut')) {
      type = type.replace('&mut', '').trim();
    } else if (type.includes('&')) {
      type = type.replace('&', '').trim();
    }

    // Handle capitalized types (add object:: prefix)
    if (!/^Vec</.test(type) && /^[A-Z]/.test(type)) {
      type = `object::${type}`;
    }

    params.push({ name, type });
  }

  return params;
}

/**
 * Parse return type string into an array of Params objects
 * @param returnTypeStr The return type string to parse
 * @returns An array of Params objects
 */
function parseReturnType(returnTypeStr: string): Params[] {
  if (!returnTypeStr || returnTypeStr.trim() === '') {
    return [];
  }

  const returnType = returnTypeStr.trim();

  // Check if it's a tuple return type (multiple values)
  if (returnType.startsWith('(') && returnType.endsWith(')')) {
    const tupleTypes = returnType.slice(1, -1).split(',');
    return tupleTypes.map((type, index) => {
      let cleanType = type.trim();

      // Handle references and mutable references
      if (cleanType.includes('&mut')) {
        cleanType = cleanType.replace('&mut', '').trim();
      } else if (cleanType.includes('&')) {
        cleanType = cleanType.replace('&', '').trim();
      }

      // Handle capitalized types (add object:: prefix)
      if (!/^Vec</.test(cleanType) && /^[A-Z]/.test(cleanType)) {
        cleanType = `object::${cleanType}`;
      }

      return {
        name: `value${index === 0 ? '' : index}`,
        type: cleanType,
      };
    });
  } else {
    // Single return value
    let cleanType = returnType;

    // Handle references and mutable references
    if (cleanType.includes('&mut')) {
      cleanType = cleanType.replace('&mut', '').trim();
    } else if (cleanType.includes('&')) {
      cleanType = cleanType.replace('&', '').trim();
    }

    // Handle capitalized types (add object:: prefix)
    if (!/^Vec</.test(cleanType) && /^[A-Z]/.test(cleanType)) {
      cleanType = `object::${cleanType}`;
    }

    return [
      {
        name: 'value',
        type: cleanType,
      },
    ];
  }
}

/**
 * Parse Move source files in a package into Module objects
 * @param packagePath The path to the Move package
 * @param packageId The package ID
 * @returns An array of Module objects
 */
export function parseMoveModule(packagePath: string, packageId: string, version: number): Module[] {
  const sourcesPath = path.join(packagePath, 'sources');

  // Check if the sources directory exists
  if (!fs.existsSync(sourcesPath)) {
    console.error(`Sources directory not found at: ${sourcesPath}`);
    return [];
  }

  const modules: Module[] = [];

  // Read all .move files in the sources directory
  const files = fs
    .readdirSync(sourcesPath)
    .filter((file) => file.endsWith('.move'))
    .map((file) => path.join(sourcesPath, file));

  for (const file of files) {
    try {
      const fileName = path.basename(file, '.move');
      const fileContent = fs.readFileSync(file, 'utf-8');

      // Extract module name from the file content
      const moduleNameMatch = fileContent.match(/module\s+([^:]+)::([^{\s]+)/);
      if (!moduleNameMatch || moduleNameMatch.length < 3) {
        console.warn(`Failed to parse module name from file: ${file}`);
        continue;
      }

      const moduleName = moduleNameMatch[2].trim();
      const abi = parseFileContent(fileContent, moduleName, packageId);

      modules.push({
        name: moduleName,
        packageId,
        version,
        abi,
      });
    } catch (error) {
      console.error(`Error parsing file ${file}:`, error);
    }
  }

  return modules;
}
