import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {starts, end, order, windowLabel, observation, viewFrom, fragment, morningPeak, contains, makeCsv, sortedTracts, unpack} from '../web/model.mjs'
const json=f=>JSON.parse(readFileSync(new URL('../web/'+f+'.json',import.meta.url)))
const catalog=json('capture/index'), halifax=json('capture/205'), presets=json('presets')
const selected=presets.default
test('all arrival windows cover exactly one local day',()=>{
  let minute=0
  for(const t of order){assert.equal(starts[t],minute);minute=end(t)}
  assert.equal(minute,1440)
  assert.equal(windowLabel(16),'12:00–4:59 am')
  assert.equal(windowLabel(15),'8:00–11:59 pm')
  assert.equal(windowLabel(7),'7:30–7:59 am')
})
test('reproduces two source records and a published duration mean',()=>{
  const h=observation(catalog,halifax,selected)
  assert.equal(h.count,22525)
  assert.equal(h.coord,'1065.7.1')
  assert.equal(h.record,357632)
  assert.equal(h.minutes,22.9)
  const v=observation(catalog,json('capture/933'),{place:'933',mode:1,time:8})
  assert.equal(v.record,1807829);assert.equal(v.count,112030)
  assert.equal(observation(catalog,halifax,{...selected,time:1}).count,141780)
})
test('links validate member bounds and accept a tract beyond presets',()=>{
  const added={place:'2050009.00',mode:18,time:16}
  assert.deepEqual(viewFrom(fragment(added),selected,catalog),added)
  for(const str of ['#mode=0','#place=xxx','#time=1','#time=17','#mode=22'])assert.equal(viewFrom(str,selected,catalog),null)
  assert.equal(observation(catalog,halifax,added).dguid,'2021S05072050009.00')
  for(const e of presets.examples){
    const view=viewFrom(fragment(e),selected,catalog)
    assert.ok(observation(catalog,json('capture/'+view.place.slice(0,3)),view).count>0)
  }
})
test('unavailable averages and suppressed rows are distinct from zero',()=>{
  assert.deepEqual(unpack(0),[0,0,0,0,0,0,'...'])
  assert.equal(observation(catalog,halifax,{...selected,place:'2050132.09'}).count,'x')
  assert.deepEqual(morningPeak([{count:0},{count:'x'}]),[])
  assert.equal(morningPeak([{count:2},{count:2},{count:1}]).length,2)
  assert.equal(sortedTracts(catalog,halifax,selected)[0].count,3465)
})
test('on-device tract lookup respects polygon holes',()=>{
  const rings=[[0,0,100000,0,100000,100000,0,100000],[20000,20000,40000,20000,40000,40000,20000,40000]]
  assert.equal(contains(rings,.3,.3),false)
  assert.equal(contains(rings,.4,.7),true)
  assert.equal(contains(halifax.shapes['2050009.00'],44.648,-63.575),true)
  const file=makeCsv(catalog,halifax,selected)
  assert.equal(file.trim().split('\r\n').length,17)
  assert.match(file,/"1065.7.1","357632","22525"/)
})
