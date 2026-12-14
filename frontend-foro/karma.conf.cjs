const path = require('node:path');

const { existsSync } = require('node:fs');

module.exports = function (config) {
  const programFiles = process.env['ProgramFiles(x86)'];
  const edge =
    programFiles && path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe');
  if (!process.env.CHROME_BIN && edge && existsSync(edge)) process.env.CHROME_BIN = edge;
  config.set({
    frameworks: ['jasmine'],
    plugins: [
      require('karma-jasmine'),
      require('karma-firefox-launcher'),
      require('karma-chrome-launcher'),
      require('karma-coverage'),
    ],
    browsers: [process.env.CHROME_BIN ? 'ChromeHeadless' : 'FirefoxHeadless'],
    hostname: '127.0.0.1',
    listenAddress: '127.0.0.1',
    reporters: ['progress'],
    coverageReporter: {
      dir: path.join(__dirname, 'coverage'),
      subdir: '.',
      reporters: [{ type: 'html' }, { type: 'lcovonly' }, { type: 'text-summary' }],
    },
  });
};
