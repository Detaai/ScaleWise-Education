const path = require('path');
const esbuild = require('esbuild');

esbuild.buildSync({
  entryPoints: [path.join(__dirname, '..', 'admin', 'app.js')],
  outfile: path.join(__dirname, '..', 'admin', 'admin-bundle.js'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2020'],
  nodePaths: (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean),
});
