"""シームレス地質図V2 区画5339 を横瀬町の町境で切り出し、GeoJSON / FlatGeobuf / 集計CSVを作る。

実行(リポジトリ直下で): python3 -I scripts/build_geology.py
依存: pyshp shapely pyproj pyogrio  (pip install pyshp shapely pyproj pyogrio)

入力  data/raw/seamlessV2_shape_5339.zip   産総研 シームレス地質図V2 (区画5339)
      data/raw/N03-20240101_11_GML.zip      国土数値情報 行政区域 2024-01-01 埼玉県
出力  data/processed/town.geojson           横瀬町の町境 (N03, 市区町村コード 11361)
      data/processed/geology.geojson        町内の地質ポリゴン (町境で切り出し)
      data/processed/geology.fgb            同, FlatGeobuf
      data/processed/geology_summary.csv    区分ごとの面積・割合
"""
import csv, io, json, os, tempfile, zipfile, collections
import shapefile
from shapely.geometry import shape, mapping
from shapely.ops import unary_union
from pyproj import Transformer
import numpy as np
import pyogrio.raw
import shapely

GEO_ZIP = 'data/raw/seamlessV2_shape_5339.zip'
N03_ZIP = 'data/raw/N03-20240101_11_GML.zip'
TOWN_CODE = '11361'  # 埼玉県秩父郡横瀬町
OUT = 'data/processed'

# --- 表示色 (系統 = 色相, 同系統内は岩相で色相をずらし、時代で明暗をつける) -------------
# 付加体=暖色(茶・赤・オリーブ・肌色) / 変成岩=青紫 / 堆積岩=黄〜灰緑
COLORS = {
    'J1-22_sx_J1':        ('#7a3b1c', '付加体'),   # 混在岩 前〜中期ジュラ紀 (濃い茶)
    'J24-K11_sx_J3':      ('#d08a52', '付加体'),   # 混在岩 後期ジュラ〜前期白亜紀 (明るい茶)
    'C13-J1_soh_J1':      ('#a3173a', '付加体'),   # チャート 前〜中期ジュラ紀 (濃い赤)
    'P12-J31_soh_J3':     ('#f08aa0', '付加体'),   # チャート 後期ジュラ〜前期白亜紀 (ピンク)
    'C13-P1_vbs_o_J1':    ('#1f5a3a', '付加体'),   # 玄武岩 前〜中期ジュラ紀 (濃い緑)
    'P12-Tr32_vbs_o_J3':  ('#b5cc3a', '付加体'),   # 玄武岩 後期ジュラ〜前期白亜紀 (黄緑)
    'P12-J_sol_J3':       ('#f7d6c8', '付加体'),   # 石灰岩 後期ジュラ〜前期白亜紀 (淡いサーモン)
    'C13-Tr_sol_J1':      ('#b99a6e', '付加体'),   # 石灰岩 前〜中期ジュラ紀 (カーキ)
    'K122-Pg12_mrbs_hc':  ('#3f55b5', '変成岩'),   # 変成玄武岩 三波川帯 (青)
    'K122-Pg12_mscpe_hc': ('#9a7bd6', '変成岩'),   # 泥質片岩 三波川帯 (薄紫)
    'N1_soc':             ('#7c8f86', '堆積岩'),   # 海成層 礫岩 (灰緑)
    'N1_sosma':           ('#a9bec4', '堆積岩'),   # 海成層 砂岩泥岩互層 (灰青)
    'Q32-33_std':         ('#e8a317', '堆積岩'),   # 段丘堆積物 (橙黄)
    'Q22_std':            ('#f2e99c', '堆積岩'),   # 段丘堆積物 (淡黄)
    'H_sad':              ('#ffb000', '堆積岩'),   # 谷底平野・河川堆積物 (橙黄)
}

def rnd(o):
    return [rnd(x) for x in o] if isinstance(o, (list, tuple)) else round(o, 6)

# 町境 -----------------------------------------------------------------------
n03 = zipfile.ZipFile(N03_ZIP)
tmp = tempfile.mkdtemp()
for ext in ('shp', 'shx', 'dbf'):
    open(f'{tmp}/n.{ext}', 'wb').write(n03.read(f'N03-20240101_11.{ext}'))
rd = shapefile.Reader(f'{tmp}/n', encoding='utf-8')
parts = [shape(sr.shape.__geo_interface__) for sr in rd.iterShapeRecords() if sr.record['N03_007'] == TOWN_CODE]
town = unary_union(parts)
tg = json.loads(json.dumps(mapping(town))); tg['coordinates'] = rnd(tg['coordinates'])
json.dump({'type': 'FeatureCollection', 'name': 'yokoze_town', 'features': [{'type': 'Feature',
  'properties': {'name': '横瀬町', 'code': TOWN_CODE, 'source': '国土数値情報 行政区域データ N03-2024 (国土交通省)'},
  'geometry': tg}]}, open(f'{OUT}/town.geojson', 'w'), ensure_ascii=False, separators=(',', ':'))

# 地質 -----------------------------------------------------------------------
z = zipfile.ZipFile(GEO_ZIP)
rows = list(csv.reader(io.StringIO(z.read('legend.tsv').decode('utf-8')), delimiter='\t'))
legend = {d['symbol']: d for d in (dict(zip(rows[0], r)) for r in rows[1:])}
for ext in ('shp', 'shx', 'dbf'):
    open(f'{tmp}/p.{ext}', 'wb').write(z.read(f'5339_poly.{ext}'))
rd = shapefile.Reader(f'{tmp}/p', encoding='utf-8')
to_m = Transformer.from_crs(4612, 6677, always_xy=True).transform  # 平面直角IX系
feats, geoms, area = [], [], collections.defaultdict(float)
for sr in rd.iterShapeRecords():
    g = shape(sr.shape.__geo_interface__)
    if not g.intersects(town): continue
    g = g.intersection(town)
    if g.is_empty or g.area == 0: continue
    sym = sr.record['symbol']; lg = legend.get(sym, {})
    a = shapely.transform(g, lambda c: np.column_stack(to_m(c[:,0], c[:,1]))).area
    area[sym] += a
    color, family = COLORS[sym]
    props = dict(symbol=sym, ser=sr.record['ser'], family=family, color=color,
        age_ja=lg.get('formationAge_ja'), age_en=lg.get('formationAge_en'),
        group_ja=lg.get('group_ja'), lithology_ja=lg.get('lithology_ja'),
        lithology_en=lg.get('lithology_en'),
        rgb_gsj=f"rgb({lg.get('r')},{lg.get('g')},{lg.get('b')})", area_km2=round(a/1e6, 4))
    gj = json.loads(json.dumps(mapping(g))); gj['coordinates'] = rnd(gj['coordinates'])
    feats.append({'type': 'Feature', 'properties': props, 'geometry': gj})
    geoms.append((props, g))
json.dump({'type': 'FeatureCollection', 'name': 'yokoze_geology', 'features': feats},
  open(f'{OUT}/geology.geojson', 'w'), ensure_ascii=False, separators=(',', ':'))

# FlatGeobuf (EPSG:4326 として書き出し。JGD2000/2011 との差は数cm程度) ---------------------
keys = list(geoms[0][0].keys())
fields = [[p[k] for p, _ in geoms] for k in keys]
fa = [np.array(f, dtype=object if isinstance(f[0], str) else float) for f in fields]
if os.path.exists(f'{OUT}/geology.fgb'): os.remove(f'{OUT}/geology.fgb')
pyogrio.raw.write(f'{OUT}/geology.fgb', geometry=shapely.to_wkb([g for _, g in geoms]), field_data=fa,
    fields=keys, geometry_type='Unknown', crs='EPSG:4326', driver='FlatGeobuf', layer='geology')

tot = sum(area.values())
with open(f'{OUT}/geology_summary.csv', 'w', newline='') as f:
    w = csv.writer(f); w.writerow(['symbol','lithology_ja','group_ja','age_ja','area_km2','share_pct'])
    for s, a in sorted(area.items(), key=lambda x: -x[1]):
        l = legend[s]; w.writerow([s, l['lithology_ja'], l['group_ja'], l['formationAge_ja'], round(a/1e6,3), round(a/tot*100,1)])
print(len(feats), 'features', len(area), 'units', round(tot/1e6, 2), 'km2 (town polygon area', round(shapely.transform(town, lambda c: np.column_stack(to_m(c[:,0], c[:,1]))).area/1e6, 2), 'km2)')
