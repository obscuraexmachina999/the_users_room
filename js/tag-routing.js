/* Deterministic tagged ingestion. Shared by browser and offline tool. No network or AI. */
(function (root) {
  'use strict';
  const routes = Object.freeze({
    'ur:milestone': ['entries', 'log'], 'ur:prompt': ['entries', 'prompt'],
    'ur:research': ['entries', 'reference'], 'ur:conversation': ['entries', 'conversation'],
    'ur:music': ['entries', 'music'], 'ur:writing': ['entries', 'writing'],
    'ur:glossary': ['glossary'], 'ur:genealogy': ['lineage'], 'ur:stats': ['datasets']
  });
  const tagsOf = v => (Array.isArray(v) ? v : String(v || '').replace(/^\[|\]$/g, '').split(/[,;|]/))
    .map(x => String(x).trim().replace(/^["']|["']$/g, '').toLowerCase()).filter(Boolean);
  const str = v => typeof v === 'string' ? v.trim() : '';
  const safeId = v => /^[A-Za-z0-9_-]{1,64}$/.test(v);
  const slug = v => String(v).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48);
  function hash(s) {
    let h = 2166136261;
    for (let i=0;i<s.length;i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return (h >>> 0).toString(16).padStart(8,'0');
  }
  const text = (v, label) => { if (!str(v)) throw Error(label + ' is required'); return str(v); };
  const strings = v => Array.isArray(v) && v.every(x => typeof x === 'string') ? v : tagsOf(v);
  function parseCsv(input) {
    const rows=[]; let row=[], val='', quoted=false;
    for (let i=0;i<input.length;i++) {
      const c=input[i];
      if (quoted) { if (c==='"') { if(input[i+1]==='"'){val+='"';i++;}else quoted=false; }else val+=c; }
      else if(c==='"' && val==='') quoted=true;
      else if(c===','){row.push(val);val='';}
      else if(c==='\r'||c==='\n'){if(c==='\r'&&input[i+1]==='\n')i++;row.push(val);rows.push(row);row=[];val='';}
      else val+=c;
    }
    if(quoted) throw Error('Unclosed CSV quote');
    if(val!==''||row.length){row.push(val);rows.push(row);}
    const headers=(rows.shift()||[]).map(x=>x.trim().toLowerCase());
    if(!headers.length || new Set(headers).size!==headers.length) throw Error('Missing or duplicate CSV headers');
    return rows.filter(r=>r.some(x=>x.trim())).map((r,i)=>{
      if(r.length!==headers.length) throw Error('CSV row '+(i+2)+' has wrong number of fields');
      const o=Object.fromEntries(headers.map((h,j)=>[h,r[j]]));
      // Notion CSV: preserve extra properties in the private journal body.
      const known = new Set(['name','title','tags','labels','date','created','created time','type','body','content','notes','description','category','model','url','outcome','id','term','definition','year','family','parents','authors','paper','summary','aliases','related','example']);
      const extra=Object.entries(o).filter(([k,v])=>!known.has(k)&&v).map(([k,v])=>k+': '+v).join('\n');
      return {...o,title:o.title||o.name, tags:o.tags||o.labels, date:o.date||o.created||o['created time'],
        body:[o.body||o.content||o.notes||o.description,extra].filter(Boolean).join('\n\n')};
    });
  }
  function parseMarkdown(input, name) {
    const fm=input.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    const body=fm ? input.slice(fm[0].length) : input;
    const meta={};
    // Notion exports may include simple properties after the page heading.
    const source=fm?fm[1]:body.split(/\r?\n/).slice(0,25).join('\n');
    for(const line of source.split(/\r?\n/)){
      const m=line.match(/^\s*(title|name|tags|labels|type|date|category|term|definition|year|family|parents|authors|paper|summary|aliases|related|example|url|model|id)\s*:\s*(.*?)\s*$/i);
      if(m) meta[m[1].toLowerCase()]=m[2].replace(/^["']|["']$/g,'');
    }
    const heading=body.match(/^\s*#\s+(.+)$/m);
    return [{...meta,title:meta.title||meta.name||(heading&&heading[1])||name.replace(/\.(md|markdown|txt)$/i,''),body,tags:meta.tags||meta.labels}];
  }
  function parse(input,name='data.json'){
    input=input.replace(/^\uFEFF/,'');
    if(/\.csv$/i.test(name)) return parseCsv(input);
    if(/\.(md|markdown|txt|text)$/i.test(name)) return parseMarkdown(input,name);
    if(/\.ndjson$|\.jsonl$/i.test(name)) return input.split(/\r?\n/).filter(x=>x.trim()).map((x,i)=>{try{return JSON.parse(x);}catch(e){throw Error('JSON line '+(i+1)+': '+e.message);}});
    if(!/\.json$/i.test(name)) throw Error('Unsupported tagged source: '+name);
    const v=JSON.parse(input);
    if(Array.isArray(v)) return v;
    if(v&&Array.isArray(v.records)) return v.records;
    if(v&&typeof v==='object'&&v.tags) return [v];
    throw Error('Expected a tagged JSON array, records array, or tagged object');
  }
  function plan(records, opts={}) {
    const bundle={entries:[],glossary:[],lineage:[],datasets:[]}, accepted=[], rejected=[];
    const ids=new Set();
    for(let i=0;i<records.length;i++){
      const r=records[i];
      try {
        if(!r||typeof r!=='object'||Array.isArray(r))throw Error('Not a record');
        const tags=[...new Set(tagsOf(r.tags||r.labels))];
        if(tags.some(t=>t.length>80))throw Error('Tag exceeds 80 characters');
        if(r.locked===true||tags.some(t=>['personal','private','confidential','privacy:personal','privacy:private','privacy:confidential','privacy:locked'].includes(t)))throw Error('Locked or personal record; excluded');
        const rt=tags.filter(t=>t.startsWith('ur:'));
        if(rt.length!==1)throw Error(rt.length?'Conflicting routing tags':'No ur: routing tag');
        const target=routes[rt[0]];
        if(!target)throw Error('Unknown routing tag '+rt[0]);
        const [kind,type]=target;
        const explicit=str(r.type).toLowerCase();
        if(explicit && explicit!==(type||({glossary:'glossary',lineage:'genealogy',datasets:'stats'}[kind])))throw Error('Type conflicts with routing tag');
        const label=kind==='glossary'?text(r.term||r.name||r.title,'Term'):kind==='lineage'?text(r.name||r.title,'Name'):text(r.title||r.name,'Title');
        if(label.length>300)throw Error('Title exceeds 300 characters');
        const id=str(r.id)||((slug(label)||'item')+'-'+hash(kind+'|'+label+'|'+(kind==='entries'?str(r.body||r.content||r.notes):'')));
        if(!safeId(id))throw Error('Invalid ID');
        if(ids.has(kind+':'+id))throw Error('Duplicate destination ID in batch');
        let item;
        if(kind==='entries'){
          const date=str(r.date)||opts.date||new Date().toISOString().slice(0,10);
          if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Date must be YYYY-MM-DD');
          item={id,type,title:label,date,body:str(r.body||r.content||r.notes||r.description),outcome:str(r.outcome),tags,model:str(r.model),category:str(r.category),url:str(r.url),visibility:'private'};
        }else if(kind==='glossary'){
          item={id,term:label,definition:text(r.definition||r.body,'Definition'),category:str(r.category)||'General',aliases:strings(r.aliases),related:strings(r.related),example:str(r.example),url:str(r.url)};
        }else if(kind==='lineage'){
          const year=Number(r.year);
          if(!Number.isInteger(year)||year<1900||year>2100)throw Error('Year must be 1900–2100');
          item={id,name:label,year,family:text(r.family,'Family'),parents:strings(r.parents),authors:str(r.authors),paper:str(r.paper),summary:str(r.summary||r.body),url:str(r.url),practice:r.practice===true};
        }else{
          if(!Array.isArray(r.columns)||!r.columns.length||!r.columns.every(x=>typeof x==='string'&&x.trim())||!Array.isArray(r.rows)||!r.rows.every(x=>Array.isArray(x)&&x.length===r.columns.length&&x.every(v=>v===null||typeof v==='string'||(typeof v==='number'&&Number.isFinite(v)))))throw Error('Stats requires columns and matching scalar rows (JSON)');
          item={id,title:label,columns:r.columns,rows:r.rows,description:str(r.description),chart:str(r.chart)||'bar',unit:str(r.unit)};
        }
        ids.add(kind+':'+id); bundle[kind].push(item); accepted.push({index:i+1,tag:rt[0],kind,id,title:label});
      } catch(e){rejected.push({index:i+1,title:str(r&&(r.title||r.name||r.term)),reason:e.message});}
    }
    return {version:1,bundle,accepted,rejected};
  }
  const api={routes,parse,plan};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.TagRouting=api;
})(typeof window==='undefined'?globalThis:window);
