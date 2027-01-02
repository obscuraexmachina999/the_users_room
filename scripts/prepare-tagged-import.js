#!/usr/bin/env node
'use strict';
// Offline only. Run from a checkout; output must be outside the public repo.
const fs=require('node:fs'), path=require('node:path');
const router=require('../js/tag-routing.js');
const args=process.argv.slice(2);
const outArg=args.indexOf('--out');
if(outArg<0||!args[outArg+1]||args.length<3){console.error('Usage: node scripts/prepare-tagged-import.js SOURCE [SOURCE...] --out NEW_PRIVATE_DIRECTORY');process.exit(2);}
const output=path.resolve(args[outArg+1]);
const baseArg=args.indexOf('--base-data');
const reviewed=args.includes('--reviewed-public-candidates');
if((baseArg>=0)!==reviewed||baseArg>=0&&!args[baseArg+1]){console.error('Candidate mode requires --base-data DIRECTORY and --reviewed-public-candidates together.');process.exit(2);}
const inputs=args.filter((_,i)=>i!==outArg&&i!==outArg+1&&(baseArg<0||i!==baseArg&&i!==baseArg+1)&&args[i]!=='--reviewed-public-candidates');
if(!inputs.length){console.error('Select at least one approved source.');process.exit(2);}
const repoRoot=path.resolve(__dirname,'..');
if(output===repoRoot||output.startsWith(repoRoot+path.sep)){console.error('Choose a private output directory outside the repository.');process.exit(2);}
if(fs.existsSync(output)){console.error('Output directory already exists; choose a new directory.');process.exit(2);}
const sources=[], records=[], locations=[], errors=[];
function visit(p){
  const s=fs.lstatSync(p);
  if(s.isSymbolicLink())return;
  if(s.isDirectory()){
    if(path.basename(p).startsWith('.'))return;
    for(const name of fs.readdirSync(p).sort())visit(path.join(p,name));
    return;
  }
  if(!s.isFile()||!/\.(json|jsonl|ndjson|csv|md|markdown|txt)$/i.test(p)){errors.push({file:p,reason:'Unsupported file; extract ZIP first; attachments are not imported'});return;}
  try{
    const list=router.parse(fs.readFileSync(p,'utf8'),p);
    for(let i=0;i<list.length;i++){records.push(list[i]);locations.push({file:p,record:i+1});}
    sources.push({file:p,records:list.length});
  }catch(e){errors.push({file:p,reason:e.message});}
}
try{for(const input of inputs)visit(path.resolve(input));}catch(e){console.error(e.message);process.exit(2);}
const result=router.plan(records);
const report={version:1,sources,errors,accepted:result.accepted.map(x=>({...x,...locations[x.index-1]})),rejected:result.rejected.map(x=>({...x,...locations[x.index-1]})),oversized:[]};
fs.mkdirSync(output,{mode:0o700});
const write=(name,obj)=>fs.writeFileSync(path.join(output,name),JSON.stringify(obj,null,2)+'\n',{flag:'wx',mode:0o600});
const max=512*1024;
let count=0;
const routeById=new Map(result.accepted.map(x=>[x.kind+':'+x.id,x.tag]));
for(const [kind,items] of Object.entries(result.bundle)){
  let batch=[];
  function flush(){if(batch.length){write(kind+'-'+String(++count).padStart(4,'0')+'.json',{records:batch});batch=[];}}
  for(const raw of items){
    const item={...raw,tags:raw.tags||[routeById.get(kind+':'+raw.id)]};
    if(Buffer.byteLength(JSON.stringify({records:[item]},null,2))+1>max){report.oversized.push({kind,id:item.id,reason:'Single record exceeds 512 KiB'});continue;}
    if(Buffer.byteLength(JSON.stringify({records:[...batch,item]},null,2))+1>max)flush();
    batch.push(item);
  }
  flush();
}
// Reviewed candidate mode bypasses browser quota, but never writes the source repo.
if(reviewed){
  const base=path.resolve(args[baseArg+1]);
  const names={entries:'journal',glossary:'glossary',lineage:'genealogy',datasets:'stats'};
  const candidateDir=path.join(output,'public-candidates');
  const candidates=[];
  const {validate}=require('../tests/lib/schema');
  for(const [kind,items] of Object.entries(result.bundle)){
    if(!items.length)continue;
    const name=names[kind], current=JSON.parse(fs.readFileSync(path.join(base,name+'.json'),'utf8'));
    if(!Array.isArray(current[kind]))throw Error('Missing '+kind+' in base data');
    const ids=new Set(current[kind].map(x=>x.id));
    const accepted=[];
    for(const item of items){
      if(ids.has(item.id)){(report.existingIds||=[]).push({kind,id:item.id});continue;}
      ids.add(item.id);
      accepted.push(kind==='entries'?{...item,visibility:'public'}:item);
    }
    if(!accepted.length)continue;
    const merged={...current,[kind]:[...current[kind],...accepted]};
    const schema=JSON.parse(fs.readFileSync(path.join(repoRoot,'schemas',name+'.schema.json'),'utf8'));
    const errors=validate(schema,merged);
    if(errors.length)throw Error(name+': '+errors.join('; '));
    candidates.push([name,merged]);
  }
  fs.mkdirSync(candidateDir,{mode:0o700});
  for(const [name,merged] of candidates)fs.writeFileSync(path.join(candidateDir,name+'.json'),JSON.stringify(merged,null,2)+'\n',{flag:'wx',mode:0o600});
  report.candidates=candidates.map(([name])=>name+'.json');
}
write('review-manifest.json',report);
console.log('Prepared '+count+' private batches; '+report.rejected.length+' held records; '+errors.length+' skipped files; '+report.oversized.length+' oversized records. Review manifest before any import.');
