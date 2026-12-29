#!/bin/sh
# CW トレーナーを最新版に更新する（NAS 上で、管理者として実行）
#   sh /share/Docker/cw-trainer/update.sh
# ASUSTOR では管理者のホームフォルダの git 設定が消えることがあるため、
# 「安全なフォルダ」の指定をこのスクリプトの中で行う。
set -e
cd "$(dirname "$0")"
DIR="$(pwd)"

if [ "$(id -u)" != "0" ]; then
  echo "管理者で実行してください（先に sudo -i）"
  exit 1
fi

echo "== 最新のコードを取り込みます =="
git -c safe.directory="$DIR" pull --ff-only

echo "== ビルドし直して起動します =="
if docker compose version >/dev/null 2>&1; then
  docker compose up -d --build
else
  docker-compose up -d --build
fi

echo "== 状態 =="
docker ps --filter name=cw-trainer
echo "完了しました。ブラウザのページを再読み込みしてください。"
