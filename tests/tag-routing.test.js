'use strict';
const assert=require('node:assert/strict');
const r=require('../js/tag-routing.js');
const plan=r.plan([
 {title:'Prompt',tags:['UR:PROMPT','FUA:DIVISION-9'],body:'test',visibility:'public'},
 {title:'Missing tag'},
 {title:'Conflict',tags:['ur:prompt','ur:writing']},
 {title:'Unknown',tags:['ur:private']},
 {title:'Explicit conflict',tags:['ur:prompt'],type:'music'},
 {term:'Test',definition:'Definition',tags:['ur:glossary']},
 {name:'Agent',year:2026,family:'Agents',tags:['ur:genealogy']},
 {title:'Count',columns:['Day','Count'],rows:[['Mon',3]],tags:['ur:stats']},
 {title:'Bad stats',columns:['Day'],rows:[['Mon',3]],tags:['ur:stats']}
],{date:'2027-01-01'});
assert.equal(plan.accepted.length,4);
assert.equal(plan.rejected.length,5);
assert.equal(plan.bundle.entries[0].visibility,'private');
assert.deepEqual(plan.bundle.entries[0].tags,['ur:prompt','fua:division-9']);
assert.equal(plan.bundle.entries[0].type,'prompt');
assert.equal(plan.bundle.glossary[0].term,'Test');
assert.equal(plan.bundle.lineage[0].year,2026);
assert.equal(plan.bundle.datasets[0].rows[0][1],3);
const csv=r.parse('Name,Tags,Date,Body,Extra\n"Notion page","ur:research, project:ddc",2027-01-01,"line 1\nline 2",note','notion.csv');
assert.equal(r.plan(csv).bundle.entries[0].body,'line 1\nline 2\n\nextra: note');
const md=r.parse('# Page\nTags: ur:writing, epoch:postoli\nDate: 2027-01-01\n\nContent','page.md');
assert.equal(r.plan(md).bundle.entries[0].type,'writing');
assert.equal(r.plan([csv[0],csv[0]]).rejected.length,1);
assert.throws(()=>r.parse('Name,Tags\n"bad','bad.csv'),/Unclosed/);
assert.equal(r.parse('{"title":"A","tags":["ur:prompt"]}\n{"title":"B","tags":["ur:research"]}','a.jsonl').length,2);
assert.equal(r.plan([{title:'Bad date',tags:['ur:research'],date:'2027-02-30'}]).rejected.length,1);
assert.equal(r.plan([{title:'Secret',tags:['ur:research','privacy:personal']}]).rejected.length,1);
assert.equal(r.plan([{title:'Locked',tags:['ur:research'],locked:true}]).rejected.length,1);
console.log('tag routing: all tests passed');
