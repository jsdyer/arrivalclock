import io
import csv
import json
from pathlib import Path
import sys
import unittest
import zipfile
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import prepare

CAPTURE = prepare.ROOT / 'web/capture'

class Capture(unittest.TestCase):
    def test_coverage(self):
        index = json.loads((CAPTURE/'index.json').read_text())
        self.assertEqual(index['source'],prepare.SOURCE)
        count = 0
        for code in index['regions']:
            block = json.loads((CAPTURE/(code+'.json')).read_text())
            self.assertEqual(set(block['areas']),set(block['shapes'])|{code})
            for k, (member,dguid,name,rows,exceptions) in block['areas'].items():
                self.assertTrue(dguid.endswith(k))
                self.assertEqual(len(rows),len(index['times'])*len(index['modes']))
                self.assertNotIn(None,rows)
                count += len(rows)
        self.assertEqual(count,index['records'])
        self.assertEqual(count,2115792)
        self.assertEqual(index['places'],6297)

    def test_missing_or_invalid(self):
        self.assertEqual(prepare.parse_cells(['','x']*7),'x')
        self.assertEqual(prepare.parse_cells(['0','']*6+['0','...']),0)
        self.assertEqual(prepare.parse_cells(['0','']*6+['','x'])[-1],'x')
        for values in [['','']*7,['1','X']*7,['1','']*6]:
            with self.assertRaises(ValueError):
                prepare.parse_cells(values)

    def table(self, order):
        content=io.BytesIO()
        def encode(rows):
            f=io.StringIO()
            csv.writer(f).writerows(rows)
            return f.getvalue()
        dims=[['Region'],[f'time{i}' for i in range(16)],[f'mode{i}' for i in range(21)],[f'min{i}' for i in range(7)]]
        meta=[[str(d),name,'[205]' if d==1 else '',str(i),'','','','','','']
              for d,names in enumerate(dims,1)for i,name in enumerate(names,1)]
        rows=[['REF_DATE','GEO','DGUID','time','mode','coord']+sum(([x,''] for x in dims[-1]),[])]
        for pos in order:
            t,m=divmod(pos,21)
            rows.append(['2021','Region','2021S0503205',dims[1][t],dims[2][m],f'1.{t+1}.{m+1}']+[str(pos),'']*7)
        with zipfile.ZipFile(content,'w')as z:
            z.writestr('98100504_MetaData.csv',encode(meta))
            z.writestr('98100504.csv',encode(rows))
        with zipfile.ZipFile(content) as z:
            return prepare.parse_table(z)[1]['205']['205']

    def test_reordered_records_retain_provenance_and_reject_truncation(self):
        first=self.table(range(336))
        second=self.table(reversed(range(336)))
        self.assertEqual(first[3],second[3])
        self.assertEqual(second[4][0],337)
        for order in [range(335),[*range(335),3]]:
            with self.assertRaises(ValueError):
                self.table(order)
