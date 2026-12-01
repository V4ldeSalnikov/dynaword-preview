import {readFileSync, readdirSync, statSync, mkdirSync, copyFileSync} from 'node:fs';
import {resolve, relative, extname} from 'node:path';
import {build} from 'esbuild';
const root = process.cwd(), directory = resolve(root, 'dist/client'), assets = {};
const types = {'.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml'};
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = resolve(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else assets['/' + relative(directory, path).replaceAll('\\', '/')] = {type: types[extname(path)] || 'application/octet-stream', body: readFileSync(path).toString('base64')};
  }
}
walk(directory);
mkdirSync('dist/server', {recursive:true});
await build({stdin: {contents: "import {createWorker} from './worker/router.js'; export default createWorker(" + JSON.stringify(assets) + ");", resolveDir: root, sourcefile: 'worker-entry.js'}, bundle:true, outfile:'dist/server/index.js', format:'esm', platform:'browser', target:'es2022', minify:true});
mkdirSync('dist/.openai', {recursive:true});
copyFileSync('.openai/hosting.json', 'dist/.openai/hosting.json');
console.log('Worker built with ' + Object.keys(assets).length + ' assets.');
