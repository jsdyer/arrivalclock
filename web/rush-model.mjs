import {morning, starts, observation, morningPeak, modeLabel, shortName, viewFrom} from './model.mjs'

export function rushFrom(hash,defaults,catalog){
  const params=new URLSearchParams(hash.slice(1))
  const view=params.get('view')
  const first=viewFrom(hash,defaults,catalog)
  const compare=Number(params.get('compare')??defaults.compare)
  const against=params.get('against')??first?.place
  if(!['guess','peak'].includes(view)||!first||!morning.includes(first.time))return null
  if(!viewFrom('',{place:against,mode:compare,time:first.time},catalog))return null
  return {...first,compare,against,view}
}

export function rushLink({place,mode,time,compare,against=place,view='guess'}){
  const params=new URLSearchParams({place,mode,time,compare})
  if(against!==place)params.set('against',against)
  params.set('view',view)
  return '#'+params
}

export function morningSeries(catalog,data,place,mode){
  const area=shortName(catalog.regions[place.slice(0,3)])+(place.length>3?' · tract '+place.slice(3):'')
  const rows=morning.map(time=>({time,...observation(catalog,data,{place,mode,time})}))
  const suppressed=rows.some(row=>!Number.isFinite(row.count))
  const peaks=suppressed?[]:morningPeak(rows)
  return {area,place,mode,label:modeLabel(catalog,mode),rows,peaks,suppressed}
}

export function difference(a,b){
  if(a.peaks.length!==1||b.peaks.length!==1)return null
  return starts[a.peaks[0].time]-starts[b.peaks[0].time]
}

export function grade(series,time){
  if(!series.peaks.length||!morning.includes(time))return null
  return Math.min(...series.peaks.map(r=>Math.abs(starts[r.time]-starts[time])))
}


// Both the lane and column lengths are fractions of the same group's peak.
export function loadFraction(series,index){
  return series.peaks.length?series.rows[index].count/series.peaks[0].count:null
}
