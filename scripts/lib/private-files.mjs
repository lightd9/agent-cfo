// Shared private-file boundary for operator setup and payment recovery files.
// Synchronous primitives can also be awaited by callers.
import setup from './treasury-setup.cjs';

export const ensurePrivateDirectory = setup.ensurePrivateDirectory;
export const restrictPrivateFile = setup.privatePermissions;
export function writePrivateFile(path, text, options = {}) {
  return setup.writePrivate(path, text, options.exclusive ?? false);
}
