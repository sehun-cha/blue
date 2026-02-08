import { parseMoveModule } from '../utils/parse';
import { Module } from '../db/types';
import path from 'path';

// Test the parser with the counter module
const packagePath = path.join(__dirname, '..', 'move', 'vox');
const packageId = 'test-package-id';

// Parse the package
const modules: Module[] = parseMoveModule(packagePath, packageId, 1);

// Output the result as JSON
console.log(JSON.stringify(modules, null, 2));
