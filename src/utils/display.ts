// Utility class for displaying data in box format
import { Colors } from './colors';

/**
 * Utility class for displaying data in box format
 * Provides methods for formatting and displaying SUI objects and information
 */
export class BoxDisplayUtil {
  // ===== Static Properties =====
  /** Default box width */
  private static boxWidth = 135;

  /** Color code mapping */
  static colors = {
    reset: Colors.RESET,
    yellow: Colors.YELLOW,
    purple: Colors.PURPLE,
    cyan: Colors.CYAN,
    green: Colors.GREEN,
    blue: Colors.BLUE,
    red: Colors.RED,
    gray: Colors.GRAY,
  };

  // ===== Core Display Methods =====
  /**
   * Box output method
   * Outputs title and data rows in table format
   */
  static displayBox(
    title: string,
    rows: [string /* label */, string /* value */, string? /* color */][],
  ): void {
    // Automatically calculate the longest length among labels (minimum 12, maximum 30)
    const calculatedWidth = rows.reduce((max, [label]) => {
      return Math.max(max, this.visualLength(label));
    }, 0);
    const labelWidth = Math.min(30, Math.max(12, calculatedWidth + 2)); // 2 is padding
    const contentWidth = this.boxWidth - labelWidth - 3;

    // Top border and title
    let output = '┌' + '─'.repeat(this.boxWidth - 2) + '┐\n';
    const titleLine = `│ ${title}`;
    const titleSpaces = Math.max(0, this.boxWidth - this.visualLength(titleLine) - 1);
    output += titleLine + ' '.repeat(titleSpaces) + '│\n';

    // Middle divider line
    output += '├' + '─'.repeat(labelWidth) + '┬' + '─'.repeat(contentWidth) + '┤\n';

    // Add each row
    for (const [label, value, color] of rows) {
      const colorCode = color ? this.colors[color as keyof typeof this.colors] || '' : '';
      const coloredValue = colorCode ? `${colorCode}${value}${this.colors.reset}` : value;

      // Check if coloredValue is longer than contentWidth
      const coloredValueLength = this.visualLength(coloredValue);

      if (coloredValueLength > contentWidth) {
        // Split the value into multiple lines
        const lines = this.splitValueIntoLines(value, contentWidth, colorCode);

        // First line with label
        const formattedLabel = label.padEnd(labelWidth - 1);
        const firstColoredLine = colorCode
          ? `${colorCode}${lines[0]}${this.colors.reset}`
          : lines[0];
        const firstLine = `│ ${formattedLabel}│ ${firstColoredLine}`;
        const firstSpaces = Math.max(0, this.boxWidth - this.visualLength(firstLine) - 1);
        output += firstLine + ' '.repeat(firstSpaces) + '│\n';

        // Additional lines with empty label
        for (let i = 1; i < lines.length; i++) {
          const emptyLabel = ''.padEnd(labelWidth - 1);
          const additionalColoredLine = colorCode
            ? `${colorCode}${lines[i]}${this.colors.reset}`
            : lines[i];
          const additionalLine = `│ ${emptyLabel}│ ${additionalColoredLine}`;
          const additionalSpaces = Math.max(
            0,
            this.boxWidth - this.visualLength(additionalLine) - 1,
          );
          output += additionalLine + ' '.repeat(additionalSpaces) + '│\n';
        }
      } else {
        // Original single line logic
        const formattedLabel = label.padEnd(labelWidth - 1);
        const line = `│ ${formattedLabel}│ ${coloredValue}`;
        const spaces = Math.max(0, this.boxWidth - this.visualLength(line) - 1);
        output += line + ' '.repeat(spaces) + '│\n';
      }
    }

    // Bottom border
    output += '└' + '─'.repeat(labelWidth) + '┴' + '─'.repeat(contentWidth) + '┘';
    console.log(output);
    console.log('');
  }

  /**
   * Display transaction data box
   * Summarizes and displays transaction information
   */
  static displayTransaction(tx: any): void {
    if (!tx) {
      console.log('Transaction not found or invalid');
      return;
    }

    const rows: [string, string, string?][] = [
      ['Checkpoint', tx.checkpoint || 'Unknown', 'cyan'],
      ['Epoch', tx.effects?.executedEpoch || 'Unknown', 'cyan'],
      ['Sender', tx.transaction?.data?.sender || 'Unknown', 'cyan'],
      [
        'Status',
        tx.effects?.status?.status || 'Unknown',
        tx.effects?.status?.status === 'success' ? 'green' : 'red',
      ],
      ['Created', tx.effects?.created?.length?.toString() || '0', 'blue'],
      ['Modified', tx.effects?.mutated?.length?.toString() || '0', 'yellow'],
      ['Deleted', tx.effects?.deleted?.length?.toString() || '0', 'red'],
      ['Gas Used', tx.effects?.gasUsed?.computationCost || 'Unknown', ''],
    ];
    console.log('');
    this.displayBox(`Transaction: ${tx.digest}`, rows);
  }

  // ===== Core Utility Methods =====
  /**
   * Calculate visual length excluding ANSI color codes
   * Returns the actual output length of a string excluding color codes
   */
  static visualLength(str: string): number {
    return Colors.visualLength(str);
  }

  /**
   * Split a value into multiple lines based on content width
   * @param value The value to split
   * @param contentWidth The maximum width per line
   * @param colorCode Optional color code to ignore in length calculation
   * @returns Array of lines that fit within the content width
   */
  static splitValueIntoLines(value: string, contentWidth: number, colorCode?: string): string[] {
    const lines: string[] = [];
    let remainingValue = value;

    while (remainingValue.length > 0) {
      if (remainingValue.length <= contentWidth) {
        lines.push(remainingValue);
        break;
      }

      // Find the best split point (prefer splitting at spaces)
      let splitIndex = contentWidth;
      const spaceIndex = remainingValue.lastIndexOf(' ', contentWidth);

      if (spaceIndex > 0 && spaceIndex > contentWidth * 0.7) {
        // If there's a space in the last 30% of the content width, split there
        splitIndex = spaceIndex;
      }

      lines.push(remainingValue.substring(0, splitIndex));
      remainingValue = remainingValue.substring(splitIndex).trim();
    }

    return lines;
  }

  /**
   * Format owner information
   * Converts various owner types (address, object, shared, immutable, etc.) to color-coded strings
   */
  static formatOwner(owner: any): string {
    if (!owner) return 'Not specified';

    if (typeof owner === 'string') return owner;

    if (owner.AddressOwner)
      return `${this.colors.cyan}${owner.AddressOwner}${this.colors.reset} (Address)`;
    if (owner.ObjectOwner)
      return `${this.colors.purple}${owner.ObjectOwner}${this.colors.reset} (Object)`;
    if (owner.Shared) return `${this.colors.yellow}Shared${this.colors.reset}`;
    if (owner.Immutable) return `${this.colors.green}Immutable${this.colors.reset}`;

    return JSON.stringify(owner);
  }

  /**
   * Format type
   * Converts full type path to user-friendly type name
   */
  static formatType(type: string | null): string {
    if (!type) return 'Unknown';

    if (type === 'package') return 'Package';

    const parts = type.split('::');
    const [address, module, name] = parts;
    if (type.length > 120) {
      return `${module}::${name.substring(0, 11)}...${name.substring(name.length - 10)}`;
    }
    return `${name} (${module})`;
  }

  // ===== Type Helper Methods =====
  /**
   * Return color based on type
   * Returns appropriate color name according to SUI type
   */
  static getTypeColor(type: string): string {
    if (!type) return '';

    if (type.includes('::sui::SUI')) return 'yellow';
    if (type.includes('::coin::')) return 'green';
    if (type.includes('::nft::')) return 'purple';

    return 'cyan';
  }

  /**
   * Formats a value as pretty JSON with proper handling of special types
   * @param value Any value to be formatted
   * @returns Formatted JSON string with indentation
   */
  static formatAsPrettyJson(value: any): string {
    let formattedValue = '';

    try {
      // If it's already a string that looks like JSON, parse it first
      if (typeof value === 'string' && (value.startsWith('{') || value.startsWith('['))) {
        try {
          const parsed = JSON.parse(value);
          formattedValue = JSON.stringify(parsed, this.jsonReplacer, 2);
        } catch (e) {
          // If parsing fails, use the original string
          formattedValue = value;
        }
      } else {
        // Otherwise, stringify the value directly
        formattedValue = JSON.stringify(value, this.jsonReplacer, 2);
      }
    } catch (e) {
      // Fallback to string representation if JSON stringification fails
      formattedValue = String(value);
    }

    return formattedValue;
  }

  /**
   * Custom replacer function for JSON.stringify to handle special types
   * @param key The key of the property being stringified
   * @param value The value of the property being stringified
   * @returns Transformed value suitable for JSON stringification
   */
  static jsonReplacer(key: string, value: any): any {
    // Format BigInt values
    if (typeof value === 'bigint') {
      return value.toString();
    }

    // Format very long strings (like addresses)
    // if (typeof value === 'string' && value.length > 80 && value.startsWith('0x')) {
    //     return value.substring(0, 10) + '...' + value.substring(value.length - 8);
    // }

    return value;
  }
}
