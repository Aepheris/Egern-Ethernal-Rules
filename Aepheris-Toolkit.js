// Aepheris Toolkit v2.1.0 | Surge 6 | manual, read-only panels.
// Wcloud URL is supplied via a local Surge module parameter. Never publish credentials.
(async function () {
  'use strict';
  const arg = typeof $argument === 'string' ? $argument : 'dns';
  const split = arg.indexOf('|');
  const mode = split < 0 ? arg : arg.slice(0, split);
  const parameter = split < 0 ? '' : arg.slice(split + 1);
  const ACCENT = '#36BBA7', GOOD = '#34C759', WARN = '#FF9F0A';
  const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  let ended = false;
  const clean = (v,n=65) => String(v == null ? '—' : v).replace(/[\r\n\t]/g,' ').slice(0,n);
  function finish(title, lines, icon, color=ACCENT) {
    if (ended) return; ended=true;
    $done({title, content:lines.join('\n'), icon, 'icon-color':color});
  }
  function http(url, opts={}, method='get') {
    return new Promise(resolve=>{
      let settled=false; const t=Date.now(); let timer;
      const cb=(error,response,data)=>{if(settled)return;settled=true;clearTimeout(timer);resolve({error,status:Number(response&&(response.status||response.statusCode)||0),headers:response&&response.headers||{},data,ms:Date.now()-t});};
      timer=setTimeout(()=>cb('timeout'),(Number(opts.timeout||6)+1)*1000);
      try{$httpClient[method](Object.assign({url,timeout:6,'auto-cookie':false,'auto-redirect':false},opts),cb);}catch(e){cb('request error');}
    });
  }
  const okay=r=>!r.error&&r.status>=200&&r.status<300;
  function header(r,key){const k=Object.keys(r.headers||{}).find(x=>x.toLowerCase()===key.toLowerCase());return k?String(r.headers[k]):'';}
  function json(r){try{return okay(r)?JSON.parse(r.data):null;}catch(e){return null;}}
  const ipOK=ip=>typeof ip==='string'&&/^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$|^[0-9a-fA-F]*:[0-9a-fA-F:.]+$/.test(ip);
  function iso(v){return /^[A-Z]{2}$/.test(String(v||'').toUpperCase())?String(v).toUpperCase():'';}
  function flag(c){return c?String.fromCodePoint(...Array.from(c).map(x=>127397+x.charCodeAt(0))):'';}
  function num(v){return v==null||v===''?NaN:Number(v);}
  function size(n){if(!Number.isFinite(n)||n<0)return '—';if(n===0)return '0 B';const units=['B','KB','MB','GB','TB'];const i=Math.min(4,Math.floor(Math.log(n)/Math.log(1024)));return (n/1024**Math.max(i,0)).toFixed(i>=3?1:0).replace(/\.0$/,'')+' '+units[Math.max(i,0)];}
  function dateString(sec){if(!Number.isFinite(sec)||sec<=0)return '';const d=new Date(sec*1000);if(!Number.isFinite(d.getTime()))return '';return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
  async function dns(){
    const q='AAABAAABAAAAAAAAB2V4YW1wbGUDY29tAAABAAE'; // example.com IN A, RFC 8484
    const endpoints=[['Cloudflare','cloudflare-dns.com','US [ISP]'],['Google','dns.google','US [ISP]'],['Tencent','doh.pub','DIRECT'],['Alibaba','dns.alidns.com','DIRECT'],['OneDNS','doh.onedns.net','DIRECT']];
    const results=await Promise.all(endpoints.map(async ([name,host,policy])=>{
      const r=await http('https://'+host+'/dns-query?dns='+q,{policy,headers:{Accept:'application/dns-message'},'binary-mode':true});
      const b=r.data instanceof ArrayBuffer?new Uint8Array(r.data):r.data;
      const ok=okay(r)&&b&&typeof b!=='string'&&b.length>12&&b[0]===0&&b[1]===0&&(b[2]&128)!==0&&(b[2]&2)===0&&(b[3]&15)===0&&((b[6]<<8)|b[7])>0;
      return {name,ok:!!ok};
    }));
    const label=i=>(results[i].ok?'✓ ':'✗ ')+results[i].name;
    const count=results.filter(x=>x.ok).length;
    finish('DNS Guardian · '+count+'/5',[label(0)+'    '+label(1),label(2)+'    '+label(3)+'    '+label(4)],'checkmark.shield',count===5?ACCENT:WARN);
  }
  async function speedResult(policy){
    const r=await http('https://speed.cloudflare.com/__down?bytes=4000000&t='+Date.now(),{policy,timeout:15,'binary-mode':true,headers:{'Cache-Control':'no-cache','Accept-Encoding':'identity'}});
    const bytes=r.data&&typeof r.data!=='string'?r.data.byteLength||r.data.length:0;
    if(!okay(r)||bytes<4000000||r.ms<=0)return null;
    return (bytes*8/(r.ms/1000)/1e6).toFixed(1);
  }
  function parseSub(s){
    const fields={};for(const m of s.matchAll(/(?:^|[;,\s])\s*(upload|download|total|expire)\s*=\s*(\d+)/gi))fields[m[1].toLowerCase()]=Number(m[2]);
    if(!Number.isFinite(fields.upload)||!Number.isFinite(fields.download)||!Number.isFinite(fields.total)||fields.total<=0)return null;
    return {used:fields.upload+fields.download,total:fields.total,expire:fields.expire};
  }
  async function subOne(url){
    if(!/^https:\/\//i.test(url))return {ok:false,lines:['Wcloud · Not configured']};
    const opts={timeout:8,headers:{'User-Agent':'Surge'},'auto-redirect':false};
    let r=await http(url,opts,'head');
    let d=okay(r)?parseSub(header(r,'subscription-userinfo')):null;
    if(!d){r=await http(url,opts);d=okay(r)?parseSub(header(r,'subscription-userinfo')):null;}
    if(!d)return {ok:false,lines:['Wcloud · '+(r.status>=300&&r.status<400?'Redirect':okay(r)?'No quota data':r.status?'HTTP '+r.status:'Unavailable')]};
    const ratio=Math.max(0,d.used/d.total), n=Math.min(10,Math.round(ratio*10));
    const expiry=dateString(d.expire), expired=d.expire>0&&d.expire*1000<Date.now();
    return {ok:!expired&&ratio<1,lines:['Wcloud · '+Math.round(ratio*100)+'%'+(expired?' · Expired':''),'━'.repeat(n)+'─'.repeat(10-n)+'  '+size(d.used)+' / '+size(d.total),'Left '+size(Math.max(0,d.total-d.used))+(expiry?' · '+expiry:'')]};
  }
  async function network(){
    // Use the exact URL entered locally, preserving existing percent-encoding.
    const url=parameter.trim();
    // Run the speed download before the subscription request, so it does not compete.
    const speed=await speedResult('SpeedTest');
    const quota=await subOne(url);
    finish('Network · '+(speed===null?'Unavailable':speed+' Mbps'),quota.lines,'speedometer',speed!==null&&quota.ok?ACCENT:WARN);
  }
  async function ipInfo(policy){
    let d=json(await http('https://my.ippure.com/v1/info',{policy,headers:{Accept:'application/json'}}));
    let source='IPPure';
    if(!d||!ipOK(d.ip)){d=json(await http('https://api.ip.sb/geoip',{policy,headers:{Accept:'application/json'}}));source='IP.SB';}
    if(!d||!ipOK(d.ip))return null;
    let asn=d.asn,org=d.organization||d.isp||d.asOrganization||'';
    try{asn=asn||$utils.ipasn(d.ip);org=org||$utils.ipaso(d.ip);}catch(e){}
    let country=iso(d.countryCode||d.country_code||d.country);try{country=country||iso($utils.geoip(d.ip));}catch(e){}
    let score=source==='IPPure'?num(d.fraudScore):NaN;
    if(!Number.isFinite(score)||score<0||score>100)score=NaN;
    return {ip:d.ip,country,city:clean(d.city||'',25),asn:asn?String(asn).replace(/^AS/i,''):'',org:clean(org,36),score,res:source==='IPPure'&&typeof d.isResidential==='boolean'?d.isResidential:null};
  }
  const reqOptions=policy=>({policy,timeout:6,headers:{'User-Agent':UA,'Accept-Language':'en-US,en;q=0.9'},'auto-redirect':true});
  function body(r){return typeof r.data==='string'?r.data:'';}
  function blocked(r){return /unsupported_country_region_territory|not available in your (country|region)|not available in this (country|region)|blocked_why_headline/i.test(body(r));}
  function challenged(r){return r.status===401||r.status===403||r.status===429||/just a moment|verify (that )?you are human|captcha|challenge-platform|unusual traffic|access denied/i.test(body(r));}
  function result(r,region='',signal=true){
    if(r.error||blocked(r))return {mark:'✗',region:''};
    if(!okay(r)||challenged(r)||!signal)return {mark:'?',region:''};
    return {mark:'✓',region:iso(region)};
  }
  async function chatgpt(policy){
    const o=reqOptions(policy);
    const [r,trace]=await Promise.all([http('https://chatgpt.com/',o),http('https://chatgpt.com/cdn-cgi/trace',o)]);
    const region=(body(trace).match(/^loc=([A-Z]{2})$/m)||[])[1];
    return result(r,okay(trace)?region:'',/chatgpt|openai/i.test(body(r)));
  }
  async function gemini(policy){const r=await http('https://gemini.google.com/',reqOptions(policy));return result(r,'',/gemini/i.test(body(r))&&!/ServiceLogin|accounts\.google\.com\/v3\/signin/i.test(body(r).slice(0,1000)));}
  async function youtube(policy){const r=await http('https://www.youtube.com/premium',reqOptions(policy));const m=body(r).match(/"contentRegion"\s*:\s*"([A-Z]{2})"/);return result(r,m&&m[1],!!m||/ad-free|YouTube Premium/i.test(body(r)));}
  async function netflix(policy){const r=await http('https://www.netflix.com/title/81280792',reqOptions(policy));const m=body(r).match(/"countryCode"\s*:\s*"([A-Z]{2})"/);return result(r,m&&m[1],!/oh no!|page not found/i.test(body(r))&&/netflix/i.test(body(r)));}
  async function tiktok(policy){const r=await http('https://www.tiktok.com/',reqOptions(policy));const m=body(r).match(/"region"\s*:\s*"([A-Z]{2})"/);return result(r,m&&m[1],!!m);}
  async function profile(policy,label){
    // Two request batches per policy; two policies are checked at a time.
    const [info,gpt,gem]=await Promise.all([ipInfo(policy),chatgpt(policy),gemini(policy)]);
    const [yt,nf,tt]=await Promise.all([youtube(policy),netflix(policy),tiktok(policy)]);
    const item=(n,r)=>n+r.mark+(r.region?' '+r.region:'');
    const heading=(info&&info.country?flag(info.country)+' ':'')+label;
    let lines=[heading+(info&&info.city?' · '+info.city:'')];
    if(info){
      const type=info.res===true?'Res':info.res===false?'Non-res':'Type ?';
      lines.push(info.ip+' · '+type+' · '+(Number.isFinite(info.score)?info.score+'/100':'—/100'));
    }else lines.push('IP unavailable');
    lines.push(item('GPT',gpt)+'  '+item('Gem',gem)+'  '+item('YT',yt));
    lines.push(item('NF',nf)+'  '+item('TT',tt));
    return {ok:!!info&&[gpt,gem,yt,nf,tt].every(x=>x.mark==='✓'),lines};
  }
  async function dataCenter(){
    const groups=[['AI Cortex','AI Cortex'],['Taiwan•R','Taiwan•R'],['United States•R','US•R'],['Japan•R','Japan•R']];
    const rows=[];
    for(let i=0;i<groups.length;i+=2){
      const batch=await Promise.all(groups.slice(i,i+2).map(async ([p,l])=>{
        try{return await profile(p,l);}catch(e){return {ok:false,lines:[l,'Unavailable']};}
      }));
      rows.push(...batch);
    }
    const lines=[];rows.forEach((r,i)=>{if(i)lines.push('');lines.push(...r.lines);});
    finish('Data Center',lines,'globe.asia.australia',rows.every(r=>r.ok)?ACCENT:WARN);
  }
  try{if(mode==='dns')await dns();else if(mode==='network')await network();else if(mode==='center')await dataCenter();else finish('Aepheris Toolkit',['Unknown panel'],'exclamationmark.circle',WARN);}catch(e){finish('Aepheris Toolkit',['Unavailable · Refresh to retry'],'exclamationmark.circle',WARN);}
})();
