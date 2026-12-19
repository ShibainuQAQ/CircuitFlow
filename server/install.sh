#!/bin/bash
# Called from the Android-generated bundle in a private temporary directory.
set -euo pipefail
umask 077
domain=${1:?domain}
policy=${2:?policy}
[[ $EUID == 0 && $domain =~ ^([a-z0-9][a-z0-9-]*\.)+[a-z]{2,63}$ && $policy =~ ^[01]$ ]] || exit 2
source /etc/os-release
[[ $ID == ubuntu && $VERSION_ID == 24.04 ]] || { echo "仅支持 Ubuntu 24.04"; exit 1; }
root=/opt/circuitflow
if [[ -e $root || -L $root ]]; then
  [[ ! -L $root && -f $root/.wizard && $(stat -c %u:%a "$root") == 0:700 ]] || { echo "已有其他安装，请按原方式升级"; exit 1; }
  grep -Fxq "DOMAIN=$domain" "$root/.env" || { echo "请使用原域名"; exit 1; }
else
  if [[ -n $(ss -Hlt '( sport = :80 or sport = :443 )') ]]; then echo "80 或 443 已被占用"; exit 1; fi
fi
getent ahosts "$domain" >/dev/null || { echo "请先将域名解析到本机"; exit 1; }
packages=()
command -v openssl >/dev/null || packages+=(openssl)
command -v docker >/dev/null || packages+=(docker.io)
docker compose version >/dev/null 2>&1 || packages+=(docker-compose-v2)
if (( ${#packages[@]} )); then
  apt-get update
  DEBIAN_FRONTEND=noninteractive apt-get install -y "${packages[@]}"
fi
systemctl enable --now docker
docker info >/dev/null
docker compose version
if [[ ! -e $root ]]; then
  mkdir -m700 "$root"
  printf 'DOMAIN=%s\nCREATE_TOKEN=%s\nQUICK_CREATE=%s\nMAX_TEAMS=50\n' "$domain" "$(openssl rand -hex 32)" "$policy" > "$root/.env"
  touch "$root/.wizard"
elif [[ -f $root/.started ]]; then
  (
    cd "$root"
    file=$(mktemp "$root/backup-XXXXXXXX.tar.gz")
    docker compose exec -T sync tar -czf - -C /data . > "$file"
    tar -tzf "$file" >/dev/null
    echo "已备份至 $file"
  )
fi
install -m600 server.mjs teams.mjs compose.yaml Dockerfile .dockerignore Caddyfile "$root/"
cd "$root"
docker compose config -q
docker compose up -d --build
touch .started
docker compose ps
echo "请在手机测试 https://$domain ，如需创建口令，在本机执行 sudo grep CREATE_TOKEN /opt/circuitflow/.env"
