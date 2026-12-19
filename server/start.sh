#!/bin/sh
set -eu
cd "$(dirname "$0")"
if ! test -f .env; then
  printf '输入已指向本机的域名（不带 https://） > '
  read -r domain
  case "$domain" in ''|*[!a-zA-Z0-9.-]*) echo '无效域名';exit 1;; esac
  umask 077
  secret=$(openssl rand -hex 32)
  printf 'DOMAIN=%s\nCREATE_TOKEN=%s\n' "$domain" "$secret" > .env
fi
docker compose up --build -d
echo '启动后请在本机 .env 查看创建口令，仅交给队长。'
