/**
 * Test helper — in-memory SQLite database
 */

import { initMemoryDb } from '../../src/db.js';

const mockLogger = {
  info: () => {},
  warn: () => {},
  error: () => {}
};

export function createTestMemDb() {
  return initMemoryDb(':memory:', mockLogger);
}
