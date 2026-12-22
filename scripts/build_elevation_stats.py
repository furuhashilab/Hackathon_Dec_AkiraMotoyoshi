"""地質区分ごとの標高の統計を作る (AWS Terrain Tiles Terrarium z13 を町内で格子サンプリング)。

実行(リポジトリ直下): python3 -I scripts/build_elevation_stats.py
依存: numpy pillow shapely   要ネットワーク (s3.amazonaws.com)
出力: data/processed/elevation_by_unit.json
注意: 標高は約0.0004°(約35m)間隔の格子点の値。町全体・系統別の統計も含める。
"""
import collections, io, json, math, urllib.request
import numpy as np
from PIL import Image
import shapely.geometry as sg
from shapely import contains_xy

Z = 13
N = 2 ** Z
STEP = 0.0004

def tile_of(lon, lat):
    return int((lon + 180) / 360 * N), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * N)

town = sg.shape(json.load(open('data/processed/town.geojson'))['features'][0]['geometry'])
b = town.bounds
x0, y1 = tile_of(b[0], b[1]); x1, y0 = tile_of(b[2], b[3])
tiles = {}
for x in range(x0, x1 + 1):
    for y in range(y0, y1 + 1):
        d = urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png').read()
        a = np.array(Image.open(io.BytesIO(d)).convert('RGB')).astype(float)
        tiles[(x, y)] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768

def elev(lon, lat):
    fx = (lon + 180) / 360 * N
    fy = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * N
    t = (int(fx), int(fy))
    return float(tiles[t][min(255, int((fy - t[1]) * 256)), min(255, int((fx - t[0]) * 256))])

gj = json.load(open('data/processed/geology.geojson'))
lons, lats = np.meshgrid(np.arange(b[0], b[2], STEP), np.arange(b[1], b[3], STEP * 0.82))
lons, lats = lons.ravel(), lats.ravel()
by_sym, by_fam, allv = collections.defaultdict(list), collections.defaultdict(list), []
unassigned = np.ones(len(lons), bool)
for f in gj['features']:
    g = sg.shape(f['geometry']); p = f['properties']
    m = unassigned & contains_xy(g, lons, lats)
    for lo, la in zip(lons[m], lats[m]):
        e = elev(lo, la)
        by_sym[p['symbol']].append(e); by_fam[p['family']].append(e); allv.append(e)
    unassigned &= ~m

def stat(v):
    v = np.array(v)
    return dict(n=int(len(v)), mean=int(round(v.mean())), median=int(round(float(np.median(v)))),
                min=int(round(v.min())), max=int(round(v.max())))

json.dump({'method': 'Terrarium z13 grid sample, step 0.0004 deg', 'town': stat(allv),
           'family': {k: stat(v) for k, v in by_fam.items()},
           'unit': {k: stat(v) for k, v in by_sym.items()}},
          open('data/processed/elevation_by_unit.json', 'w'), ensure_ascii=False, indent=1)
print('town', stat(allv)); print({k: stat(v) for k, v in by_fam.items()})
