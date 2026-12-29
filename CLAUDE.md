# CLAUDE.md — CW トレーナー

モールス符号（欧文）の送受信を練習するセルフホストの Web アプリ。
利用者は日本語で話す。**返答・コミットメッセージ・UI の文言は日本語**で。

## 構成
- 静的ファイルだけ（`web/`、素の JS の ES モジュール、ビルドなし・依存なし）を nginx で配る。サーバー側の処理・DB はない
- `web/js/morse.js`（符号表・PARIS/Farnsworth の計算・答え合わせ）、`keyer.js`（アイアンビック A/B・縦振れ・文字の組み立て）、`lessons.js`（教材）は画面に依存しない。`test/` で検証
- `audio.js`（側音・お手本）、`input.js`（パドル・キー・マウス・タッチ → 左右の押し離し）、`tape.js`、`store.js`（localStorage の `cw.*`）、`app.js`（画面）

## 守ること
- Claude API などの外部サービスを使わない。CDN にも頼らない
- **LAN の `http://<NAS の IP>` で開く前提**。HTTPS でしか動かない機能（Web MIDI・WebHID・AudioWorklet・Service Worker・Clipboard など）は使わない
- パドルの信号は製品・モードで違うので決め打ちしない（自動判別＋登録）
- 無効（disabled）なボタンの上ではマウスのイベントが届かない。マウスの信号のパドルで使う場面のボタンは無効にしない
- 色だけで状態を表さない（記号・文言・下線を併用）
- localStorage の既存の設定・成績が読めなくなる変更をしない

## 本番環境
- ASUSTOR NAS の `/share/Docker/cw-trainer`。利用者は PR をマージし、NAS で `update.sh` を実行するだけ。手作業が増える変更は避ける
