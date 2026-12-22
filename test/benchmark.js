'use strict';

const { once } = require('events');
const { performance } = require('perf_hooks');
const { Writable } = require('stream');
const winston = require('../lib/winston');

const iterations = Number(process.argv[2] || 20000);
if (!Number.isSafeInteger(iterations) || iterations <= 0) {
  throw new Error('Benchmark iterations must be a positive integer');
}

function endAndWait(stream) {
  const finished = once(stream, 'finish');
  stream.end();
  return finished;
}

async function measure(testCase, count) {
  let writes = 0;
  const sink = new Writable({
    write(chunk, encoding, callback) {
      writes++;
      callback();
    }
  });
  const logger = winston.createLogger({
    level: 'info',
    format: testCase.format(),
    transports: [new winston.transports.Stream({ stream: sink })]
  });

  const start = performance.now();
  for (let i = 0; i < count; i++) {
    logger[testCase.level]('request finished', { status: 200, requestId: i });
  }
  await endAndWait(logger);
  await endAndWait(sink);
  // Stream transport emits logged via setImmediate. Drain those callbacks too.
  await new Promise(resolve => setImmediate(resolve));
  const elapsed = performance.now() - start;
  const expectedWrites = testCase.level === 'debug' ? 0 : count;
  if (writes !== expectedWrites) {
    throw new Error(`Expected ${expectedWrites} stream writes, received ${writes}`);
  }
  return elapsed;
}

async function main() {
  const cases = [
    { name: 'json metadata', level: 'info', format: winston.format.json },
    { name: 'simple metadata', level: 'info', format: winston.format.simple },
    { name: 'filtered debug', level: 'debug', format: winston.format.json }
  ];
  console.log(`${process.version} ${process.platform}/${process.arch}, ${iterations} iterations per sample`);
  for (const testCase of cases) {
    await measure(testCase, Math.min(iterations, 1000));
    const samples = [];
    for (let i = 0; i < 3; i++) {
      samples.push(await measure(testCase, iterations));
    }
    samples.sort((a, b) => a - b);
    const median = samples[1];
    console.log(`${testCase.name}: ${Math.round(iterations * 1000 / median)} ops/sec (median of 3)`);
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
