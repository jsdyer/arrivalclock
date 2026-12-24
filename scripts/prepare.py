"""Build a compact, checked snapshot from the two reviewed Statistics Canada archives."""
from pathlib import Path
import csv, hashlib, io, json, re, sys, tempfile, zipfile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = json.loads((ROOT / 'source.json').read_text())

def dump(path, value):
    path.write_text(json.dumps(value, separators=(',', ':'), ensure_ascii=False) + '\n', encoding='utf8')

def parse_cells(values):
    if len(values) != 14:
        raise ValueError('Unexpected number of duration columns')
    if values == ['', 'x'] * 7:
        return 'x'
    if values == ['0', ''] * 6 + ['0', '...']:
        return 0
    result = []
    for i, (n, flag) in enumerate(zip(values[::2], values[1::2])):
        if flag == 'x' and n == '':
            result.append('x')
        elif flag == '...' and n == '0' and i == 6:
            result.append('...')
        elif not flag and (n.isdigit() or (i == 6 and re.fullmatch(r'\d+\.\d+', n))):
            result.append(float(n) if i == 6 else int(n))
        else:
            raise ValueError(f'Unexpected value {n} or symbol {flag} at column {i}')
    return result

def read_rows(z, name):
    with io.TextIOWrapper(z.open(name + '.csv'), encoding='utf-8-sig', newline='') as f:
        yield from csv.reader(f)

def parse_table(z):
    entries = {str(i): {} for i in range(1,5)}
    for row in read_rows(z, '98100504_MetaData'):
        if len(row) == 10 and row[0] in entries and row[3].isdigit():
            entries[row[0]][int(row[3])] = (row[1], row[2].strip('[]'), row[4])
    geo, time, modes, duration = entries.values()
    labels = lambda e: [e[k][0] for k in range(1,len(e)+1)]
    if [len(time),len(modes),len(duration)] != [16,21,7] or not geo:
        raise ValueError('Review the dimensions')
    rows = read_rows(z, '98100504')
    header = next(rows)
    if len(header) != 20 or header[:3] != ['REF_DATE','GEO','DGUID'] or any(title not in key for title,key in zip(labels(duration),header[6::2])):
        raise ValueError('Unexpected table header')
    size = len(time) * len(modes)
    data = {key: [None] * size for key in geo}
    ids, reordered = {}, {}
    n = 0
    for record, r in enumerate(rows,2):
        if not r:
            continue
        if len(r) != 20 or r[0] != SOURCE['year']:
            raise ValueError(f'Bad record {record}')
        place,t,m = map(int,r[5].split('.'))
        _,code,parent = geo[place]
        if (geo[place][0],time[t][0],modes[m][0]) != (r[1],r[3],r[4]) or not r[2].endswith(code) or ids.setdefault(place,r[2]) != r[2]:
            raise ValueError(f'Coordinate or DGUID mismatch at {record}')
        pos = (t-1)*len(modes)+m-1
        if data[place][pos] is not None:
            raise ValueError(f'Duplicate at {record}')
        data[place][pos] = parse_cells(r[6:])
        if record != (place-1)*size + pos+2:
            reordered.setdefault(place,{})[pos] = record
        n += 1
    if n != size * len(geo) or len(set(ids.values())) != len(geo):
        raise ValueError('Incomplete table')
    regions = {row[1]:{} for row in geo.values() if not row[2]}
    for key, (label,code,parent) in geo.items():
        if not re.fullmatch(r'\d{3}(?:\d{4}\.\d{2})?',code) or (parent and geo[int(parent)][1] != code[:3]):
            raise ValueError(f'Geography mismatch at {code}')
        regions[code[:3]][code] = [key,ids[key],label,data[key],reordered.get(key,{})]
    return dict(source=SOURCE, times=labels(time), modes=labels(modes), durations=labels(duration),
                regions={k:region[k][2] for k,region in regions.items()}, records=n, places=len(geo)), regions

def outlines(archive, regions):
    import shapefile, pyproj, shapely
    import numpy as np
    from shapely.geometry import shape
    f = lambda ext: io.BytesIO(archive.read('lct_000b21a_e.' + ext))
    reader = shapefile.Reader(shp=f('shp'), shx=f('shx'), dbf=f('dbf'))
    project = pyproj.Transformer.from_crs(f('prj').read().decode(), 'EPSG:4326', always_xy=True)
    result = {c:{} for c in regions}
    for item in reader.iterShapeRecords():
        k = item.record.CTUID
        if k in result[k[:3]] or item.record.DGUID != regions[k[:3]][k][1]:
            raise ValueError(f'Unmatched outline {k}')
        geom = shape(item.shape.__geo_interface__).simplify(SOURCE['simplifyMetres'],preserve_topology=True)
        rings = []
        for poly in shapely.get_parts(geom):
            for loop in [poly.exterior,*poly.interiors]:
                points = np.array(loop.coords)
                x,y = project.transform(points[:,0],points[:,1])
                ring = np.rint(np.column_stack((x,y))*100000).astype(int)
                if len(ring) > 3:
                    rings.append(ring[:-1].flatten().tolist())
        if not rings:
            raise ValueError('Missing geometry for '+k)
        result[k[:3]][k] = rings
    for c in result:
        if set(result[c]) != set(regions[c]) - {c}:
            raise ValueError('Boundary coverage mismatch in '+c)
    return result

def prepare(data,shapes):
    for archive, expected in [(data,'hash'),(shapes,'boundaryHash')]:
        if hashlib.sha256(Path(archive).read_bytes()).hexdigest() != SOURCE[expected]:
            raise ValueError('Source changed. Review the edition and both tables before importing.')
    with zipfile.ZipFile(data) as z:
        index, regions = parse_table(z)
    print('Checked', index['records'],'source records in',len(regions),'regions.',flush=True)
    with zipfile.ZipFile(shapes) as z:
        maps = outlines(z,regions)
    with tempfile.TemporaryDirectory(dir=ROOT) as stage:
        dest = Path(stage) / 'capture'
        dest.mkdir()
        dump(dest/'index.json',index)
        for code,area in regions.items():
            dump(dest/(code+'.json'),dict(areas=area,shapes=maps[code]))
        output = ROOT / 'web' / 'capture'
        previous = Path(stage)/'backup'
        if output.exists():
            output.rename(previous)
        try:
            dest.rename(output)
        except Exception:
            if previous.exists():
                previous.rename(output)
            raise
    print('Imported',index['places'],'geographies.')

if __name__ == '__main__':
    prepare(*sys.argv[1:])
