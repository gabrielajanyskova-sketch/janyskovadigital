// Originální, nemodifikované vydání RustDesk; konfigurace je pouze v názvu souboru.
const SOURCE = 'https://github.com/rustdesk/rustdesk/releases/download/1.5.5/rustdesk-1.5.5-x86_64.exe';
const LENGTH = 26389016;
const SHA256 = '24102101febd3cecd44a31b015c36221bb21bd5369a580435252b43353888cd9';
const NAME = 'rustdesk-host=support.janyskovadigital.cz,key=gZzfwM6k3iFOt0y3CEvmebSWtM0BU03SOmCNTM4tjpA=,.exe';
export async function onRequestGet() {
  const fail = () => new Response('Stažení je dočasně nedostupné. Vraťte se na stránku podpory a zkuste to později.', {status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
  try {
    const response = await fetch(SOURCE, {redirect:'follow', signal:AbortSignal.timeout(60000)});
    if (!response.ok || !response.body) return fail();
    const reader = response.body.getReader();
    const bytes = new Uint8Array(LENGTH);
    let offset = 0;
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      if (offset+value.length>LENGTH) {await reader.cancel();return fail();}
      bytes.set(value,offset);offset+=value.length;
    }
    if(offset!==LENGTH) return fail();
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    if(digest!==SHA256) return fail();
    return new Response(bytes,{headers:{
      'Content-Type':'application/octet-stream',
      'Content-Disposition':'attachment; filename="'+NAME+'"',
      'Content-Length':String(LENGTH),
      'X-Content-Type-Options':'nosniff',
      'Cache-Control':'public, max-age=3600'
    }});
  } catch {return fail();}
}
