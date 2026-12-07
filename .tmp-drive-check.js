const fs = require('fs');
const path = require('path');

const cfgPath = path.join(process.env.USERPROFILE, '.config', 'configstore', 'firebase-tools.json');
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const user = cfg.user || {};
const tokens = user.tokens || {};
console.log('account:', user.email || '(none)');
console.log('hasRefresh:', Boolean(tokens.refresh_token));
console.log('scopes:', (tokens.scope || '').split(' ').filter(Boolean).sort().join('\n         '));

async function accessToken() {
  const body = new URLSearchParams({
    client_id: '563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com',
    client_secret: 'j9iVZfS8kkCEFUPaAeJV0sAi',
    refresh_token: tokens.refresh_token,
    grant_type: 'refresh_token',
  });
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const json = await res.json();
  if (!res.ok) throw new Error('token ' + res.status + ' ' + JSON.stringify(json).slice(0, 300));
  return json.access_token;
}

(async () => {
  if (!tokens.refresh_token) { console.log('no refresh token'); return; }
  let token;
  try { token = await accessToken(); } catch (e) { console.log(String(e)); return; }
  console.log('token: ok');

  const about = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)', {
    headers: { Authorization: 'Bearer ' + token },
  });
  console.log('about:', about.status, (await about.text()).slice(0, 300));

  const folderId = '1pL0RzqVVfmllyr2zC8pIGKYR8D6c4-iU';
  const meta = await fetch(`https://www.googleapis.com/drive/v3/files/${folderId}?fields=id,name,mimeType,owners(emailAddress),capabilities(canAddChildren,canListChildren)&supportsAllDrives=true`, {
    headers: { Authorization: 'Bearer ' + token },
  });
  console.log('folder meta:', meta.status, (await meta.text()).slice(0, 500));

  const list = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(`'${folderId}' in parents and trashed = false`)}&fields=files(id,name,mimeType,size,createdTime)&pageSize=100&supportsAllDrives=true&includeItemsFromAllDrives=true`, {
    headers: { Authorization: 'Bearer ' + token },
  });
  const listBody = await list.text();
  console.log('folder list:', list.status, listBody.slice(0, 800));
})();
