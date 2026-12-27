import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const t=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8'),src=/function fdPct\(v,s\)\{.*\}/.exec(t)[0];
const fdPct=new Function(src+';return fdPct')();
test('stat tiles draw the right share',()=>{
  assert.equal(fdPct('37 g','30% of goal'),30);assert.equal(fdPct('600 mg','max 2,300 mg'),26);assert.equal(fdPct('6 days','of 7'),86);
  assert.equal(fdPct('3,000 mg','max 2,300 mg'),100);assert.equal(fdPct('1 h 32 min','4 min fewer than the week before'),null);assert.equal(fdPct('Not listed','of 34 g'),null);assert.equal(fdPct('5 g','of 0 g'),null)});
