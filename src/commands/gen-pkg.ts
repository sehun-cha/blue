import { Command, CommonCommand, GenPkgCommandOptions } from './options';
import { LogConfig } from '../config/config';
import * as fs from 'fs';
import * as path from 'path';
import { promptInput } from '../utils/prompt';
import { exec } from 'child_process';
import { promisify } from 'util';
import { PKG_PATH } from './console/const';

const execAsync = promisify(exec);

/**
 * Command for generating Move packages
 * Creates a new Move package and updates its configuration
 */
export class GenPkgCommand extends CommonCommand implements Command {
  constructor(private options: GenPkgCommandOptions) {
    const logConfig: LogConfig = {
      logLevel: 'silly',
      logToFile: false,
      outputDir: './logs',
    };
    super('gen-pkg', logConfig);
  }

  /**
   * Executes the package generation process
   * Creates a new Move package and updates its Move.toml file
   */
  async execute(): Promise<void> {
    try {
      // Prompt for package path or use default
      const packagePathInput = await promptInput(`Enter package path (default: ${PKG_PATH}): `);
      const packagePath = packagePathInput || PKG_PATH;

      // Create directory if it doesn't exist
      if (!fs.existsSync(packagePath)) {
        fs.mkdirSync(packagePath, { recursive: true });
      }

      // Check if the package already exists
      if (fs.existsSync(path.join(packagePath, this.options.name))) {
        this.logger.error(`Package ${this.options.name} already exists at ${packagePath}`);
        return;
      }

      console.log(this.options.name, this.options.author, packagePath);

      // Full path to the package
      const fullPackagePath = path.join(packagePath, this.options.name);

      this.logger.info(
        `🚢 Generating new Move package: ${this.options.name} at ${fullPackagePath}`,
      );

      // Execute sui move new command
      const { stdout, stderr } = await execAsync(
        `sui move new ${this.options.name} --path ${fullPackagePath}`,
      );

      if (stderr) {
        this.logger.warn(`Command warnings: ${stderr}`);
      }

      this.logger.info(`📦 Package creation output: ${fullPackagePath}`);

      // Path to Move.toml file
      const moveTomlPath = path.join(fullPackagePath, 'Move.toml');

      // Check if Move.toml exists
      if (fs.existsSync(moveTomlPath)) {
        // Update the Move.toml file with default dependencies and addresses
        this.updateMoveToml(moveTomlPath);
        this.logger.info(
          `✅ Successfully created and configured Move package: ${this.options.name}`,
        );
      } else {
        throw new Error(`Move.toml file not found at ${moveTomlPath}`);
      }
    } catch (error) {
      this.logger.error(`Failed to generate package: ${error}`);
      throw error;
    }
  }

  /**
   * Updates the Move.toml file with default dependencies and addresses
   * @param tomlPath Path to the Move.toml file
   */
  private updateMoveToml(tomlPath: string): void {
    try {
      // Read the existing content
      let tomlContent = fs.readFileSync(tomlPath, 'utf8');

      // Define default dependencies and addresses
      const defaultDependencies = `
[dependencies]
Sui = { git = "https://github.com/MystenLabs/sui.git", subdir = "crates/sui-framework/packages/sui-framework/", rev = "mainnet" }
`;

      const defaultAddresses = `
[addresses]
${this.options.name} = "0x0"
sui = "0x2"
std = "0x1"

`;

      // Replace or append dependencies section
      if (tomlContent.includes('[dependencies]')) {
        // Replace the existing dependencies section
        tomlContent = tomlContent.replace(
          /\[dependencies\]([\s\S]*?)(\[|\Z)/m,
          defaultDependencies + '$2',
        );
      } else {
        // Append the dependencies section
        tomlContent += defaultDependencies;
      }

      // Replace or append addresses section
      if (tomlContent.includes('[addresses]')) {
        // Replace the existing addresses section
        tomlContent = tomlContent.replace(
          /\[addresses\]([\s\S]*?)(\[|\Z)/m,
          defaultAddresses + '$2',
        );
      } else {
        // Append the addresses section
        tomlContent += defaultAddresses;
      }

      // Add author to [package] section if provided
      if (this.options.author) {
        if (tomlContent.includes('[package]')) {
          // Replace commented authors line with uncommented version
          const authorsCommentRegex = /#\s*authors\s*=\s*\[.*\]/;
          if (authorsCommentRegex.test(tomlContent)) {
            // Replace authors comment with uncommented version
            tomlContent = tomlContent.replace(
              authorsCommentRegex,
              `authors = ["${this.options.author}"]`,
            );

            // Move license comment below authors if it exists
            const licenseCommentRegex = /#\s*license\s*=\s*".*"/;
            if (licenseCommentRegex.test(tomlContent)) {
              // Remove license comment from its current position
              const licenseComment = tomlContent.match(licenseCommentRegex)?.[0] || '';
              if (licenseComment) {
                // Remove the license comment line including newline
                tomlContent = tomlContent.replace(new RegExp(licenseComment + '.*\\n'), '');

                // Add license comment after authors line
                tomlContent = tomlContent.replace(
                  `authors = ["${this.options.author}"]`,
                  `authors = ["${this.options.author}"]\n${licenseComment}`,
                );
              }
            }
          } else {
            // If there's no commented authors line, add it to package section
            const packageSectionRegex = /\[package\]([\s\S]*?)(\[|\Z)/m;
            const packageSection = tomlContent.match(packageSectionRegex);

            if (packageSection && !packageSection[1].includes('authors =')) {
              // Add authors field to existing package section
              const updatedPackageSection =
                packageSection[1] + `authors = ["${this.options.author}"]\n`;
              tomlContent = tomlContent.replace(
                packageSectionRegex,
                '[package]' + updatedPackageSection + '$2',
              );
            }
          }
        }
      }

      // Write the updated content back to the file
      fs.writeFileSync(tomlPath, tomlContent);

      this.logger.info(`📝 Updated Move.toml with default dependencies and addresses`);
    } catch (error) {
      this.logger.error(`Failed to update Move.toml: ${error}`);
      throw error;
    }
  }
}
