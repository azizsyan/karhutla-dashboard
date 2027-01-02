import json, sys
import pandas as pd
from shapely.geometry import shape, Point
from shapely.strtree import STRtree
from shapely import simplify

src, geo, out = sys.argv[1], sys.argv[2], sys.argv[3]
fix = {'DI. ACEH':'Aceh','NUSATENGGARA BARAT':'Nusa Tenggara Barat','DAERAH ISTIMEWA YOGYAKARTA':'DI Yogyakarta','DKI JAKARTA':'DKI Jakarta'}
def nm(s): return fix.get(s, s.title())
g = json.load(open(geo))
polys = [shape(f['geometry']).buffer(0) for f in g['features']]
names = [nm(f['properties']['Propinsi']) for f in g['features']]
tree = STRtree(polys)

d = pd.read_csv(src)
raw_n = len(d)
d = d[(d['type'] == 0) & (d['confidence'] != 'l')].copy()
prov = []
for la, lo in zip(d.latitude, d.longitude):
    p = Point(lo, la)
    hit = [i for i in tree.query(p) if polys[i].contains(p)]
    if hit: prov.append(hit[0]); continue
    i = tree.nearest(p)
    prov.append(i if polys[i].distance(p) < 0.15 else -1)
d['prov'] = prov
unassigned = (d.prov == -1).sum()
d = d[d.prov >= 0]
d['acq_date'] = pd.to_datetime(d.acq_date)
doy = d.acq_date.dt.dayofyear - 1
hour_wib = ((d.acq_time // 100) + 7) % 24
conf = d.confidence.map({'n': 0, 'h': 1})
dn = d.daynight.map({'D': 0, 'N': 1})
# columnar compact arrays
rows = {
  'lat': [round(x, 3) for x in d.latitude],
  'lon': [round(x, 3) for x in d.longitude],
  'doy': doy.tolist(),
  'hr': hour_wib.astype(int).tolist(),
  'frp': [round(x, 1) for x in d.frp],
  'conf': conf.astype(int).tolist(),
  'dn': dn.astype(int).tolist(),
  'prov': d.prov.astype(int).tolist(),
}
meta = {'year': 2024, 'provinces': names, 'source': 'NASA FIRMS VIIRS S-NPP 375m, Indonesia 2024',
        'raw_rows': raw_n, 'kept_rows': len(d), 'dropped_offshore': int(unassigned)}
def write_js(path, var, obj, note):
    with open(path, 'w') as f:
        f.write(f'/* {note} Dibuat oleh scripts/prep_data.py */\nwindow.{var} = ')
        json.dump(obj, f, separators=(',', ':'))
        f.write(';\n')

# Data disimpan sebagai file .js supaya index.html bisa dibuka langsung tanpa server
write_js(out + '/hotspots.js', 'KARHUTLA_HOTSPOTS', {'meta': meta, **rows}, 'Titik panas Karhutla Indonesia 2024, NASA FIRMS VIIRS S-NPP (sudah dibersihkan).')
# simplified province geojson
feats = []
for i, (pg, n) in enumerate(zip(polys, names)):
    s = simplify(pg, 0.02, preserve_topology=True)
    gj = json.loads(json.dumps(s.__geo_interface__))
    def rnd(c):
        return [rnd(x) for x in c] if isinstance(c[0], (list, tuple)) else [round(c[0], 3), round(c[1], 3)]
    gj['coordinates'] = rnd(gj['coordinates'])
    feats.append({'type': 'Feature', 'id': i, 'properties': {'id': i, 'name': n}, 'geometry': gj})
write_js(out + '/provinsi.js', 'KARHUTLA_PROVINSI', {'type': 'FeatureCollection', 'features': feats}, 'Batas 34 provinsi Indonesia (BAKOSURTANAL, disederhanakan).')
print(meta | {'provinces': len(names)})
print(d.groupby('prov').size().sort_values(ascending=False).head(8).rename(index=dict(enumerate(names))))
