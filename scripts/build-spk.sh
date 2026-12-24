#!/bin/sh
# 시놀로지(DSM 7.2 이상)에 까는 웹 버전 패키지를 만든다: dist-spk/photojam-nas-버전.spk
#   sh scripts/build-spk.sh
# 화면 파일만 들어 있고 시놀로지에서 따로 도는 프로그램은 없다. DSM이 자기 주소 아래(/webman/3rdparty/photojam/)에서
# 화면을 내려주므로 /webapi와 주소가 같아, 브라우저가 시놀로지 연결을 막지 않는다.
# 형식: https://help.synology.com/developer-guide/
set -e
cd "$(dirname "$0")/.."
V=$(node -p 'require("./desktop/package.json").version')
# 같은 버전을 고쳐 다시 만들어도 덮어 설치되도록, 만든 시각(연월일시)을 빌드 번호로 쓴다
BUILD=$(date -u +%y%m%d%H)
sh scripts/build.sh nas
rm -rf dist-spk; mkdir -p dist-spk/pkg/ui/images dist-spk/spk/scripts dist-spk/spk/conf
UI=dist-spk/pkg/ui SPK=dist-spk/spk DIR=v$BUILD
mv dist-nas "$UI/$DIR"
# 첫 화면만 늘 같은 주소에 두고 나머지는 버전마다 다른 폴더에 둔다. 그래야 새 버전을 깔았을 때 브라우저에 남은 옛 파일이 섞이지 않는다
sed "s#<meta charset=\"utf-8\">#&\n<base href=\"$DIR/\">\n<link rel=\"manifest\" href=\"../manifest.json\">\n<link rel=\"apple-touch-icon\" href=\"../images/photojam_256.png\">\n<link rel=\"icon\" href=\"../images/photojam_64.png\">#" "$UI/$DIR/index.html" > "$UI/index.html"
grep -q "<base href=\"$DIR/\">" "$UI/index.html" || { echo "첫 화면을 만들지 못했어요" >&2; exit 1; }
rm "$UI/$DIR/index.html"
for n in 16 24 32 48 64 72 256; do cp "assets/spk/icon_$n.png" "$UI/images/photojam_$n.png"; done
cat > "$UI/manifest.json" <<EOF
{"name":"포토잼","short_name":"포토잼","start_url":"index.html","scope":"./","display":"standalone","background_color":"#1c1c1d","theme_color":"#1c1c1d","icons":[{"src":"images/photojam_256.png","sizes":"256x256","type":"image/png"}]}
EOF
# DSM 메인 메뉴의 아이콘. 누르면 새 탭으로 연다. 주소는 /부터 적는다. 개발자 문서의 예처럼 3rdparty/로 시작하면 DSM 7은 /webman/을 빼고 열어 페이지를 찾지 못한다
cat > "$UI/config" <<EOF
{".url":{"kr.photojam.app":{"type":"url","title":"포토잼","desc":"사진 보정","icon":"images/photojam_{0}.png","url":"/webman/3rdparty/photojam/index.html","allUsers":true}}}
EOF
cat > "$SPK/INFO" <<EOF
package="photojam"
version="$V-$BUILD"
os_min_ver="7.2-64561"
arch="noarch"
maintainer="photojam"
displayname="포토잼"
displayname_krn="포토잼"
description="브라우저로 여는 사진 보정 앱. 사진 계산은 여는 기기 안에서 합니다."
description_krn="브라우저로 여는 사진 보정 앱. 사진 계산은 여는 기기 안에서 합니다."
dsmuidir="ui"
dsmappname="kr.photojam.app"
ctl_stop="no"
instuninst_restart_services="nginx.service"
startstop_restart_services="nginx.service"
EOF
echo '{"defaults":{"run-as":"package"}}' > "$SPK/conf/privilege"
# 짧은 주소: DSM 주소/photojam. DSM의 nginx에 넘겨주기 규칙 하나를 더한다. 앱 패키지가 이 기능을 쓰는 것은 DSM 7.2부터 된다
# /photojam/update: 패키지 센터의 패키지 소스 주소. 패키지 센터는 소스에 POST를 보내는데 GitHub는 POST를 거절하므로, 303으로 GET으로 바꿔 넘긴다
# 규칙이 틀리면 DSM 화면까지 안 열릴 수 있으니, 고치면 desktop/test/spk-nginx.sh로 확인한다
mkdir -p dist-spk/pkg/etc
# v=: 새로 깔면 주소가 달라져서 브라우저가 갖고 있던 옛 첫 화면을 쓰지 않는다
cat > dist-spk/pkg/etc/photojam.conf <<EOF
location = /photojam { absolute_redirect off; return 302 /webman/3rdparty/photojam/index.html?v=$BUILD; }
location = /photojam/ { absolute_redirect off; return 302 /webman/3rdparty/photojam/index.html?v=$BUILD; }
location = /photojam/update { return 303 https://raw.githubusercontent.com/jaimeen77-cmyk/photojam-release/main/synology.json; }
EOF
echo '{"web-config":{"nginx-static-config":{"enable":[{"type":"dsm","relpath":"etc/photojam.conf"}]}}}' > "$SPK/conf/resource"
for s in preinst postinst preuninst postuninst preupgrade postupgrade start-stop-status; do printf '#!/bin/sh\nexit 0\n' > "$SPK/scripts/$s"; done
cp assets/spk/icon_64.png "$SPK/PACKAGE_ICON.PNG"; cp assets/spk/icon_256.png "$SPK/PACKAGE_ICON_256.PNG"
find dist-spk -type d -exec chmod 755 {} +; find dist-spk -type f -exec chmod 644 {} +; chmod 755 "$SPK"/scripts/*
tar --owner=0 --group=0 --numeric-owner --format=gnu -czf "$SPK/package.tgz" -C dist-spk/pkg ui etc
OUT=dist-spk/photojam-nas-$V.spk
tar --owner=0 --group=0 --numeric-owner --format=gnu -cf "$OUT" -C "$SPK" INFO package.tgz scripts conf PACKAGE_ICON.PNG PACKAGE_ICON_256.PNG
echo "$OUT ($(du -h "$OUT" | cut -f1))"
