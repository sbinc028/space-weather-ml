// Fail the publication build if paths are not repository-relative or the bundle
// unexpectedly contains Supabase credential configuration.
import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const html=readFileSync('dist/index.html','utf8');
const assets=[...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(m=>m[1]);
assert.ok(assets.length>=2 && assets.every(path=>path.startsWith('./assets/')));
for(const file of readdirSync('dist/assets')){
  const text=readFileSync('dist/assets/'+file,'utf8');
  assert.ok(!/SUPABASE_(?:KEY|URL)|sb_secret_|\.supabase\.co/i.test(text),'Unexpected backend configuration in bundle');
}
console.log('Build checks: relative Pages paths and no Supabase credential configuration in assets');
