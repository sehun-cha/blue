/**
 * Centralized management of ANSI color codes
 * Used for consistent color handling across the project
 */

export class Colors {
  // ===== Static Constants =====
  // Basic colors
  static readonly RESET = '\x1b[0m';
  static readonly BLACK = '\x1b[30m';
  static readonly RED = '\x1b[31m';
  static readonly GREEN = '\x1b[32m';
  static readonly YELLOW = '\x1b[33m';
  static readonly BLUE = '\x1b[34m';
  static readonly PURPLE = '\x1b[35m';
  static readonly CYAN = '\x1b[36m';
  static readonly WHITE = '\x1b[37m';
  static readonly GRAY = '\x1b[90m';

  // Styles
  static readonly BOLD = '\x1b[1m';
  static readonly ITALIC = '\x1b[3m';
  static readonly UNDERLINE = '\x1b[4m';

  // Background colors
  static readonly BG_BLACK = '\x1b[40m';
  static readonly BG_RED = '\x1b[41m';
  static readonly BG_GREEN = '\x1b[42m';
  static readonly BG_YELLOW = '\x1b[43m';
  static readonly BG_BLUE = '\x1b[44m';
  static readonly BG_PURPLE = '\x1b[45m';
  static readonly BG_CYAN = '\x1b[46m';
  static readonly BG_WHITE = '\x1b[47m';

  // ===== Static Objects =====
  // Colors for log levels (used in logger.ts)
  static readonly LOG_LEVELS = {
    silly: Colors.GRAY,
    debug: Colors.BLUE,
    verbose: Colors.CYAN,
    info: Colors.GREEN,
    warn: Colors.YELLOW,
    error: Colors.RED,
  };

  // ===== Core Utility Methods =====
  /**
   * Calculate visual length excluding ANSI color codes
   * @param str The string to measure
   * @returns The visual length of the string without color codes
   */
  static visualLength(str: string): number {
    // ANSI 색상 코드 제거 (예: \x1b[33m, \x1b[0m 등)
    // Remove ANSI color codes (e.g., \x1b[33m, \x1b[0m, etc.)
    const withoutAnsi = str.replace(/\x1b\[[0-9;]*m/g, '');
    return withoutAnsi.length;
  }

  /**
   * Calculate the length of color codes (non-displayed part in terminal)
   * @param text The text containing color codes
   * @returns The byte length of color codes in the string
   */
  static codeLength(text: string): number {
    // ANSI 이스케이프 코드 패턴: \x1b[...m
    // ANSI escape code pattern: \x1b[...m
    const colorCodePattern = /\x1b\[\d+m/g;
    const matches = text.match(colorCodePattern);
    return matches ? matches.join('').length : 0;
  }

  /**
   * Return color based on type (used in display.ts)
   * @param type The type string to check
   * @returns The appropriate color code for the SUI type
   */
  static getTypeColor(type: string): string {
    if (!type) return '';

    if (type.includes('::sui::SUI')) return Colors.YELLOW;
    if (type.includes('::coin::')) return Colors.GREEN;
    if (type.includes('::nft::')) return Colors.PURPLE;

    return Colors.CYAN;
  }

  // ===== Basic Styling Methods =====
  /**
   * Style text in red color
   * @param text The text to style
   * @returns Red colored text
   */
  static red(text: string): string {
    return `${Colors.RED}${text}${Colors.RESET}`;
  }

  /**
   * Style text in green color
   * @param text The text to style
   * @returns Green colored text
   */
  static green(text: string): string {
    return `${Colors.GREEN}${text}${Colors.RESET}`;
  }

  /**
   * Style text in yellow color
   * @param text The text to style
   * @returns Yellow colored text
   */
  static yellow(text: string): string {
    return `${Colors.YELLOW}${text}${Colors.RESET}`;
  }

  /**
   * Style text in blue color
   * @param text The text to style
   * @returns Blue colored text
   */
  static blue(text: string): string {
    return `${Colors.BLUE}${text}${Colors.RESET}`;
  }

  /**
   * Style text in purple color
   * @param text The text to style
   * @returns Purple colored text
   */
  static purple(text: string): string {
    return `${Colors.PURPLE}${text}${Colors.RESET}`;
  }

  /**
   * Style text in cyan color
   * @param text The text to style
   * @returns Cyan colored text
   */
  static cyan(text: string): string {
    return `${Colors.CYAN}${text}${Colors.RESET}`;
  }

  /**
   * Style text in gray color
   * @param text The text to style
   * @returns Gray colored text
   */
  static gray(text: string): string {
    return `${Colors.GRAY}${text}${Colors.RESET}`;
  }

  /**
   * Style text in white color
   * @param text The text to style
   * @returns White colored text
   */
  static white(text: string): string {
    return `${Colors.WHITE}${text}${Colors.RESET}`;
  }

  // ===== Additional Styling Methods =====
  /**
   * Apply bold styling to text
   * @param text The text to style
   * @returns Bold styled text
   */
  static bold(text: string): string {
    return `${Colors.BOLD}${text}${Colors.RESET}`;
  }

  /**
   * Apply italic styling to text
   * @param text The text to style
   * @returns Italic styled text
   */
  static italic(text: string): string {
    return `${Colors.ITALIC}${text}${Colors.RESET}`;
  }

  /**
   * Apply underline styling to text
   * @param text The text to style
   * @returns Underlined text
   */
  static underline(text: string): string {
    return `${Colors.UNDERLINE}${text}${Colors.RESET}`;
  }

  // ===== Background Styling Methods =====
  /**
   * Apply red background to text
   * @param text The text to style
   * @returns Text with red background
   */
  static bgRed(text: string): string {
    return `${Colors.BG_RED}${text}${Colors.RESET}`;
  }

  /**
   * Apply green background to text
   * @param text The text to style
   * @returns Text with green background
   */
  static bgGreen(text: string): string {
    return `${Colors.BG_GREEN}${text}${Colors.RESET}`;
  }

  /**
   * Apply yellow background to text
   * @param text The text to style
   * @returns Text with yellow background
   */
  static bgYellow(text: string): string {
    return `${Colors.BG_YELLOW}${text}${Colors.RESET}`;
  }

  /**
   * Apply blue background to text
   * @param text The text to style
   * @returns Text with blue background
   */
  static bgBlue(text: string): string {
    return `${Colors.BG_BLUE}${text}${Colors.RESET}`;
  }

  /**
   * Apply purple background to text
   * @param text The text to style
   * @returns Text with purple background
   */
  static bgPurple(text: string): string {
    return `${Colors.BG_PURPLE}${text}${Colors.RESET}`;
  }

  /**
   * Apply cyan background to text
   * @param text The text to style
   * @returns Text with cyan background
   */
  static bgCyan(text: string): string {
    return `${Colors.BG_CYAN}${text}${Colors.RESET}`;
  }

  static style(
    text: string,
    options: {
      color?: keyof typeof Colors;
      background?: keyof typeof Colors;
      bold?: boolean;
      italic?: boolean;
      underline?: boolean;
    },
  ): string {
    let prefixes = '';

    if (options.color && typeof Colors[options.color] === 'string') {
      prefixes += Colors[options.color];
    }

    if (options.background && typeof Colors[options.background] === 'string') {
      prefixes += Colors[options.background];
    }

    if (options.bold) {
      prefixes += Colors.BOLD;
    }

    if (options.italic) {
      prefixes += Colors.ITALIC;
    }

    if (options.underline) {
      prefixes += Colors.UNDERLINE;
    }

    return prefixes ? `${prefixes}${text}${Colors.RESET}` : text;
  }
}

export const RESET = Colors.RESET;
export const RED = Colors.RED;
export const GREEN = Colors.GREEN;
export const YELLOW = Colors.YELLOW;
export const BLUE = Colors.BLUE;
export const PURPLE = Colors.PURPLE;
export const CYAN = Colors.CYAN;
export const WHITE = Colors.WHITE;
export const GRAY = Colors.GRAY;
