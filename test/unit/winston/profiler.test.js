/*
 * profiler.js: Tests for exception simple profiling.
 *
 * (C) 2010 Charlie Robbins
 * MIT LICENSE
 *
 */

const assume = require('assume');
const Logger = require('../../../lib/winston/logger');
const Profiler = require('../../../lib/winston/profiler');
const { PassThrough } = require('stream');
describe('Profiler', function () {
  it('new Profiler()', function () {
    assume(function () {
      new Profiler();
    }).throws('Logger is required for profiling');
  });

  it('.done({ info })', function (done) {
    const logger = new Logger();
    logger.write = function (info) {
      assume(info).is.an('object');
      assume(info.something).equals('ok');
      assume(info.level).equals('info');
      assume(info.durationMs).is.a('number');
      assume(info.message).equals('testing1');
      done();
    };
    var profiler = new Profiler(logger);
    setTimeout(function () {
      profiler.done({
        something: 'ok',
        level: 'info',
        message: 'testing1'
      });
    }, 200);
  });

  it('non logger object', function(){
    assume(function() {
      new Profiler(new Error('Unknown error'));
    }).throws('Logger is required for profiling');

    assume(function () {
      new Profiler({a:'b'});
    }).throws('Logger is required for profiling');

    assume(function(){
      new Profiler([1,2,3,4]);
    }).throws('Logger is required for profiling');

    assume(function () {
      new Profiler(new PassThrough());
    }).throws('Logger is required for profiling');

    assume(function () {
      new Profiler(2);
    }).throws('Logger is required for profiling');
    
    assume(function () {
      new Profiler('1');
    }).throws('Logger is required for profiling');
  })

  it('.done() includes logger defaultMeta', function (done) {
    const logger = new Logger({ defaultMeta: { service: 'user-service', env: 'test' }});
    logger.write = function (info) {
      assume(info.service).equals('user-service');
      assume(info.env).equals('test');
      assume(info.level).equals('info');
      assume(info.message).equals('testing-default-meta');
      assume(info.durationMs).is.a('number');
      done();
    };
    const profiler = logger.startTimer();
    profiler.done({ message: 'testing-default-meta' });
  });

  it('.done() with no args includes logger defaultMeta', function (done) {
    const logger = new Logger({ defaultMeta: { service: 'user-service' }});
    logger.write = function (info) {
      assume(info.service).equals('user-service');
      assume(info.level).equals('info');
      assume(info.durationMs).is.a('number');
      done();
    };
    const profiler = logger.startTimer();
    profiler.done();
  });

  it('.done() lets provided meta override defaultMeta without mutation', function (done) {
    const defaultMeta = { service: 'user-service', env: 'test', level: 'debug' };
    const meta = { service: 'audit-service', level: 'warn', message: 'testing-override' };
    const logger = new Logger({ defaultMeta });
    logger.write = function (info) {
      assume(info.service).equals('audit-service');
      assume(info.env).equals('test');
      assume(info.level).equals('warn');
      assume(info.message).equals('testing-override');
      assume(info.durationMs).is.a('number');
      assume(defaultMeta).deep.equals({ service: 'user-service', env: 'test', level: 'debug' });
      assume(meta).deep.equals({ service: 'audit-service', level: 'warn', message: 'testing-override' });
      done();
    };
    const profiler = logger.startTimer();
    profiler.done(meta);
  });

  it('.done(null) preserves defaultMeta without throwing', function (done) {
    const defaultMeta = { service: 'user-service' };
    const logger = new Logger({ defaultMeta });
    logger.write = function (info) {
      assume(info.service).equals('user-service');
      assume(info.level).equals('info');
      assume(info.durationMs).is.a('number');
      assume(defaultMeta).deep.equals({ service: 'user-service' });
      done();
    };
    const profiler = logger.startTimer();
    profiler.done(null);
  });

  it('.done() handles defaultMeta: null', function (done) {
    const logger = new Logger({ defaultMeta: null });
    logger.write = function (info) {
      assume(info.message).equals('no-default');
      assume(info.level).equals('info');
      assume(info.durationMs).is.a('number');
      done();
    };
    const profiler = logger.startTimer();
    profiler.done({ message: 'no-default' });
  });

  it('.done(err) preserves Error prototype and properties alongside defaultMeta', function (done) {
    const root = new Error('root');
    const err = new Error('boom', { cause: root });
    const logger = new Logger({ defaultMeta: { service: 'err-service' }});
    logger.write = function (info) {
      assume(info instanceof Error).equals(true);
      assume(info.service).equals('err-service');
      assume(info.message).equals('boom');
      assume(info.stack).equals(err.stack);
      assume(info.cause).equals(root);
      assume(info.level).equals('info');
      assume(info.durationMs).is.a('number');
      done();
    };
    const profiler = logger.startTimer();
    profiler.done(err);
  });

  it('logger.profile() includes defaultMeta and lets provided meta override it', function (done) {
    const defaultMeta = { service: 'user-service', env: 'test', message: 'default-msg' };
    const meta = { service: 'billing-service' };
    const logger = new Logger({ defaultMeta });
    logger.write = function (info) {
      assume(info.service).equals('billing-service');
      assume(info.env).equals('test');
      assume(info.level).equals('info');
      assume(info.message).equals('job');
      assume(info.durationMs).is.a('number');
      assume(defaultMeta).deep.equals({ service: 'user-service', env: 'test', message: 'default-msg' });
      assume(meta).deep.equals({ service: 'billing-service' });
      done();
    };
    logger.profile('job');
    logger.profile('job', meta);
  });

  it('logger.profile() with no meta keeps id message alongside defaultMeta', function (done) {
    const defaultMeta = { service: 'user-service', message: 'default-msg' };
    const logger = new Logger({ defaultMeta });
    logger.write = function (info) {
      assume(info.service).equals('user-service');
      assume(info.message).equals('bg-job');
      assume(info.level).equals('info');
      assume(info.durationMs).is.a('number');
      done();
    };
    logger.profile('bg-job');
    logger.profile('bg-job');
  });

  it('logger.profile(id, null) preserves defaultMeta without throwing', function (done) {
    const logger = new Logger({ defaultMeta: { service: 'user-service' }});
    logger.write = function (info) {
      assume(info.service).equals('user-service');
      assume(info.message).equals('null-job');
      assume(info.level).equals('info');
      assume(info.durationMs).is.a('number');
      done();
    };
    logger.profile('null-job');
    logger.profile('null-job', null);
  });

  it('child logger preserves Error and merges defaultMeta and child meta', function (done) {
    const err = new Error('child-boom');
    const parent = new Logger({ defaultMeta: { service: 'parent-svc' }});
    parent.write = function (info) {
      assume(info instanceof Error).equals(true);
      assume(info.service).equals('parent-svc');
      assume(info.requestId).equals('req-1');
      assume(info.message).equals('child-boom');
      assume(info.stack).equals(err.stack);
      assume(info.durationMs).is.a('number');
      done();
    };
    const child = parent.child({ requestId: 'req-1' });
    child.startTimer().done(err);
  });
});
