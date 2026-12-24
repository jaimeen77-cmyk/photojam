#!/bin/sh
# 패키지가 DSM의 nginx에 더하는 짧은 주소 규칙을 진짜 nginx로 확인한다. nginx와 curl이 필요하다.
# 먼저 sh scripts/build-spk.sh로 패키지를 만든다.
set -e
cd "$(dirname "$0")/../.."
T=$(mktemp -d); trap '[ -f "$T/pid" ] && kill "$(cat "$T/pid")"; rm -rf "$T"' EXIT; chmod 755 "$T"
mkdir -p "$T/pkg" "$T/root/webman/3rdparty"
tar xf dist-spk/*.spk -C "$T" package.tgz conf; tar xzf "$T/package.tgz" -C "$T/pkg"
CONF=$(node -p "JSON.parse(require('fs').readFileSync('$T/conf/resource'))['web-config']['nginx-static-config'].enable[0].relpath")
ln -s "$T/pkg/ui" "$T/root/webman/3rdparty/photojam"
cat > "$T/nginx.conf" <<EOF
pid $T/pid; error_log $T/err;
events {}
http { access_log off; client_body_temp_path $T/b; proxy_temp_path $T/p; fastcgi_temp_path $T/f; uwsgi_temp_path $T/u; scgi_temp_path $T/s;
  types { text/html html; } server { listen 127.0.0.1:18500; root $T/root; include $T/pkg/$CONF; } }
EOF
nginx -t -c "$T/nginx.conf"; nginx -c "$T/nginx.conf"
for p in /photojam /photojam/; do
  # 공유기가 다른 포트로 넘겨줘도 주소가 바뀌지 않도록, 넘겨줄 곳은 주소 없이 경로만 준다
  L=$(curl -s --noproxy '*' -D - -o /dev/null -H 'Host: nas.example:9999' "http://127.0.0.1:18500$p" | tr -d '\r' | sed -n 's/^Location: //p')
  echo "$L" | grep -Eqx '/webman/3rdparty/photojam/index\.html\?v=[0-9]+' || { echo "$p -> $L" >&2; exit 1; }
  curl -sfL --noproxy '*' "http://127.0.0.1:18500$p" | grep -q '<title>포토잼</title>'
done
# 패키지 소스: 패키지 센터처럼 POST로 물어도 넘겨준다
[ "$(curl -s --noproxy '*' -d arch=apollolake -o /dev/null -w '%{http_code} %{redirect_url}' http://127.0.0.1:18500/photojam/update)" = '303 https://raw.githubusercontent.com/jaimeen77-cmyk/photojam-release/main/synology.json' ]
[ "$(curl -s --noproxy '*' -o /dev/null -w '%{http_code}' http://127.0.0.1:18500/photojam2)" = 404 ]
echo '짧은 주소 확인 완료'
