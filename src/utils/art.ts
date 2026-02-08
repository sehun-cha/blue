import { Colors, GRAY, RESET } from './colors';

// Box characters
const BOX = {
  topLeft: '┌',
  topRight: '┐',
  bottomLeft: '└',
  bottomRight: '┘',
  horizontal: '─',
  vertical: '│',
  leftT: '├',
  rightT: '┤',
  topT: '┬',
  bottomT: '┴',
  cross: '┼',
};

// ===== Type Definitions =====
// Command item type definition
export type CommandItem = [string, string];

// ===== Utility Functions =====
/**
 * Calculate the length of color codes (parts not displayed in terminal)
 * Calculates the length of ANSI color codes in text
 */
const colorCodeLength = (text: string): number => {
  return Colors.codeLength(text);
};

// ===== Core Functions =====
/**
 * Create a box layout command list
 * Returns commands and descriptions formatted in a table format
 */
export function createBox(
  title: string,
  width: number,
  commandCol: number,
  descCol: number,
  commands: CommandItem[] = [],
): string {
  const Y = GRAY; // Box color
  const R = RESET; // Reset color

  // Create borders
  const topBorder = `${Y}${BOX.topLeft}${BOX.horizontal.repeat(commandCol)}${BOX.topT}${BOX.horizontal.repeat(descCol)}${BOX.topRight}${R}`;
  const midBorder = `${Y}${BOX.leftT}${BOX.horizontal.repeat(commandCol)}${BOX.cross}${BOX.horizontal.repeat(descCol)}${BOX.rightT}${R}`;
  const bottomBorder = `${Y}${BOX.bottomLeft}${BOX.horizontal.repeat(commandCol)}${BOX.bottomT}${BOX.horizontal.repeat(descCol)}${BOX.bottomRight}${R}`;

  // Function to create lines with content
  const createLine = (command: string, desc: string): string => {
    // Calculate actual text length excluding color codes
    const cmdTextLength = command.length - colorCodeLength(command);
    const descTextLength = desc.length - colorCodeLength(desc);

    // Calculate actual padding
    const cmdPadding = Math.max(0, commandCol - cmdTextLength - 1); // -1 considers leading space
    const descPadding = Math.max(0, descCol - descTextLength - 1); // -1 considers leading space

    return `${Y}${BOX.vertical}${R} ${command}${' '.repeat(cmdPadding)}${Y}${BOX.vertical}${R} ${desc}${' '.repeat(descPadding)}${Y}${BOX.vertical}${R}`;
  };

  // Create empty line
  const totalWidth = commandCol + descCol;
  const emptyLine = `${Y}${BOX.vertical}${R}${' '.repeat(totalWidth + 1)}${Y}${BOX.vertical}${R}`;

  // Available Commands title (considering color code length)
  const titleTextLength = title.length - colorCodeLength(title);

  // 타이틀 라인 생성 - 전체 폭에 맞춤
  const titlePadding = Math.max(0, totalWidth + 1 - titleTextLength - 2); // 2는 앞의 공백 2칸 고려
  const titleLine = `${Y}${BOX.vertical}${R}  ${title}${' '.repeat(titlePadding)}${Y}${BOX.vertical}${R}`;

  // Use default commands if none provided
  const defaultCommands: CommandItem[] = [];

  const commandsToUse = commands.length > 0 ? commands : defaultCommands;

  // Compose the box
  return `
${topBorder}
${emptyLine}
${titleLine}
${emptyLine}
${midBorder}
${commandsToUse.map(([cmd, desc]) => createLine(cmd, desc)).join('\n')}
${bottomBorder}`;
}
