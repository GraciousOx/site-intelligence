import {readFileSync,writeFileSync} from 'node:fs';
import {bundle,output} from './bundle.mjs';

const read=path=>readFileSync(path,'utf8');
const html=bundle(read);
if (process.argv.includes('--check')) {
  if (read(output)!==html) throw Error('Run npm run workbench to rebuild the offline demo');
} else writeFileSync(output,html);
