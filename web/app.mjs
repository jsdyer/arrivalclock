import {starts,end,order,morning,windowLabel,fmt,modeLabel,shortName,observation,viewFrom,fragment,morningPeak,makeCsv} from './model.mjs'
import {rushHour} from './rush.mjs'
import {rushFrom,rushLink} from './rush-model.mjs'
import {mapExplorer} from './map.mjs'
const $=id=>document.getElementById(id)
const el=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n}
const press=(button,on)=>button.setAttribute('aria-pressed',String(on))
const add=(id,name,value)=>$(id).add(new Option(name,value))
const json=async path=>{const res=await fetch('./'+path);if(!res.ok)throw Error('Cannot load '+path);return res.json()}
const change=(values)=>{$('hint').textContent='';stop();openView({...view,...values})}
let catalog,presets,data,region,view,timer,downloader,rush,lastPair,revision=0
// Reuse the current pair without keeping a national map in memory.
const recent=new Map()
function loadRegion(code){
  if(!recent.has(code)){
    if(recent.size>=3)recent.delete(recent.keys().next().value)
    const request=json('capture/'+code+'.json')
    recent.set(code,request)
    request.catch(()=>{if(recent.get(code)===request)recent.delete(code)})
  }
  return recent.get(code)
}
function panel(game){
  $('loading').hidden=true
  $('switch').hidden=false
  $('rush').hidden=!game
  $('tool').hidden=game
  press($('rush-tab'),game)
  press($('clock-tab'),!game)
}
async function openRush(next,save=true){
  stop()
  const id=++revision
  next={...next,against:next.against??next.place}
  try{
    const datasets=await Promise.all([next.place,next.against].map(k=>loadRegion(k.slice(0,3))))
    if(id!==revision)return
    if(!Object.hasOwn(datasets[0].areas,next.place)||!Object.hasOwn(datasets[1].areas,next.against)){
      $('hint').textContent='That comparison contains an unknown workplace. Showing the clock.'
      return openView(presets.default)
    }
    panel(true)
    lastPair=next
    if(save)history.replaceState(null,'',rushLink(next))
    rush.render(next,datasets)
  }catch(e){
    if(id===revision){
      warn('Could not load the comparison. Reload or try the clock.')
      $('loading').append(' ',el('a','Open Halifax'))
      $('loading').lastElementChild.href=fragment(presets.default)
      console.error(e)
    }
  }
}
const record=(time=view.time)=>observation(catalog,data,{...view,time})
const map=mapExplorer(place=>change({place}))
function clock(){
  const t=starts[view.time],degrees=t/2
  const point=m=>[82*Math.sin(m*Math.PI/360),-82*Math.cos(m*Math.PI/360)]
  $('wedge').setAttribute('d','M0 0L'+point(t).join(' ')+'A82 82 0 0 1 '+point(end(view.time)).join(' ')+'Z')
  $('little').setAttribute('transform','rotate('+degrees+')')
  $('big').setAttribute('transform','rotate('+t*6+')')
  $('scene').dataset.shift=t<300||t>=1200?'night':t<420?'dawn':t<540?'morning':t<960?'day':'evening'
  $('sun').setAttribute('cy',t<300||t>=1200?102:Math.round(50+100*Math.abs(t-720)/500))
  $('sun').setAttribute('cx',t<720?111:488)
}
function story(){
  const obs=record(),all=record(1),mode=modeLabel(catalog,view.mode),place=shortName(catalog.regions[region])
  const name=view.place===region?place:place+' · '+view.place.slice(3)
  const ratio=typeof obs.count==='number'&&all.count>0?(100*obs.count/all.count).toFixed(1)+'% of '+fmt(all.count)+' commuters across the day':'All day · '+fmt(all.count)
  $('location').textContent=name
  $('arrival').replaceChildren(el('strong',fmt(obs.count)),typeof obs.count==='number'?'commuters':'')
  $('ratio').textContent=mode+' · '+ratio
  $('map-title').textContent=place+' by workplace tract'
  $('map-note').textContent=mode+' · '+windowLabel(view.time)+' · '+fmt(Object.keys(data.shapes).length)+' tracts. '+(view.place===region?'Select a tract to update the clock.':'Selected tract '+view.place.slice(3)+' · '+fmt(obs.count)+' arrivals.')
  $('period').textContent=windowLabel(view.time)+' · '+mode
  $('average').textContent=typeof obs.minutes==='number'?'Average journey · '+obs.minutes.toFixed(1)+' minutes':'Average journey · '+fmt(obs.minutes)
  $('duration').replaceChildren()
  const values=obs.values.slice(1,6)
  const longest=Math.max(1,...values.filter(Number.isFinite))
  values.forEach((v,i)=>{
    const row=el('div'),bar=el('span'),fill=el('i')
    fill.style.width=(typeof v==='number'?v/longest*100:0)+'%'
    bar.append(fill)
    row.append(['Under 15','15–29','30–44','45–59','60+'][i],bar,el('b',fmt(v)))
    row.title=catalog.durations[i+1]+' · '+fmt(v)+' · record '+fmt(obs.record)
    $('duration').append(row)
  })
  $('fact').textContent=[obs.name,catalog.modes[view.mode-1],catalog.times[view.time-1],fmt(obs.count)+' commuters'].join(' · ')
  $('record').textContent='98100504.csv · '+obs.dguid+' · coordinate '+obs.coord+' · record '+fmt(obs.record)+' (header is 1). The full-day count is '+fmt(all.count)+' in record '+fmt(all.record)+'. Divide the selected count by that total for its share.'
  $('deep').href=fragment(view)
  const rowset=$('breakdown');rowset.replaceChildren()
  for(const t of [...order,1]){
    const v=record(t),row=el('tr'),lead=el('td')
    if(t===1)lead.textContent='All day'
    else {
      const btn=el('button',windowLabel(t))
      btn.onclick=()=>{change({time:t});$('main').scrollIntoView()}
      press(btn,t===view.time);lead.append(btn)
    }
    row.append(lead,el('td',fmt(v.count)),el('td',typeof v.minutes==='number'?v.minutes.toFixed(1):fmt(v.minutes)),el('td',fmt(v.record)))
    rowset.append(row)
  }
  if(downloader)URL.revokeObjectURL(downloader)
  downloader=URL.createObjectURL(new Blob([makeCsv(catalog,data,view)],{type:'text/csv;charset=utf-8'}))
  $('download').href=downloader
  $('download').download='arrivals-2021-'+view.place+'-mode-'+view.mode+'.csv'
}
function chart(){
  const rows=morning.map(time=>({...record(time),time}))
  const peaks=morningPeak(rows),max=peaks[0]?.count||1
  $('bars').replaceChildren()
  for(const {count,time,record:num} of rows){
    const btn=el('button'),bar=el('i')
    bar.style.height=(count>0?Math.max(1,count/max*100):0)+'%'
    btn.title=windowLabel(time)+' · '+fmt(count)+' commuters · record '+fmt(num)
    btn.setAttribute('aria-label',btn.title)
    press(btn,time===view.time)
    btn.append(el('span',count==='x'?'×':fmt(count)),bar,el('b',windowLabel(time).split('–')[0]))
    btn.onclick=()=>{change({time});$('bars').children[morning.indexOf(time)].focus({preventScroll:true})}
    $('bars').append(btn)
  }
  $('peak').textContent=rows.some(r=>r.count==='x')?'× marks a suppressed count.':peaks.length?'Busiest '+(peaks.length===1?'half hour':'tie')+' from 5 to 9 am · '+peaks.map(r=>windowLabel(r.time)).join(', ')+' ('+fmt(max)+')':'All eight estimates round to zero.'
}
function render(){
  const {place,mode,time}=view
  $('region').value=region;$('area').value=place;$('mode').value=mode;$('time').value=$('map-time').value=time
  Array.from($('examples').children).forEach((btn,i)=>press(btn,fragment(view)===fragment(presets.examples[i])))
  $('share').textContent='Copy link';$('copy').hidden=true
  clock();story();chart();map.update(catalog,data,view)
}
function warn(message){
  $('loading').hidden=false;$('loading').textContent=message
  $('rush').hidden=$('tool').hidden=true
}
async function openView(next,save=true){
  const id=++revision
  rush.stop()
  const nextRegion=next.place.slice(0,3)
  try{
    if(region!==nextRegion){
      warn('Opening '+shortName(catalog.regions[nextRegion])+'…')
      const capture=await loadRegion(nextRegion)
      if(id!==revision)return
      region=nextRegion;data=capture
      $('area').replaceChildren()
      add('area','Full area',region)
      for(const code of Object.keys(data.shapes).sort())add('area','Tract '+code.slice(3),code)
    }
    if(!Object.hasOwn(data.areas,next.place)){
      next={...next,place:region}
      $('hint').textContent='This tract was not found. Showing the whole region.'
    }
    view=next
    panel(false)
    render()
    if(save)history.replaceState(null,'',fragment(view))
  }catch(e){
    if(id!==revision)return
    stop();warn('This workplace table could not be opened. Reload the page to try again.')
    $('loading').append(' ',el('a','Open Halifax'))
    $('loading').lastElementChild.href=fragment(presets.default)
    console.error(e)
  }
}
function step(direction){
  openView({...view,time:order[(order.indexOf(view.time)+direction+order.length)%order.length]})
}
function stop(){
  rush?.stop()
  if(timer)clearInterval(timer)
  timer=null;$('play').textContent=$('map-play').textContent='▶ Play the day'
  $('scene').classList.remove('moving')
}
function readHash(){
  const hash=location.hash.includes('=')?location.hash:''
  const requested=new URLSearchParams(hash.slice(1)).has('view')
  const game=rushFrom(hash||rushLink(presets.challenges[0]),presets.challenges[0],catalog)
  if((!location.hash||requested)&&game)return openRush(game,false)
  const next=requested?null:viewFrom(hash,presets.default,catalog)
  $('hint').textContent=next?'':'This link has an unknown selection. Showing the default example.'
  stop();openView(next??{...presets.default},false)
}
async function init(){
  [catalog,presets]=await Promise.all([json('capture/index.json'),json('presets.json')])
  rush=rushHour(catalog,presets,loadRegion,openRush)
  $('rush-tab').onclick=()=>{
    if(!$('rush').hidden)return
    const target=view??presets.default
    const same=lastPair?.place===target.place&&lastPair.mode===target.mode
    const other=same?lastPair:{compare:target.mode===12?2:12}
    openRush({...other,...target,time:morning.includes(target.time)?target.time:8,view:'guess'})
  }
  function clockSelection(){
    const pair=rushFrom(location.hash,presets.challenges[0],catalog)
    return pair??(location.hash?lastPair:null)??presets.default
  }
  $('clock-tab').onclick=()=>{
    if(!$('tool').hidden)return
    const {place,mode,time}=clockSelection()
    openView({place,mode,time})
  }
  for(const [code,label] of Object.entries(catalog.regions).sort((a,b)=>a[1].localeCompare(b[1],'en-CA')))add('region',label.replace('(CA)',' (CA)'),code)
  for(let m=1;m<=catalog.modes.length;m++)add('mode',modeLabel(catalog,m),m)
  for(const t of order)for(const which of ['time','map-time'])add(which,windowLabel(t),t)
  for(const {label,...example} of presets.examples){
    const btn=el('button',label)
    btn.onclick=()=>change(example)
    $('examples').append(btn)
  }
  for(let i=1;i<=12;i++){
    const label=document.createElementNS('http://www.w3.org/2000/svg','text')
    label.setAttribute('x',68*Math.sin(i*Math.PI/6));label.setAttribute('y',-68*Math.cos(i*Math.PI/6)+1)
    label.textContent=i;$('hours').append(label)
  }
  $('coverage').textContent=fmt(catalog.records)+' records · '+Object.keys(catalog.regions).length+' regions · '+fmt(catalog.places-Object.keys(catalog.regions).length)+' tracts · '+catalog.modes.length+' mode categories · checked '+catalog.source.checked+'.'
  $('region').onchange=e=>change({place:e.target.value})
  $('area').onchange=e=>change({place:e.target.value})
  $('return').onclick=()=>change({place:region})
  $('mode').onchange=e=>change({mode:+e.target.value})
  $('time').onchange=$('map-time').onchange=e=>change({time:+e.target.value})
  $('back').onclick=()=>{stop();step(-1)}
  $('next').onclick=()=>{stop();step(1)}
  $('play').onclick=$('map-play').onclick=()=>{
    if(timer){stop();return}
    $('play').textContent=$('map-play').textContent='Ⅱ Pause'
    $('scene').classList.add('moving')
    step(1)
    timer=setInterval(()=>step(1),presets.playMilliseconds)
  }
  $('share').onclick=async()=>{
    stop()
    const url=$('deep').href
    try{await navigator.clipboard.writeText(url);$('share').textContent='Copied ✓'}
    catch{$('copy').hidden=false;$('copy').value=url;$('copy').select()}
  }
  for(const link of document.querySelectorAll('a[href^="#"]')){
    link.onclick=async e=>{
      if(link.hash==='#map'&&$('tool').hidden){
        e.preventDefault()
        const {place,mode,time}=clockSelection()
        await openView({place,mode,time})
      }
      const target=document.getElementById(link.hash.slice(1))
      if(target){e.preventDefault();target.scrollIntoView();target.tabIndex=-1;target.focus({preventScroll:true})}
    }
  }
  addEventListener('hashchange',()=>{readHash();$('main').scrollIntoView()})
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  readHash()
}
init().catch(e=>{warn('This edition could not be opened. Reload the page or use the original table below.');console.error(e)})
