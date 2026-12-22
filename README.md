# 横瀬の地形×地質 3Dマップ（YOKOZE Atlas）

古橋研究室オンラインハッカソン 2026-2027 12月分（ソロ・成果発表 12/22）。
テーマ「横瀬の地形×地質 3D ― 海の底だった地面を歩く」。

MapLibre GL JS で横瀬町の地形（3D・赤色立体図）に産総研シームレス地質図V2を重ねる。
町内の地質は、面積で約7割が付加体（もとは海洋プレート上の堆積物・海底の岩石が陸側に押し付けられたもの）。初期視点は、町の北から南東の山地を見て、斜面に沿って 変成岩（青）→チャート（赤）→混在岩（茶）の帯が並ぶ様子が見える向きにしてある。

**公開ページ**: <https://furuhashilab.github.io/Hackathon_Dec_AkiraMotoyoshi/>

## 見かた・使い方

- 起動: リポジトリ直下で `python3 -m http.server 8000` → <http://localhost:8000/>（ファイルを直接開くと `fetch` が動かない）。実行時に国土地理院・AWS・unpkg からタイル/ライブラリを取得するのでネットワークが要る。
- 初回表示は、導入カード →「ツアーを始める」（6ステップ・約3分）または「自由に見る」。
- パネルは4タブ: **ツアー**（カメラが動く解説、模式図つき。← → キーでも移動） / **凡例**（系統別・面積順、クリックでその岩だけ強調、地質の濃さ・地形の強調・下地切替） / **詳細**（地図の色をクリックでも開く: 平易な解説・時代・面積・標高・産総研の元の区分名） / **データ**（出典・限界・未確認事項）。
- URL: `#t1`〜`#t6` でツアーの該当ステップから開く。`?intro=0` で導入を省略。`?cam=経度,緯度,zoom,pitch,bearing` でカメラ指定。
- スマホ: 下部シート（つまみで開閉）。

## スクリーンショット（参考）

実際の画面は上の「見かた・使い方」の手順で起動して確認する。以下は撮影時の画面。

| デスクトップ | スマホ |
|---|---|
| ![導入](docs/screenshots/desktop-0-intro.png) | ![導入（スマホ）](docs/screenshots/mobile-0-intro.png) |
| ![ツアー1 俯瞰](docs/screenshots/desktop-1-tour.png) | ![ツアー1（スマホ）](docs/screenshots/mobile-1-tour.png) |
| ![ツアー2 付加体](docs/screenshots/desktop-2-tour.png) | ![ツアー2（スマホ）](docs/screenshots/mobile-2-tour.png) |
| ![ツアー3 高い所と低い所](docs/screenshots/desktop-3-tour.png) | ![ツアー3（スマホ）](docs/screenshots/mobile-3-tour.png) |
| ![ツアー4 チャート・石灰岩・玄武岩](docs/screenshots/desktop-4-tour.png) | ![ツアー4（スマホ）](docs/screenshots/mobile-4-tour.png) |
| ![ツアー5 変成岩](docs/screenshots/desktop-5-tour.png) | ![ツアー5（スマホ）](docs/screenshots/mobile-5-tour.png) |
| ![ツアー6 行ってみよう](docs/screenshots/desktop-6-tour.png) | ![ツアー6（スマホ）](docs/screenshots/mobile-6-tour.png) |
| ![詳細パネル](docs/screenshots/desktop-7-detail.png) | ![詳細パネル（スマホ）](docs/screenshots/mobile-7-detail.png) |

## データ一覧と出典

| ファイル | 内容 | 出典・ライセンス |
|---|---|---|
| `data/raw/seamlessV2_shape_5339.zip` | 20万分の1日本シームレス地質図V2 ベクター（区画5339, 2026-05-10更新） | 産総研 地質調査総合センター, 政府標準利用規約（第2.0版, CC BY 4.0 互換）。<https://gbank.gsj.jp/seamless/download/shape/seamlessV2_shape_5339.zip> |
| `data/raw/N03-20240101_11_GML.zip` | 国土数値情報 行政区域データ 2024-01-01 時点・埼玉県 | 国土交通省 国土数値情報, 公共データ利用規約（PDL1.0, CC BY 4.0 互換）。<https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2024.html> |
| `data/processed/geology.geojson` | 横瀬町内の地質ポリゴン 34個・14区分（町境で切り出し, 表示色 `color`・系統 `family` 付き） | 上記2データの加工物 |
| `data/processed/geology.fgb` | 同上の FlatGeobuf 版（EPSG:4326） | 同上 |
| `data/processed/town.geojson` | 横瀬町の町境（市区町村コード 11361） | 国土数値情報 N03 の加工物 |
| `data/processed/geology_summary.csv` | 区分ごとの面積・割合（平面直角IX系で計算） | 同上 |
| 赤色立体図 | 国土地理院タイル（実行時に取得） | 国土地理院 |
| 標高 | AWS Terrain Tiles（Terrarium, 実行時に取得） | AWS Terrain Tiles の帰属表示に従う |

出典表記（編集・加工の明示）:
- 地質: シームレス地質図V2 © 産総研 地質調査総合センター（町境で切り出し、表示色を付与するなど加工）
- 町境: 「国土数値情報 行政区域データ」（国土交通省）をもとに作成（横瀬町を抽出）
- 地図: 国土地理院（赤色立体図）

## 変換手順

```bash
pip install pyshp shapely pyproj pyogrio numpy pillow
python3 -I scripts/build_geology.py   # リポジトリ直下で実行
```

`scripts/build_geology.py` が行うこと:
1. `N03-20240101_11_GML.zip` から横瀬町（N03_007 = 11361）を抽出し `town.geojson` に保存。
2. シームレス地質図 区画5339 の面ポリゴンを町境で切り出し（`intersection`）、`legend.tsv` の岩相・時代を結合。
3. 表示色（後述）を付与して `geology.geojson` と `geology.fgb`（FlatGeobuf, pyogrio/GDAL）に出力。
4. 面積集計を `geology_summary.csv` に出力。

ブラウザ側は `geology.geojson` を MapLibre の GeoJSON ソースとして読む。FlatGeobuf 版は GIS（QGIS 等）や HTTP Range 読み込み用。PMTiles は作っていない。

## 配色

シームレス地質図の標準色は似た区分（混在岩2区分・チャート2区分・玄武岩2区分など）が見分けにくいので、独自に付け直した（`scripts/build_geology.py` の `COLORS`）。
- 系統を色相で分ける: 付加体＝暖色（茶・赤・ピンク・オリーブ・肌色）、変成岩＝青紫、堆積岩＝黄〜灰緑。
- 色覚シミュレーション（Machado 2009 の P/D/T 型・CIELAB ΔE）で全組み合わせを点検し、最小色差が 4.7 → 8.3 になるよう3区分の色を調整した（前〜中期ジュラ紀玄武岩を濃い緑、後期ジュラ〜前期白亜紀玄武岩を明るい黄緑、後期更新世の段丘堆積物を橙黄に変更）。それでも似て見える組み合わせは残るので、画面は色だけに頼らず、凡例の文字・クリックでの強調・地質の輪郭線で区別できるようにしてある。
- 付加体は岩相で色相を変え、時代で明暗を変える（前〜中期ジュラ紀＝濃い色、後期ジュラ〜前期白亜紀＝明るい色）。
- 元の標準色は `rgb_gsj` プロパティに残してある。

## 町境と範囲

町境は国土数値情報 N03（2024-01-01）で町内に切り出している。町の面積49.29 km² のうち地質図で覆えているのは48.32 km²（約98%）。区画5339の北端が北緯36.0°のため、町の最北部（北緯36.0〜36.009°付近）は地質データがなく、ポリゴンが無い。国土数値情報の注記どおり、境界が暫定の地域がある。

## 面積の内訳（町内, 地質図の面積）

付加体 70.1%（混在岩 44.2% / チャート 14.2% / 石灰岩 4.9% / 玄武岩 6.9%）／ 変成岩 16.6% ／ 堆積岩 13.3%。詳細は `geology_summary.csv`。

## 注意

- 岩の帯が尾根と揃うかどうかは定量的には確認していない（大きなポリゴンの長軸方位は一方向に揃わない）。初期視点は、見える範囲で斜面に沿った帯が分かりやすい向きを選んだもの。

## 標高と地質（画面の「だから何」の根拠）

`python3 -I scripts/build_elevation_stats.py`（要ネットワーク, numpy・pillow・shapely）が、AWS Terrarium z13 を約35 m間隔でサンプルし、地質区分ごとの標高を `data/processed/elevation_by_unit.json` に出す。結果: 堆積岩はすべて標高213〜372 m、付加体は241〜1288 m、変成岩は255〜970 m。**確認したのは標高の差まで**で、「硬い岩が山として残る」という説明は一般論であり、横瀬での検証ではない。「岩の帯が尾根と揃う」ことも定量確認していない。

## 構成

- `index.html` — 画面
- `css/app.css`, `js/app.js` — 見た目と動作
- `data/tour.json` — ツアーの文言とカメラ位置（コードと分けてある）
- `data/units.json` — 地質区分ごとの平易な解説・年代の概数（ICS の区切りに基づく目安）
- `data/raw/` — 元データ
- `data/processed/` — 変換後データ
- `scripts/` — 変換・統計スクリプト
- `docs/talk.md` — 発表メモ（3分）、`docs/screenshots/` — 画面写真
- `prototypes/` — 検証用の試作

## ライセンス

[CC BY 4.0](LICENSE)。`LICENSE` は自作部分に適用し、元データには各配布元の条件が適用される。

自作部分（コード・加工データ）は原則 CC BY 4.0。元データ（地質図・国土数値情報）は上記の各規約に従い、出典を明記すること。
