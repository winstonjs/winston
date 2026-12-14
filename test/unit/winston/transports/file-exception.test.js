'use strict';

/* eslint-disable no-sync */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const winstonPath = path.join(__dirname, '..', '..', '..', '..', 'lib', 'winston');

describe('File transport with handleExceptions', () => {
  let dir;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'winston-file-exception-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('writes an exception thrown right after the logger is created', () => {
    const filename = path.join(dir, 'crash.log');
    const script = `
      const winston = require(${JSON.stringify(winstonPath)});
      winston.createLogger({
        transports: [new winston.transports.File({ filename: ${JSON.stringify(filename)}, handleExceptions: true })]
      });
      setImmediate(() => { throw new Error('crash-from-test'); });
    `;

    // The race is timing dependent, so repeat to make an unfixed build fail reliably.
    for (let i = 0; i < 5; i++) {
      fs.rmSync(filename, { force: true });
      const result = spawnSync(process.execPath, ['-e', script]);
      assert.strictEqual(result.status, 1);
      assert.ok(
        fs.readFileSync(filename, 'utf8').includes('crash-from-test'),
        `exception was not written to the file (run ${i})`
      );
    }
  });
});
