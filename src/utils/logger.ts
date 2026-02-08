import winston, { format } from 'winston';
import path from 'path';
import { Colors } from './colors';
import { LogConfig } from '../config/config';
import { mkdirSync } from 'fs';
import { existsSync } from 'fs';

// ===== Global Constants =====
const { combine, timestamp, printf } = winston.format;

// Emoji mapping for log levels
const levelEmojis: Record<string, string> = {
  silly: '🤪',
  debug: '🐞',
  verbose: '💬',
  info: '🎉',
  warn: '👀',
  error: '❌',
};

// Color mapping for log levels - using centralized Colors class
const levelColors: Record<string, string> = Colors.LOG_LEVELS;

const resetColor = Colors.RESET;

// ===== Utility Functions =====
// Format function for each log level
const getLevelEmoji = winston.format((info) => {
  const level = (info.level || '').toLowerCase();
  info.emoji = levelEmojis[level] || '📋';
  info.levelUpper = info.level.toUpperCase();
  info.levelColor = levelColors[level] || '';
  return info;
});

// Console format (with colors)
const consoleFormat = printf(({ emoji, levelUpper, levelColor, message }) => {
  return `[${levelColor}${levelUpper}${resetColor}] ${message}`;
});

// File format (without colors)
const fileFormat = printf(({ emoji, module, levelUpper, message, timestamp }) => {
  return `${module} | ${timestamp} | [${levelUpper}] ${message}`;
});

// Original Winston color definitions kept for reference only
winston.addColors({
  silly: `gray`,
  debug: 'blue',
  verbose: 'cyan',
  info: 'green',
  warn: 'yellow',
  error: 'red',
  crit: 'magenta',
});

/**
 * Logging class for the Blue application
 * Implemented as a singleton pattern to provide independent logger instances for each module
 */
class BlueLogger {
  // ===== Instance Properties =====
  private logger: winston.Logger;
  private moduleName: string;

  // ===== Static Methods =====
  /**
   * Factory method to get or create a logger instance
   * Creates or retrieves module-specific logger instances using the singleton pattern
   */
  public static getLogger(moduleName: string, options: LogConfig): BlueLogger {
    if (!existsSync(options.outputDir)) {
      mkdirSync(options.outputDir, { recursive: true });
    }

    const logger = new BlueLogger(
      moduleName,
      options.logLevel,
      options.logToFile,
      options.outputDir,
    );

    return logger;
  }

  // ===== Constructor =====
  /**
   * Constructor is private so instances can only be created through the factory method
   */
  private constructor(
    moduleName: string,
    logLevel: string = 'info',
    logToFile: boolean = false,
    logDir: string = './logs',
  ) {
    this.moduleName = moduleName;

    // Console output format (direct color application)
    const consoleTransport = new winston.transports.Console({
      format: combine(
        getLevelEmoji(), // Add emoji and uppercase level
        consoleFormat,
      ),
    });

    const transports: winston.transport[] = [consoleTransport];

    if (logToFile) {
      // Ensure module name is safe for file system
      const safeModuleName = moduleName.replace(/[^a-zA-Z0-9]/g, '-');
      const logFilePath = path.join(logDir, `${safeModuleName}.log`);

      // File output format (no colors)
      transports.push(
        new winston.transports.File({
          filename: logFilePath,
          format: combine(
            getLevelEmoji(), // Add emoji and uppercase level
            timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
            fileFormat,
          ),
        }),
      );
    }

    this.logger = winston.createLogger({
      level: logLevel,
      defaultMeta: { module: moduleName },
      transports: transports,
    });
  }

  // ===== Core Logging Methods =====
  /**
   * Outputs an info level log
   * Records general informational messages
   */
  public info(message: string): void {
    this.logger.info(message);
  }

  /**
   * Outputs an error level log
   * Records errors and exception situations
   */
  public error(message: string): void {
    this.logger.error(message);
  }

  /**
   * Outputs a warning level log
   * Records warning messages
   */
  public warn(message: string): void {
    this.logger.warn(message);
  }

  // ===== Additional Logging Methods =====
  /**
   * Outputs a debug level log
   * Records detailed information for debugging
   */
  public debug(message: string): void {
    this.logger.debug(message);
  }

  /**
   * Outputs a verbose level log
   * Records very detailed execution information
   */
  public verbose(message: string): void {
    this.logger.verbose(message);
  }

  /**
   * Outputs a silly level log
   * Records the lowest level of detailed information
   */
  public silly(message: string): void {
    this.logger.silly(message);
  }
}

export { BlueLogger };
