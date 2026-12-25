import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {morningSeries,grade,difference,loadFraction,rushLink,rushFrom} from '../web/rush-model.mjs'

const read=name=>JSON.parse(readFileSync(new URL('../web/'+name+'.json',import.meta.url)))
const catalog=read('capture/index')
const presets=read('presets')
const first=presets.challenges[0]
const halifax=read('capture/205')
const transit=morningSeries(catalog,halifax,'205',12)
const auto=morningSeries(catalog,halifax,'205',2)
test('the Halifax peak gap uses all eight local arrival intervals and source records',()=>{
  assert.deepEqual(transit.rows.map(r=>r.count),[50,80,375,1085,1270,1325,1595,1215])
  assert.deepEqual(auto.rows.map(r=>r.count),[1620,3085,6945,13265,15970,19470,17290,10475])
  assert.equal(transit.peaks[0].record,357664)
  assert.equal(transit.peaks[0].coord,'1065.8.12')
  assert.equal(auto.peaks[0].record,357633)
  assert.equal(auto.peaks[0].coord,'1065.7.2')
  assert.equal(loadFraction(transit,6),1)
  assert.equal(loadFraction(auto,6),17290/19470)
  assert.equal(difference(transit,auto),30)
  assert.equal(difference(auto,transit),-30)
  assert.equal(difference(auto,auto),0)
  assert.equal(grade(transit,8),0)
  assert.equal(grade(transit,2),180)
  assert.equal(grade(transit,null),null)
})
test('a tract tie accepts either peak and gives no single offset',()=>{
  const bikes=morningSeries(catalog,halifax,'2050009.00',19)
  assert.deepEqual(bikes.peaks.map(r=>r.time),[6,8])
  assert.equal(grade(bikes,6),0)
  assert.equal(grade(bikes,8),0)
  assert.equal(grade(bikes,7),30)
  assert.equal(difference(bikes,transit),null)
})
test('suppression and zero are distinct, and neither yields a guessable peak',()=>{
  const confidential=morningSeries(catalog,halifax,'2050132.09',1)
  assert.equal(confidential.suppressed,true)
  assert.equal(grade(confidential,8),null)
  assert.equal(loadFraction(confidential,6),null)
  const blank=morningSeries(catalog,halifax,'205',14)
  assert.equal(blank.suppressed,false)
  assert.equal(blank.peaks.length,0)
  const partial=structuredClone(halifax)
  partial.areas['205'][3][catalog.modes.length+11]='x'
  const missing=morningSeries(catalog,partial,'205',12)
  assert.equal(missing.rows[6].count,1595)
  assert.equal(missing.peaks.length,0)
})
test('pairs round trip across regions, modes and tracts beyond presets',()=>{
  const added={place:'933',mode:18,time:9,against:'2050009.00',compare:1,view:'peak'}
  assert.deepEqual(rushFrom(rushLink(added),first,catalog),added)
  assert.equal(rushLink({...first,view:'peak'}),'#place=205&mode=12&time=8&compare=2&view=peak')
  for(const params of ['view=bad','view=peak&time=10','view=guess&against=999','view=peak&compare=50','view=guess&mode=0']){
    assert.equal(rushFrom('#'+params,first,catalog),null)
  }
  for(const entry of presets.challenges){
    const pair=rushFrom(rushLink(entry),first,catalog)
    assert.equal(pair.view,'guess')
    for(const [place,mode] of [[pair.place,pair.mode],[pair.against,pair.compare]]){
      const series=morningSeries(catalog,read('capture/'+place.slice(0,3)),place,mode)
      assert.ok(series.peaks.length)
    }
  }
})
