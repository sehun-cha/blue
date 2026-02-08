/**
 * Prompts for input from the console
 * @param prompt The prompt message to display
 * @param existingReadline Existing readline interface (reuse if available)
 * @returns A promise resolving to the entered text
 */
export async function promptInput(prompt: string, existingReadline?: any): Promise<string> {
  // If an existing readline interface is provided
  if (existingReadline) {
    return new Promise((resolve) => {
      const originalPrompt = existingReadline.getPrompt();

      // Temporarily store line event listeners
      const originalLineListeners = existingReadline.listeners('line');

      // Remove all existing line listeners
      originalLineListeners.forEach((listener: any) => {
        existingReadline.removeListener('line', listener);
      });

      existingReadline.setPrompt(prompt);
      existingReadline.prompt();

      const oneLine = (input: string) => {
        // Remove input listener
        existingReadline.removeListener('line', oneLine);

        // Restore original prompt
        existingReadline.setPrompt(originalPrompt);

        // Restore listeners immediately before resolving
        originalLineListeners.forEach((listener: any) => {
          existingReadline.on('line', listener);
        });

        // Resolve after restoring listeners
        resolve(input);
      };

      existingReadline.once('line', oneLine);
    });
  }

  // Traditional approach (create new readline interface)
  return new Promise((resolve) => {
    const readline = require('readline');
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    rl.question(prompt, (answer: string) => {
      rl.close();
      resolve(answer);
    });
  });
}

/**
 * Prompts for a password without showing input in the console
 * @param prompt The prompt message to display
 * @param existingReadline Existing readline interface (reuse if available)
 * @returns A promise resolving to the entered password
 */
export async function promptPasswordHidden(
  prompt: string,
  existingReadline?: any,
): Promise<string> {
  // If an existing readline interface is provided (creating a new one might be safer for security)
  if (existingReadline) {
    // Backup the original output stream
    const originalOutput = existingReadline.output;
    const stream = require('stream');

    return new Promise((resolve) => {
      // Temporarily store line event listeners
      const originalLineListeners = existingReadline.listeners('line');

      // Remove all existing line listeners
      originalLineListeners.forEach((listener: any) => {
        existingReadline.removeListener('line', listener);
      });

      // Temporarily change output for security
      existingReadline.output = new stream.Writable({
        write: (_chunk: any, _encoding: any, callback: any) => {
          callback();
        },
      });

      const originalPrompt = existingReadline.getPrompt();
      process.stdout.write(prompt);
      existingReadline.setPrompt('');
      existingReadline.prompt();

      const oneLine = (input: string) => {
        existingReadline.removeListener('line', oneLine);
        existingReadline.setPrompt(originalPrompt);
        existingReadline.output = originalOutput; // Restore original output
        process.stdout.write('\n');

        // Restore listeners immediately before resolving
        originalLineListeners.forEach((listener: any) => {
          existingReadline.on('line', listener);
        });

        // Return result after restoring listeners
        resolve(input);
      };

      existingReadline.once('line', oneLine);
    });
  }

  // Traditional approach
  return new Promise((resolve) => {
    const readline = require('readline');
    const stream = require('stream');

    // First, write the prompt to stdout
    process.stdout.write(prompt);

    // Create interface with custom writer that doesn't display input
    const rl = readline.createInterface({
      input: process.stdin,
      output: new stream.Writable({
        write: (_chunk: any, _encoding: any, callback: any) => {
          callback();
        },
      }),
      terminal: true,
    });

    rl.question('', (password: string) => {
      process.stdout.write('\n');
      rl.close();
      resolve(password);
    });
  });
}
