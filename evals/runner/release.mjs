// Run under independent release control. The trusted Ed25519 public key and
// detached signature are supplied out of band, never sourced from the model.
import {createHash,createPublicKey,verify} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';

const roots=['connectors','agent','audit','core','ui/workbench','evals'];
const walk=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
  const path=dir+'/'+entry.name;
  if (entry.isDirectory()) return walk(path);
  if (!entry.isFile()) throw Error('Unexpected entry '+path);
  return [path];
});
const files=roots.flatMap(walk).sort().map(path=>({
  path,sha256:createHash('sha256').update(readFileSync(path)).digest('hex')
}));
const manifest=Buffer.from(JSON.stringify({format:'ecn-bundle-v1',files})+'\n');
const [command,keyPath,sigPath]=process.argv.slice(2);
if (command==='manifest') process.stdout.write(manifest);
else if (command==='verify' && keyPath && sigPath) {
  const key=createPublicKey(readFileSync(keyPath));
  if (key.asymmetricKeyType!=='ed25519' || !verify(null,manifest,key,readFileSync(sigPath)))
    throw Error('Invalid ECN release signature');
  console.log('ECN release signature verified');
} else throw Error('Use manifest or verify <trusted-public-key.pem> <signature.bin>');
