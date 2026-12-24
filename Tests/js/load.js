// the engine's files as one piece of source, for the tests: load('reader', 'sound')
const fs = require('fs'), path = require('path');
module.exports = (...names) => ['tables', ...names].map((n) => fs.readFileSync(path.join(__dirname, '../../Engine', n + '.js'), 'utf8')).join('\n');
