/**
 * What a chat error offers to fix, read from its wording. Pure, so the button and the message
 * that koder (or the app's preflight) writes stay tested together.
 */

/** The project name in "add it to <name>?": the Foldrun project exists but has no coder agent. */
export function missingCoderWorkspace(error: string): string | null {
  return error.match(/add it to ([^\s?:]+)\?/i)?.[1] ?? null;
}

/** The project name in "create <name>?": the Foldrun project does not exist on the account yet. */
export function missingCloudProject(error: string): string | null {
  return error.match(/\bcreate ([\w.-]+)\?/i)?.[1] ?? null;
}
