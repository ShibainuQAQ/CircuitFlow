"""Build the offline server installer from a fixed list of public sources."""
import base64, gzip, hashlib, io, json, pathlib, tarfile, textwrap, zipfile

root = pathlib.Path(__file__).resolve().parents[1]
files = 'install.sh server.mjs teams.mjs compose.yaml Dockerfile .dockerignore Caddyfile'.split()
raw = io.BytesIO()
with tarfile.open(fileobj=raw, mode='w') as archive:
    for name in files:
        data = (root/'server'/name).read_bytes().replace(b'\r\n', b'\n')
        info = tarfile.TarInfo(name)
        info.size = len(data)
        archive.addfile(info, io.BytesIO(data))
bundle = gzip.compress(raw.getvalue(), compresslevel=9, mtime=0)
payload = '\n'.join(textwrap.wrap(base64.b64encode(bundle).decode(), 76))
script = """sudo bash <<'CF_INSTALL'
set -euo pipefail
umask 077
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
base64 -d > service.tgz <<'CF_PACKAGE'
%s
CF_PACKAGE
echo '%s  service.tgz' | sha256sum -c -
tar -xzf service.tgz
bash install.sh DOMAIN POLICY
CF_INSTALL
""" % (payload, hashlib.sha256(bundle).hexdigest())
prefix, end = script.rsplit('DOMAIN POLICY', 1)
js = 'function installCommand(domain,policy){\n  return '+json.dumps(prefix)+'+domain+" "+policy+'+json.dumps(end)+'\n}\n'
(root/'www/installer.js').write_text(js, encoding='utf-8', newline='\n')
dest = root/'build/delivery'
dest.mkdir(exist_ok=True, parents=True)
with zipfile.ZipFile(dest/'CircuitFlow-Sync-1.2.zip','w',zipfile.ZIP_DEFLATED) as z:
    for name in files+['README.md','start.sh']:
        z.write(root/'server'/name, 'server/'+name)
