/*
 * logger.test.js: Tests for instances of the winston Logger
 *
 * (C) 2010 Charlie Robbins
 * MIT LICENSE
 *
 */

'use strict';

const assume = require('assume');
const path = require('path');
const { EOL } = require('os');
const isStream = require('is-stream');
const stdMocks = require('std-mocks');
const { MESSAGE, SPLAT } = require('triple-beam');
const winston = require('../../../lib/winston');
const TransportStream = require('winston-transport');
const format = require('../../../lib/winston').format;
const helpers = require('../../helpers');
const mockTransport = require('../../helpers/mocks/mock-transport');
const testLogFixturesPath = path.join(__dirname, '..', '..', 'fixtures', 'logs');

describe('Logger Instance', function () {
  describe('Configuration', function () {
    it('.configure()', function () {
      let logger = winston.createLogger({
        transports: [new winston.transports.Console()]
      });

      assume(logger.transports.length).equals(1);
      assume(logger.transports[0].name).equals('console');

      logger.configure();

      assume(logger.transports.length).equals(0);
    });

    it('.configure({ transports })', function () {
      let logger = winston.createLogger();

      assume(logger.transports.length).equals(0);

      logger.configure({
        transports: [new winston.transports.Console()]
      });

      assume(logger.transports.length).equals(1);
      assume(logger.transports[0].name).equals('console');
    });

    it('.configure({ transports, format })', function () {
      let logger = winston.createLogger(),
          format = logger.format;

      assume(logger.transports.length).equals(0);

      logger.configure({
        transports: [new winston.transports.Console()],
        format: winston.format.json()
      });

      assume(logger.transports.length).equals(1);
      assume(logger.transports[0].name).equals('console');
      assume(logger.format).not.equals(format);
    });
  });

  describe('Get Highest Log Level', function () {
    it('should return the highest log level', function () {
      let logger = winston.createLogger();

      const highestLogLevel = logger.getHighestLogLevel();

      assume(highestLogLevel).equals(2);
    });
  });

  describe('Is Log Level Enabled', function () {
    const defaultLevelTestCases = [
      'error',
      'warn',
      'info',
      'http',
      'verbose',
      'debug',
      'silly'
    ];

    it.each(defaultLevelTestCases)('should indicate "%s" level is enabled if logger is constructed with that level', function (level) {
      let logger = winston.createLogger({level});

      const isLevelEnabled = logger.isLevelEnabled(level);

      assume(isLevelEnabled).to.be.true();
    });

    it('should only enable levels "info" and above by default', function () {
      let logger = winston.createLogger();

      const isHttpEnabled = logger.isLevelEnabled('http');
      const isInfoEnabled = logger.isLevelEnabled('info');
      const isWarnEnabled = logger.isLevelEnabled('warn');
      const isErrorEnabled = logger.isLevelEnabled('error');

      assume(isHttpEnabled).to.be.false();
      assume(isInfoEnabled).to.be.true();
      assume(isWarnEnabled).to.be.true();
      assume(isErrorEnabled).to.be.true();
    });

    const invalidLevelTestCases = [
      null,
      undefined
    ];
    it.each(invalidLevelTestCases)('should indicate "%s" level is not enabled', function (level) {
      let logger = winston.createLogger();

      const isLevelEnabled = logger.isLevelEnabled(level);

      assume(isLevelEnabled).to.be.false();
    });

    it('should indicate all levels are disabled if configured with a level of null', function () {
      const logger = winston.createLogger({ level: null });

      const levelEnabledResults = [];
      levelEnabledResults.push(logger.isLevelEnabled('silly'));
      levelEnabledResults.push(logger.isLevelEnabled('debug'));
      levelEnabledResults.push(logger.isLevelEnabled('verbose'));
      levelEnabledResults.push(logger.isLevelEnabled('http'));
      levelEnabledResults.push(logger.isLevelEnabled('info'));
      levelEnabledResults.push(logger.isLevelEnabled('warn'));
      levelEnabledResults.push(logger.isLevelEnabled('error'));

      const isEveryLevelDisabled = levelEnabledResults.every(result => result === false);
      assume(isEveryLevelDisabled).to.be.true();
    });
  });

  describe('Transports', function() {
    describe('add', function () {
      it('should throw error when adding an invalid transport', function () {
        let logger = winston.createLogger();
        assume(function () {
          logger.add(5);
        }).throws(/invalid transport/i);
      });

      it('should add the expected transport', function (done) {
        let logger = winston.createLogger();
        let expected = {message: 'foo', level: 'info'};
        let transport = new TransportStream({
          log: function (info) {
            assume(info.message).equals('foo');
            assume(info.level).equals('info');
            assume(JSON.parse(info[MESSAGE])).deep.equals({level: 'info', message: 'foo'});
            done();
          }
        });

        logger.add(transport);
        logger.log(expected);
      });

      it('should allow adding multiple transports', function () {
        let transports = [
          new winston.transports.File({
            name: 'filelog-info.log',
            filename: path.join(testLogFixturesPath, 'filelog-info.log'),
            level: 'info'
          }),
          new winston.transports.File({
            name: 'filelog-error.log',
            filename: path.join(testLogFixturesPath, 'filelog-error.log'),
            level: 'error'
          })
        ];
        let logger = winston.createLogger({
          transports: transports
        });

        assume(logger.transports.length).equals(2);
        assume(logger.transports.map(function (wrap) {
          return wrap.transport || wrap;
        })).deep.equals(transports);
      });
    });

    describe('remove', function () {
      it('should do nothing if transport was not added', function () {
        let transports = [
          new winston.transports.Console(),
          new winston.transports.File({filename: path.join(testLogFixturesPath, 'filelog.log')})
        ];

        let logger = winston.createLogger({transports: transports})
            .remove(new winston.transports.Console());

        assume(logger.transports.length).equals(2);
        assume(logger.transports.map(function (wrap) {
          // Unwrap LegacyTransportStream instances
          return wrap.transport || wrap;
        })).deep.equals(transports);
      });

      it('should remove transport when matching one is found', function () {
        let transports = [
          new winston.transports.Console(),
          new winston.transports.File({filename: path.join(testLogFixturesPath, 'filelog.log')})
        ];

        let logger = winston.createLogger({transports: transports});

        assume(logger.transports.length).equals(2);
        logger.remove(transports[0]);
        assume(logger.transports.length).equals(1);
        assume(logger.transports[0]).equals(transports[1]);
      });

      it('should remove specified logger even when duplicate exists', function () {
        let transports = [
          new winston.transports.File({
            name: 'filelog-info.log',
            filename: path.join(testLogFixturesPath, 'filelog-info.log'),
            level: 'info'
          }),
          new winston.transports.File({
            name: 'filelog-error.log',
            filename: path.join(testLogFixturesPath, 'filelog-error.log'),
            level: 'error'
          })
        ];
        let logger = winston.createLogger({
          transports: transports
        });

        logger.remove(transports[0]);
        assume(logger.transports.length).equals(1);
        assume(logger.transports[0]).equals(transports[1]);
      });
    });

    describe('clear', function () {
      it('should do nothing when no transports exist', function () {
        let logger = winston.createLogger();
        assume(logger.transports.length).equals(0);
        logger.clear();
        assume(logger.transports.length).equals(0);
      });

      it('should remove all transports', function () {
        let logger = winston.createLogger({
          transports: [new winston.transports.Console()]
        });

        assume(logger.transports.length).equals(1);
        logger.clear();
        assume(logger.transports.length).equals(0);
      });
    });

    describe('stream', function () {
      it('should return a log stream for all transports', function () {
        let logger = winston.createLogger();
        let outStream = logger.stream();

        assume(isStream(outStream)).true();
      });
    });
  });

  describe('Log Levels', function () {
    it('report unknown levels', function () {
      const consoleErrorSpy = jest.spyOn(console, 'error');
      let logger = winston.createLogger();

      logger.log({ message: 'foo', level: 'bar' });

      assume(consoleErrorSpy.mock.calls[0]).deep.equals(['[winston] Unknown logger level: %s', 'bar']);
    });

    it('.<level>()', function (done) {
      let logger = helpers.createLogger(function (info) {
        assume(info).is.an('object');
        assume(info.level).equals('info');
        assume(info.message).is.a('string');
        assume(info[MESSAGE]).is.a('string');
        assume(info.message).equals('');
        assume(JSON.parse(info[MESSAGE])).deep.equals({
          level: 'info',
          message: ''
        });

        done();
      });

      logger.info();
      logger.info('');
    });

    it('default levels', function (done) {
      let logger = winston.createLogger();
      let expected = {message: 'foo', level: 'debug'};

      function logLevelTransport(level) {
        return new TransportStream({
          level: level,
          log: function (obj) {
            if (level === 'info') {
              assume(obj).equals(undefined, 'Transport on level info should never be called');
            }

            assume(obj.message).equals('foo');
            assume(obj.level).equals('debug');
            assume(JSON.parse(obj[MESSAGE])).deep.equals({level: 'debug', message: 'foo'});
            done();
          }
        });
      }

      assume(logger.info).is.a('function');
      assume(logger.debug).is.a('function');

      logger
          .add(logLevelTransport('info'))
          .add(logLevelTransport('debug'))
          .log(expected);
    });

    it('custom levels', function (done) {
      let logger = winston.createLogger({
        levels: {
          bad: 0,
          test: 1,
          ok: 2
        }
      });

      let expected = {message: 'foo', level: 'test'};

      function filterLevelTransport(level) {
        return new TransportStream({
          level: level,
          log: function (obj) {
            if (level === 'bad') {
              assume(obj).equals(undefined, 'transport on level "bad" should never be called');
            }

            assume(obj.message).equals('foo');
            assume(obj.level).equals('test');
            assume(JSON.parse(obj[MESSAGE])).deep.equals({level: 'test', message: 'foo'});
            done();
          }
        });
      }

      assume(logger.bad).is.a('function');
      assume(logger.test).is.a('function');
      assume(logger.ok).is.a('function');

      logger
          .add(filterLevelTransport('bad'))
          .add(filterLevelTransport('ok'))
          .log(expected);
    });

    it('sets transports levels', done => {
      let logger;
      const transport = new TransportStream({
        log(obj) {
          if (obj.level === 'info') {
            assume(obj).equals(undefined, 'Transport on level info should never be called');
          }

          assume(obj.message).equals('foo');
          assume(obj.level).equals('error');
          assume(JSON.parse(obj[MESSAGE])).deep.equals({level: 'error', message: 'foo'});
          done();
        }
      });

      // Begin our test in the next tick after the pipe event is
      // emitted from the transport.
      transport.once('pipe', () => setImmediate(() => {
        const expectedError = {message: 'foo', level: 'error'};
        const expectedInfo = {message: 'bar', level: 'info'};

        assume(logger.error).is.a('function');
        assume(logger.info).is.a('function');

        // Set the level
        logger.level = 'error';

        // Log the messages. "info" should never arrive.
        logger
            .log(expectedInfo)
            .log(expectedError);
      }));

      logger = winston.createLogger({
        transports: [transport]
      });
    });

    describe('Log Levels Enabled', function () {
      it('default levels', function () {
        let logger = winston.createLogger({
          level: 'verbose',
          levels: winston.config.npm.levels,
          transports: [new winston.transports.Console()]
        });

        assume(logger.getHighestLogLevel).is.a('function');
        assume(logger.getHighestLogLevel()).equals(4);

        assume(logger.isLevelEnabled).is.a('function');

        assume(logger.isErrorEnabled).is.a('function');
        assume(logger.isWarnEnabled).is.a('function');
        assume(logger.isInfoEnabled).is.a('function');
        assume(logger.isVerboseEnabled).is.a('function');
        assume(logger.isDebugEnabled).is.a('function');
        assume(logger.isSillyEnabled).is.a('function');

        assume(logger.isLevelEnabled('error')).true();
        assume(logger.isLevelEnabled('warn')).true();
        assume(logger.isLevelEnabled('info')).true();
        assume(logger.isLevelEnabled('verbose')).true();
        assume(logger.isLevelEnabled('debug')).false();
        assume(logger.isLevelEnabled('silly')).false();

        assume(logger.isErrorEnabled()).true();
        assume(logger.isWarnEnabled()).true();
        assume(logger.isInfoEnabled()).true();
        assume(logger.isVerboseEnabled()).true();
        assume(logger.isDebugEnabled()).false();
        assume(logger.isSillyEnabled()).false();
      });

      it('default levels, transport override', function () {
        let transport = new winston.transports.Console();
        transport.level = 'debug';

        let logger = winston.createLogger({
          level: 'info',
          levels: winston.config.npm.levels,
          transports: [transport]
        });

        assume(logger.getHighestLogLevel).is.a('function');
        assume(logger.getHighestLogLevel()).equals(5);

        assume(logger.isLevelEnabled).is.a('function');

        assume(logger.isErrorEnabled).is.a('function');
        assume(logger.isWarnEnabled).is.a('function');
        assume(logger.isInfoEnabled).is.a('function');
        assume(logger.isVerboseEnabled).is.a('function');
        assume(logger.isDebugEnabled).is.a('function');
        assume(logger.isSillyEnabled).is.a('function');

        assume(logger.isLevelEnabled('error')).true();
        assume(logger.isLevelEnabled('warn')).true();
        assume(logger.isLevelEnabled('info')).true();
        assume(logger.isLevelEnabled('verbose')).true();
        assume(logger.isLevelEnabled('debug')).true();
        assume(logger.isLevelEnabled('silly')).false();

        assume(logger.isErrorEnabled()).true();
        assume(logger.isWarnEnabled()).true();
        assume(logger.isInfoEnabled()).true();
        assume(logger.isVerboseEnabled()).true();
        assume(logger.isDebugEnabled()).true();
        assume(logger.isSillyEnabled()).false();
      });

      it('default levels, no transports', function () {
        let logger = winston.createLogger({
          level: 'verbose',
          levels: winston.config.npm.levels,
          transports: []
        });

        assume(logger.getHighestLogLevel).is.a('function');
        assume(logger.getHighestLogLevel()).equals(4);

        assume(logger.isLevelEnabled).is.a('function');

        assume(logger.isErrorEnabled).is.a('function');
        assume(logger.isWarnEnabled).is.a('function');
        assume(logger.isInfoEnabled).is.a('function');
        assume(logger.isVerboseEnabled).is.a('function');
        assume(logger.isDebugEnabled).is.a('function');
        assume(logger.isSillyEnabled).is.a('function');

        assume(logger.isLevelEnabled('error')).true();
        assume(logger.isLevelEnabled('warn')).true();
        assume(logger.isLevelEnabled('info')).true();
        assume(logger.isLevelEnabled('verbose')).true();
        assume(logger.isLevelEnabled('debug')).false();
        assume(logger.isLevelEnabled('silly')).false();

        assume(logger.isErrorEnabled()).true();
        assume(logger.isWarnEnabled()).true();
        assume(logger.isInfoEnabled()).true();
        assume(logger.isVerboseEnabled()).true();
        assume(logger.isDebugEnabled()).false();
        assume(logger.isSillyEnabled()).false();
      });

      it('custom levels', function () {
        let logger = winston.createLogger({
          level: 'test',
          levels: {
            bad: 0,
            test: 1,
            ok: 2
          },
          transports: [new winston.transports.Console()]
        });

        assume(logger.getHighestLogLevel).is.a('function');
        assume(logger.getHighestLogLevel()).equals(1);

        assume(logger.isLevelEnabled).is.a('function');

        assume(logger.isBadEnabled).is.a('function');
        assume(logger.isTestEnabled).is.a('function');
        assume(logger.isOkEnabled).is.a('function');

        assume(logger.isLevelEnabled('bad')).true();
        assume(logger.isLevelEnabled('test')).true();
        assume(logger.isLevelEnabled('ok')).false();

        assume(logger.isBadEnabled()).true();
        assume(logger.isTestEnabled()).true();
        assume(logger.isOkEnabled()).false();
      });

      it('custom levels, no transports', function () {
        let logger = winston.createLogger({
          level: 'test',
          levels: {
            bad: 0,
            test: 1,
            ok: 2
          },
          transports: []
        });

        assume(logger.getHighestLogLevel).is.a('function');
        assume(logger.getHighestLogLevel()).equals(1);

        assume(logger.isLevelEnabled).is.a('function');

        assume(logger.isBadEnabled).is.a('function');
        assume(logger.isTestEnabled).is.a('function');
        assume(logger.isOkEnabled).is.a('function');

        assume(logger.isLevelEnabled('bad')).true();
        assume(logger.isLevelEnabled('test')).true();
        assume(logger.isLevelEnabled('ok')).false();

        assume(logger.isBadEnabled()).true();
        assume(logger.isTestEnabled()).true();
        assume(logger.isOkEnabled()).false();
      });

      it('custom levels, transport override', function () {
        let transport = new winston.transports.Console();
        transport.level = 'ok';

        let logger = winston.createLogger({
          level: 'bad',
          levels: {
            bad: 0,
            test: 1,
            ok: 2
          },
          transports: [transport]
        });

        assume(logger.getHighestLogLevel).is.a('function');
        assume(logger.getHighestLogLevel()).equals(2);

        assume(logger.isLevelEnabled).is.a('function');

        assume(logger.isBadEnabled).is.a('function');
        assume(logger.isTestEnabled).is.a('function');
        assume(logger.isOkEnabled).is.a('function');

        assume(logger.isLevelEnabled('bad')).true();
        assume(logger.isLevelEnabled('test')).true();
        assume(logger.isLevelEnabled('ok')).true();

        assume(logger.isBadEnabled()).true();
        assume(logger.isTestEnabled()).true();
        assume(logger.isOkEnabled()).true();
      });
    })
  });

  describe('Transport Events', function () {
    it(`'finish' event awaits transports to emit 'finish'`, function (done) {
      const transports = [
        new TransportStream({
          log: function () {
          }
        }),
        new TransportStream({
          log: function () {
          }
        }),
        new TransportStream({
          log: function () {
          }
        })
      ];

      const finished = [];
      const logger = winston.createLogger({transports});

      // Assert each transport emits finish
      transports.forEach((transport, i) => {
        transport.on('finish', () => finished[i] = true);
      });

      // Manually end the last transport to simulate mixed
      // finished state
      transports[2].end();

      // Assert that all transport 'finish' events have been
      // emitted when the logger emits 'finish'.
      logger.on('finish', function () {
        assume(finished[0]).true();
        assume(finished[1]).true();
        assume(finished[2]).true();
        done();
      });

      setImmediate(() => logger.end());
    });

    it('error', (done) => {
      const consoleTransport = new winston.transports.Console();
      const logger = winston.createLogger({
        transports: [consoleTransport]
      });

      logger.on('error', (err, transport) => {
        assume(err).instanceOf(Error);
        assume(transport).is.an('object');
        done();
      });
      consoleTransport.emit('error', new Error());
    });

    it('warn', (done) => {
      const consoleTransport = new winston.transports.Console();
      const logger = winston.createLogger({
        transports: [consoleTransport]
      });

      logger.on('warn', (err, transport) => {
        assume(err).instanceOf(Error);
        assume(transport).is.an('object');
        done();
      });
      consoleTransport.emit('warn', new Error());
    });
  })

  describe('Formats', function () {
    it(`rethrows errors from user-defined formats`, function () {
      stdMocks.use();
      const logger = winston.createLogger({
        transports: [new winston.transports.Console()],
        format: winston.format.printf((info) => {
          // Set a trap.
          if (info.message === 'ENDOR') {
            throw new Error('ITS A TRAP!');
          }

          return info.message;
        })
      });

      // Trigger the trap.  Swallow the error so processing continues.
      try {
        logger.info('ENDOR');
      } catch (err) {
        assume(err.message).equals('ITS A TRAP!');
      }

      const expected = [
        'Now witness the power of the fully armed and operational logger',
        'Consider the philosophical and metaphysical – BANANA BANANA BANANA',
        'I was god once. I saw – you were doing well until everyone died.'
      ];

      expected.forEach(msg => logger.info(msg));

      stdMocks.restore();
      const actual = stdMocks.flush();
      assume(actual.stdout).deep.equals(expected.map(msg => `${msg}${EOL}`));
      assume(actual.stderr).deep.equals([]);
    });
  })

  describe('Profiling', function () {
    it('ending profiler with object argument should be included in output', function (done) {
      let logger = helpers.createLogger(function (info) {
        assume(info).is.an('object');
        assume(info.something).equals('ok');
        assume(info.level).equals('info');
        assume(info.durationMs).is.a('number');
        assume(info.message).equals('testing1');
        assume(info[MESSAGE]).is.a('string');
        done();
      });

      logger.profile('testing1');
      setTimeout(function () {
        logger.profile('testing1', {
          something: 'ok',
          level: 'info'
        })
      }, 100);
    });

    // TODO: Revisit if this is a valid test
    it('calling profile with a callback function should not make a difference', function (done) {
      let logger = helpers.createLogger(function (info) {
        assume(info).is.an('object');
        assume(info.something).equals('ok');
        assume(info.level).equals('info');
        assume(info.durationMs).is.a('number');
        assume(info.message).equals('testing2');
        assume(info[MESSAGE]).is.a('string');
        done();
      });

      logger.profile('testing2', function () {
        done(new Error('Unexpected callback invoked'));
      });

      setTimeout(function () {
        logger.profile('testing2', {
          something: 'ok',
          level: 'info'
        })
      }, 100);
    });

    it('should stop a timer when `done` is called on it', function (done) {
      let logger = helpers.createLogger(function (info) {
        assume(info).is.an('object');
        assume(info.something).equals('ok');
        assume(info.level).equals('info');
        assume(info.durationMs).is.a('number');
        assume(info.message).equals('testing1');
        assume(info[MESSAGE]).is.a('string');
        done();
      });

      let timer = logger.startTimer();
      setTimeout(function () {
        timer.done({
          message: 'testing1',
          something: 'ok',
          level: 'info'
        });
      }, 100);
    });
  });

  // TODO: Revisit to improve these
  describe('Logging non-primitive data types', function () {
    describe('.log', function () {
      it(`.log(new Error()) uses Error instance as info`, function (done) {
        const err = new Error('test');
        err.level = 'info';

        const logger = helpers.createLogger(function (info) {
          assume(info).instanceOf(Error);
          assume(info).equals(err);
          done();
        });

        logger.log(err);
      });

      it(`.info('Hello') preserve meta without splat format`, function (done) {
        const logged = [];
        const logger = helpers.createLogger(function (info, enc, next) {
          logged.push(info);
          assume(info.label).equals('world');
          next();

          if (logged.length === 1) done();
        });

        logger.info('Hello', {label: 'world'});
      });

      it(`.info('Hello %d') does not mutate unnecessarily with string interpolation tokens`, function (done) {
        const logged = [];
        const logger = helpers.createLogger(function (info, enc, next) {
          logged.push(info);
          assume(info.label).equals(undefined);
          next();

          if (logged.length === 1) done();
        });

        logger.info('Hello %j', {label: 'world'}, {extra: true});
      });

      it(`.info('Hello') and .info('Hello %d') preserve meta with splat format`, function (done) {
        const logged = [];
        const logger = helpers.createLogger(function (info, enc, next) {
          logged.push(info);
          assume(info.label).equals('world');
          next();

          if (logged.length === 2) done();
        }, format.splat());

        logger.info('Hello', {label: 'world'});
        logger.info('Hello %d', 100, {label: 'world'});
      });
    });

    describe('.info', function () {
      it('.info(undefined) creates info with { message: undefined }', function (done) {
        const logger = helpers.createLogger(function (info) {
          assume(info.message).equals(undefined);
          done();
        });

        logger.info(undefined);
      });

      it('.info(null) creates info with { message: null }', function (done) {
        const logger = helpers.createLogger(function (info) {
          assume(info.message).equals(null);
          done();
        });

        logger.info(null);
      });

      it('.info(new Error()) uses Error instance as info', function (done) {
        const err = new Error('test');
        const logger = helpers.createLogger(function (info) {
          assume(info).instanceOf(Error);
          assume(info).equals(err);
          done();
        });

        logger.info(err);
      });

      it.todo(`https://github.com/winstonjs/winston/issues/2103`);
    });
  });

  describe('Metadata Precedence', function () {
    describe('Should support child loggers & defaultMeta', () => {
      it('sets child meta for text messages correctly', (done) => {
        const assertFn = ((msg) => {
          assume(msg.level).equals('info');
          assume(msg.message).equals('dummy message');
          assume(msg.requestId).equals('451');
          done();
        });

        const logger = winston.createLogger({
          transports: [
            mockTransport.createMockTransport(assertFn)
          ]
        });

        const childLogger = logger.child({requestId: '451'});
        childLogger.info('dummy message');
      });

      it('sets child meta for json messages correctly', (done) => {
        const assertFn = ((msg) => {
          assume(msg.level).equals('info');
          assume(msg.message.text).equals('dummy');
          assume(msg.requestId).equals('451');
          done();
        });

        const logger = winston.createLogger({
          transports: [
            mockTransport.createMockTransport(assertFn)
          ]
        });

        const childLogger = logger.child({requestId: '451'});
        childLogger.info({text: 'dummy'});
      });

      it('merges child and provided meta correctly', (done) => {
        const assertFn = ((msg) => {
          assume(msg.level).equals('info');
          assume(msg.message).equals('dummy message');
          assume(msg.service).equals('user-service');
          assume(msg.requestId).equals('451');
          done();
        });

        const logger = winston.createLogger({
          transports: [
            mockTransport.createMockTransport(assertFn)
          ]
        });

        const childLogger = logger.child({service: 'user-service'});
        childLogger.info('dummy message', {requestId: '451'});
      });

      it('provided meta take precedence over defaultMeta', (done) => {
        const assertFn = ((msg) => {
          assume(msg.level).equals('info');
          assume(msg.message).equals('dummy message');
          assume(msg.service).equals('audit-service');
          assume(msg.requestId).equals('451');
          done();
        });

        const logger = winston.createLogger({
          defaultMeta: {service: 'user-service'},
          transports: [
            mockTransport.createMockTransport(assertFn)
          ]
        });

        logger.info('dummy message', {
          requestId: '451',
          service: 'audit-service'
        });
      });

      it('provided meta take precedence over child meta', (done) => {
        const assertFn = ((msg) => {
          assume(msg.level).equals('info');
          assume(msg.message).equals('dummy message');
          assume(msg.service).equals('audit-service');
          assume(msg.requestId).equals('451');
          done();
        });

        const logger = winston.createLogger({
          transports: [
            mockTransport.createMockTransport(assertFn)
          ]
        });

        const childLogger = logger.child({service: 'user-service'});
        childLogger.info('dummy message', {
          requestId: '451',
          service: 'audit-service'
        });
      });

      it('handles error stack traces in child loggers correctly', (done) => {
        const assertFn = ((msg) => {
          assume(msg.level).equals('error');
          assume(msg.message).equals('dummy error');
          assume(msg.stack).includes('logger.test.js');
          assume(msg.service).equals('user-service');
          assume(msg.cause.message).equals('dummy error cause');
          assume(msg.cause.stack).includes('logger.test.js');
          done();
        });

        const logger = winston.createLogger({
          transports: [
            mockTransport.createMockTransport(assertFn)
          ]
        });

        const childLogger = logger.child({service: 'user-service'});
        childLogger.error(Error('dummy error', { cause: Error('dummy error cause') }));
      });

it('preserves prototype of info object in child logger', (done) => {
        class CustomError extends Error {
          constructor(message) {
            super(message);
            this.custom = true;
          }
        }

        const assertFn = ((msg) => {
          assume(msg.level).equals('error');
          assume(msg.custom).is.true();
          assume(msg.requestId).equals('123');
          done();
        });

        const logger = winston.createLogger({
          transports: [
            mockTransport.createMockTransport(assertFn)
          ]
        });

        const childLogger = logger.child({ requestId: '123' });
        childLogger.error(new CustomError('custom error'));
      });

      it('defaultMeta() autobinds correctly', (done) => {
        const logger = helpers.createLogger(info => {
          assume(info.message).equals('test');
          done();
        });

        const log = logger.info;
        log('test');
      });
    });
  });

  describe('Backwards Compatability', function () {
    describe('Winston V2 Log', function () {
      it('.log(level, message)', function (done) {
        let logger = helpers.createLogger(function (info) {
          assume(info).is.an('object');
          assume(info.level).equals('info');
          assume(info.message).equals('Some super awesome log message');
          assume(info[MESSAGE]).is.a('string');
          done();
        });

        logger.log('info', 'Some super awesome log message')
      });

      it(`.log(level, undefined) creates info with { message: undefined }`, function (done) {
        const logger = helpers.createLogger(function (info) {
          assume(info.message).equals(undefined);
          done();
        });

        logger.log('info', undefined);
      });

      it(`.log(level, null) creates info with { message: null }`, function (done) {
        const logger = helpers.createLogger(function (info) {
          assume(info.message).equals(null);
          done();
        });

        logger.log('info', null);
      });

      it(`.log(level, new Error()) uses Error instance as info`, function (done) {
        const err = new Error('test');
        const logger = helpers.createLogger(function (info) {
          assume(info).instanceOf(Error);
          assume(info).equals(err);
          done();
        });

        logger.log('info', err);
      });

      it('.log(level, message, meta)', function (done) {
        let meta = {one: 2};
        let logger = helpers.createLogger(function (info) {
          assume(info).is.an('object');
          assume(info.level).equals('info');
          assume(info.message).equals('Some super awesome log message');
          assume(info.one).equals(2);
          assume(info[MESSAGE]).is.a('string');
          done();
        });

        logger.log('info', 'Some super awesome log message', meta);
      });

      it('.log(level, formatStr, ...splat)', function (done) {
        const format = winston.format.combine(
            winston.format.splat(),
            winston.format.printf(info => `${info.level}: ${info.message}`)
        );

        let logger = helpers.createLogger(function (info) {
          assume(info).is.an('object');
          assume(info.level).equals('info');
          assume(info.message).equals('100% such wow {"much":"javascript"}');
          assume(info[SPLAT]).deep.equals([100, 'wow', {much: 'javascript'}]);
          assume(info[MESSAGE]).equals('info: 100% such wow {"much":"javascript"}');
          done();
        }, format);

        logger.log('info', '%d%% such %s %j', 100, 'wow', {much: 'javascript'});
      });

      it('.log(level, formatStr, ...splat, meta)', function (done) {
        const format = winston.format.combine(
            winston.format.splat(),
            winston.format.printf(info => `${info.level}: ${info.message} ${JSON.stringify({thisIsMeta: info.thisIsMeta})}`)
        );

        let logger = helpers.createLogger(function (info) {
          assume(info).is.an('object');
          assume(info.level).equals('info');
          assume(info.message).equals('100% such wow {"much":"javascript"}');
          assume(info[SPLAT]).deep.equals([100, 'wow', {much: 'javascript'}]);
          assume(info.thisIsMeta).true();
          assume(info[MESSAGE]).equals('info: 100% such wow {"much":"javascript"} {"thisIsMeta":true}');
          done();
        }, format);

        logger.log('info', '%d%% such %s %j', 100, 'wow', {much: 'javascript'}, {thisIsMeta: true});
      });

      it(`.log(level, new Error()) creates info with error cause`, function (done) {
        const errCause = new Error("error cause");
        const err = new Error('test', { cause: errCause });
        const logger = helpers.createLogger(function (info) {
          assume(info).instanceOf(Error);
          assume(info).equals(err);
          assume(info.cause).equals(errCause)
          done();
        });

        logger.log('info', err);
      });
    });
  });
});

describe('Lazy Logging', function () {
  it('should NOT invoke function when log level is disabled', function () {
    let invoked = false;
    const logger = winston.createLogger({
      level: 'info',
      transports: [new winston.transports.Console()]
    });

    logger.debug(() => {
      invoked = true;
      return 'This should not be logged';
    });

    assume(invoked).to.be.false();
  });

  it('should invoke function when log level is enabled', function (done) {
    let invoked = false;
    const logger = helpers.createLogger(function (info) {
      assume(invoked).to.be.true();
      assume(info.message).equals('Function was called');
      assume(info.level).equals('debug');
      done();
    });

    logger.level = 'debug';

    logger.debug(() => {
      invoked = true;
      return 'Function was called';
    });
  });

  it('should support lazy logging with info level', function (done) {
    let errorCalled = false;
    let debugCalled = false;
    const logger = winston.createLogger({
      level: 'info',
      transports: [
        new TransportStream({
          log: function (info) {
            if (info.level === 'error') {
              errorCalled = true;
              assume(info.message).equals('Error message');
            }
            done();
          }
        })
      ]
    });

    // debug should NOT be called
    logger.debug(() => {
      debugCalled = true;
      return 'Debug should not be called';
    });

    // error SHOULD be called
    logger.error(() => 'Error message');

    assume(debugCalled).to.be.false();
    assume(errorCalled).to.be.true();
  });

  it('should handle function returning undefined as empty string', function (done) {
    const logger = helpers.createLogger(function (info) {
      assume(info.message).equals('');
      done();
    });

    logger.level = 'info';
    logger.info(() => undefined);
  });

  it('should preserve hot-path optimization for single string argument', function (done) {
    const logger = helpers.createLogger(function (info) {
      assume(info.message).equals('Regular string message');
      assume(info.level).equals('info');
      done();
    });

    logger.info('Regular string message');
  });

  it('should preserve hot-path optimization for single object argument', function (done) {
    const logger = helpers.createLogger(function (info) {
      assume(info.message).equals('Object message');
      assume(info.level).equals('info');
      assume(info.customField).equals('customValue');
      done();
    });

    logger.info({ message: 'Object message', customField: 'customValue' });
  });

  it('should be backwards compatible with string + metadata', function (done) {
    const logger = helpers.createLogger(function (info) {
      assume(info.message).equals('Message with metadata');
      assume(info.level).equals('info');
      assume(info.userId).equals(123);
      done();
    });

    logger.info('Message with metadata', { userId: 123 });
  });

  it('should NOT invoke lazy function when level is disabled with child logger', function () {
    let invoked = false;
    const logger = winston.createLogger({
      level: 'info',
      transports: [new winston.transports.Console()]
    });

    const childLogger = logger.child({ requestId: '123' });

    childLogger.debug(() => {
      invoked = true;
      return 'Child debug message';
    });

    assume(invoked).to.be.false();
  });

  it('should invoke lazy function when level is enabled with child logger', function (done) {
    let invoked = false;
    const logger = helpers.createLogger(function (info) {
      assume(invoked).to.be.true();
      assume(info.message).equals('Child log message');
      assume(info.requestId).equals('123');
      done();
    });

    logger.level = 'debug';
    const childLogger = logger.child({ requestId: '123' });

    childLogger.debug(() => {
      invoked = true;
      return 'Child log message';
    });
  });

  it('should support lazy logging with isLevelEnabledFunctions', function () {
    const logger = winston.createLogger({
      level: 'warn',
      transports: [new winston.transports.Console()]
    });

    assume(logger.isDebugEnabled()).to.be.false();
    assume(logger.isInfoEnabled()).to.be.false();
    assume(logger.isWarnEnabled()).to.be.true();
    assume(logger.isErrorEnabled()).to.be.true();
  });

  it('should avoid expensive computations when level is disabled', function () {
    let expensiveCallCount = 0;
    const logger = winston.createLogger({
      level: 'error',
      transports: [new winston.transports.Console()]
    });

    // Simulate 100 expensive debug logs when debug is disabled
    for (let i = 0; i < 100; i++) {
      logger.debug(() => {
        expensiveCallCount++;
        return `Expensive computation ${i}`;
      });
    }

    assume(expensiveCallCount).equals(0);
  });

  it('should support lazy logging with custom levels', function (done) {
    let customLevelCalled = false;
    let logger = winston.createLogger({
      levels: {
        fatal: 0,
        error: 1,
        warn: 2,
        info: 3,
        debug: 4
      },
      transports: [
        new TransportStream({
          log: function (info) {
            assume(customLevelCalled).to.be.true();
            assume(info.level).equals('debug');
            assume(info.message).equals('Custom level message');
            done();
          }
        })
      ]
    });

    logger.level = 'debug';

    logger.debug(() => {
      customLevelCalled = true;
      return 'Custom level message';
    });
  });

  it('should keep metadata when the message is a function', function (done) {
    const logger = helpers.createLogger(function (info) {
      assume(info.message).equals('Lazy message');
      assume(info.level).equals('info');
      assume(info.userId).equals(1);
      done();
    });

    logger.info(() => 'Lazy message', { userId: 1 });
  });

  it('should keep splat arguments when the message is a function', function (done) {
    const logger = helpers.createLogger(function (info) {
      assume(info.message).equals('100% such wow');
      done();
    }, winston.format.splat());

    logger.info(() => '%d%% such %s', 100, 'wow');
  });

  it('should NOT invoke function when logger is silent', function () {
    let invoked = false;
    const logger = winston.createLogger({
      level: 'info',
      silent: true,
      transports: [new winston.transports.Console()]
    });

    logger.info(() => {
      invoked = true;
      return 'This should not be logged';
    });

    assume(invoked).to.be.false();
  });
});
