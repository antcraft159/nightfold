#!/bin/sh
# 시험과 빌드를 거친 게임 파일만 공개 저장소에 올린다: npm run deploy
# 기획 원본과 소스는 비공개 저장소에만 둔다.
set -eu
REPO=https://github.com/antcraft159/nightfold-play.git
BRANCH=gh-pages
cd "$(dirname "$0")/.."

npm test
npm run build

# 빌드 결과에 예상 밖의 파일이 섞이면 올리지 않는다.
extra=$(find dist -type f ! -path dist/index.html ! -path dist/licenses.md ! -path dist/sitemap.xml ! -path 'dist/assets/*.js' ! -path 'dist/assets/*.css')
if [ -n "$extra" ]; then
  echo "배포 중단: 예상하지 않은 파일이 있습니다."; echo "$extra"; exit 1
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git init -q -b "$BRANCH" "$work"
git -C "$work" remote add origin "$REPO"
if git -C "$work" fetch -q --depth 1 origin "$BRANCH" 2>/dev/null; then
  git -C "$work" reset -q --soft FETCH_HEAD
fi
cp -R dist/. "$work"/
touch "$work/.nojekyll"
git -C "$work" add -A
if git -C "$work" diff --cached --quiet; then echo "바뀐 내용이 없습니다."; exit 0; fi
# 공개 커밋에는 개인 이메일 대신 GitHub 비공개용 주소를 쓴다.
git -C "$work" -c user.name=antcraft159 -c user.email=115403709+antcraft159@users.noreply.github.com commit -q -m "게임 배포"
git -C "$work" push origin "$BRANCH"
echo "배포 완료: https://antcraft159.github.io/nightfold-play/"
