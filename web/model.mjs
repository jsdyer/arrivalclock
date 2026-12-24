// All IDs are the publisher's member numbers or geographic codes.
export const starts = [null, null,300,330,360,390,420,450,480,510,540,600,660,720,960,1200,0]
export const order = [16,2,3,4,5,6,7,8,9,10,11,12,13,14,15]
export const morning = order.slice(1,9)
export const end = t => starts[order[order.indexOf(t)+1]] ?? 1440
export const period = (m,short=false) => {
  const min=m%60, hour=Math.floor(m/60)%12||12
  return hour+':'+String(min).padStart(2,'0')+(short?'':m<720?' am':' pm')
}
export const windowLabel = t => t===1?'All day':period(starts[t],true)+'–'+period(end(t)-1)
export const fmt = n => typeof n==='number'?n.toLocaleString('en-CA'):n==='x'?'Suppressed':'N/A'
export const modeLabel = (catalog,m) => m===1?'All modes':catalog.modes[m-1]
export const shortName = name => name.split(/\s*\(CMA\)|\s*\(CA\)/)[0]
export function unpack(row) {
  if(row===0)return [0,0,0,0,0,0,'...']
  if(row==='x')return Array(7).fill('x')
  return row
}
export function observation(catalog,data,{place,mode,time}) {
  const [id,dguid,name,rows,exceptions]=data.areas[place]
  const index=(time-1)*catalog.modes.length+mode-1
  const record=exceptions[index]??((id-1)*catalog.times.length*catalog.modes.length+index+2)
  const values=unpack(rows[index])
  return {count:values[0],minutes:values[6],values,coord:[id,time,mode].join('.'),record,dguid,name}
}
export function viewFrom(hash,defaults,catalog){
  const params=new URLSearchParams(hash.replace(/^#/,''))
  const place=params.get('place')??defaults.place
  const mode=Number(params.get('mode')??defaults.mode),time=Number(params.get('time')??defaults.time)
  if(!/^\d{3}(\d{4}\.\d{2})?$/.test(place) || !Object.hasOwn(catalog.regions,place.slice(0,3))
      || !Number.isInteger(mode) || !catalog.modes[mode-1] || !order.includes(time))return null
  return {place,mode,time}
}
export const fragment = ({place,mode,time})=>'#'+new URLSearchParams({place,mode,time})
export function morningPeak(rows) {
  const max=Math.max(...rows.map(r=>typeof r.count==='number'?r.count:-1))
  return max<=0?[]:rows.filter(r=>r.count===max)
}
export function sortedTracts(catalog,data,view){
  const index=(view.time-1)*catalog.modes.length+view.mode-1
  return Object.keys(data.shapes).map(place=>{
    const v=data.areas[place][3][index]
    return {place,count:Array.isArray(v)?v[0]:v}
  }).sort((a,b)=>(b.count==='x'?-1:b.count)-(a.count==='x'?-1:a.count)||a.place.localeCompare(b.place))
}
export function makeCsv(catalog,data,view) {
  const rows=[['Year','Area','DGUID','Main mode of commuting','Time arriving at work','Coordinate','CSV record',...catalog.durations]]
  for(const time of [1,...order]){
    const obs=observation(catalog,data,{...view,time})
    rows.push([catalog.source.year,obs.name,obs.dguid,catalog.modes[view.mode-1],catalog.times[time-1],obs.coord,obs.record,...obs.values])
  }
  return rows.map(row=>row.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n'
}
export function contains(rings,latitude,longitude){
  const x=longitude*1e5,y=latitude*1e5
  let inside=false
  for (const r of rings) {
    for (let i=0,j=r.length-2;i<r.length;j=i,i+=2){
      if ((r[i+1]>y)!==(r[j+1]>y) && x<(r[j]-r[i])*(y-r[i+1])/(r[j+1]-r[i+1])+r[i])inside=!inside
    }
  }
  return inside
}
