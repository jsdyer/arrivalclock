import {fragment, modeLabel, fmt, starts, period, morning, windowLabel} from './model.mjs'
import {morningSeries, grade, difference, rushLink, loadFraction} from './rush-model.mjs'

const $=id=>document.getElementById(id)
const el=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n}
const start=time=>period(starts[time],true)
const ride=mode=>{
  if(mode>=2&&mode<=10)return 'car'
  if(mode===12||mode===13)return 'bus'
  if(mode===18)return 'walker'
  if(mode===19)return 'bike'
  return 'pin'
}
const peakLabel=series=>{
  if(series.suppressed)return 'Suppressed · no peak'
  if(!series.peaks.length)return 'All round to zero'
  return 'Peak '+series.peaks.map(r=>start(r.time)).join(' / ')+' am · '+fmt(series.peaks[0].count)
}
function proof(series,letter){
  const block=el('div'),table=el('table'),heading=el('tr'),head=el('thead'),body=el('tbody')
  block.append(el('h3',letter+' · '+series.area+' · '+series.label),el('p',series.rows[0].dguid+' · '+peakLabel(series)))
  for(const title of ['Local am','People','Record','Coordinate'])heading.append(el('th',title))
  for(const row of series.rows){
    const tr=el('tr'),td=el('td'),link=el('a',fmt(row.count))
    link.href=fragment({place:series.place,mode:series.mode,time:row.time})
    link.setAttribute('aria-label',letter+' · '+fmt(row.count)+' · '+windowLabel(row.time)+' · Open clock')
    td.append(link)
    if(series.peaks.includes(row))tr.className='high'
    tr.append(el('td',start(row.time)),td,el('td',fmt(row.record)),el('td',row.coord))
    body.append(tr)
  }
  head.append(heading);table.append(head,body);block.append(table)
  return block
}

export function rushHour(catalog,presets,load,open){
  const examples=presets.challenges
  const groups=[]
  let timer,current,pair
  function stop(){
    clearInterval(timer);timer=null
    $('morning-play').textContent='▶ Play morning'
  }
  async function go(next){
    $('question').textContent='Opening comparison…'
    $('rush-hint').textContent='Opening comparison…'
    await open(next)
    $('race').scrollIntoView({block:'start'})
    $('question').focus({preventScroll:true})
  }
  for(const example of examples){
    const button=el('button',example.label)
    button.onclick=()=>go({...example,view:'guess'})
    $('races').append(button)
  }
  // Change the two areas independently. Ignore late responses from earlier selections.
  for(const letter of ['A','B']){
    const row=el('div')
    const field=(name,title)=>{
      const label=el('label',title),select=el('select')
      select.id=name+letter
      label.append(select);row.append(label)
      return select
    }
    const region=field('region','Workplace region '+letter)
    const area=field('area','Area of work '+letter)
    const mode=field('mode','Travel mode '+letter)
    for(const [key,name] of Object.entries(catalog.regions).sort((a,b)=>a[1].localeCompare(b[1],'en-CA')))region.add(new Option(name,key))
    catalog.modes.forEach((name,i)=>mode.add(new Option(modeLabel(catalog,i+1),i+1)))
    const fill=(data,place,m)=>{
      region.value=place.slice(0,3)
      area.replaceChildren(new Option('Full area',region.value))
      for(const tract of Object.keys(data.shapes).sort())area.add(new Option('Tract '+tract.slice(3),tract))
      area.value=place;mode.value=m
    }
    region.onchange=async()=>{
      const id=region.value
      area.replaceChildren(new Option('Loading…',''))
      try{
        const data=await load(id)
        if(region.value===id)fill(data,id,mode.value)
      }catch{
        if(region.value===id){
          area.replaceChildren(new Option('Unavailable',''))
          $('rush-hint').textContent='Unable to load that region. Choose another region or reload.'
        }
      }
    }
    groups.push({fill,area,mode})
    $('lineup').append(row)
  }
  function submit(view,reverse=false){
    const [a,b]=reverse?[groups[1],groups[0]]:groups
    if(!a.area.value||!b.area.value){
      $('rush-hint').textContent='Wait for both regions to load or choose another region.'
      return
    }
    go({place:a.area.value,against:b.area.value,mode:+a.mode.value,compare:+b.mode.value,time:current.time,view})
  }
  $('compare').onclick=()=>submit('peak')
  $('new-round').onclick=()=>submit('guess')
  $('reverse').onclick=()=>submit('peak',true)

  function cursor(time){
    current={...current,time}
    const i=morning.indexOf(time)
    Array.from($('columns').children).forEach((b,j)=>b.setAttribute('aria-pressed',i===j?'true':'false'))
    $('sunrise').setAttribute('cy',132-13*i)
    $('skyline').style.setProperty('--blue','hsl('+(242-7*i)+' 68% '+(54+2*i)+'%)')
    $('meters').style.display=''
    const rows=pair.map((s,j)=>{
      const letter=j?'B':'A'
      const share=loadFraction(s,i)
      const ride=$('ride'+letter)
      ride.style.visibility=share===null?'hidden':'visible'
      ride.style.transform='translateX('+(75+450*(share??0))+'px)'
      $('lane'+letter).style.transform='scaleX('+(share??0)+')'
      $('legend').children[j].lastChild.textContent=' · '+fmt(s.rows[i].count)
      const cell=el('div'),count=el('strong'),item=s.rows[i]
      const link=el('a',s.label+' ↗')
      link.href=fragment({place:s.place,mode:s.mode,time})
      link.setAttribute('aria-label','Open '+s.label+' at '+windowLabel(time)+' in '+s.area+' on the clock')
      count.textContent=fmt(item.count)
      cell.append(el('span',(j===0?'A':'B')+' · '+s.area),link,count,el('b',peakLabel(s)))
      return cell
    })
    $('readouts').replaceChildren(el('p',windowLabel(time)+' · people arriving at work'),...rows)
    $('rush-share').textContent='Copy link';$('rush-copy').hidden=true
    history.replaceState(null,'',rushLink(current))
  }
  function chart(){
    $('legend').replaceChildren(...pair.map((s,i)=>{
      const other=pair[1-i]
      const group=s.place===other.place?s.label:s.mode===other.mode?s.area:s.area+' · '+s.label
      const caption=el('span',(i===0?'A':'B')+' · '+group)
      caption.append(el('b'))
      return caption
    }))
    $('columns').replaceChildren()
    for(const [index,time] of morning.entries()){
      const b=el('button'),bars=el('span')
      const readings=[]
      for(const series of pair){
        const value=series.rows[index].count
        const mark=el('i',value==='x'?'×':'')
        if(series.peaks.length)mark.style.height=100*loadFraction(series,index)+'%'
        if(series.peaks.includes(series.rows[index]))mark.className='tall'
        bars.append(mark)
        readings.push(series.label+' in '+series.area+' · '+fmt(value))
      }
      b.append(bars,el('b',start(time)))
      b.title=windowLabel(time)+' · '+readings.join(' · ')
      b.setAttribute('aria-label',b.title)
      b.onclick=()=>{stop();cursor(time)}
      $('columns').append(b)
    }
    $('axis').textContent='Choose a time for counts. Each bar and lane fills at that group’s own peak.'
  }
  function show(guess){
    stop()
    const [a,b]=pair
    const miss=grade(a,guess)
    const gap=difference(a,b)
    const when=a.peaks.map(r=>windowLabel(r.time)).join(' and ')
    const title=miss===null?(a.peaks.length?'The morning peaks':'No peak to guess'):miss===0?'Right on time!':miss+' minutes off'
    $('question').textContent=title
    const result=el('strong',a.area+' · '+a.label)
    const summary=a.peaks.length?when+' · '+fmt(a.peaks[0].count)+' commuters.':peakLabel(a)+'.'
    const diff=gap===null?'':gap===0?'Both peaks start at the same local time.':'A peaked '+Math.abs(gap)+' minutes '+(gap<0?'earlier':'later')+' than B.'
    $('prompt').replaceChildren(result,el('br'),guess?'You picked '+start(guess)+' am. ':'',summary+' '+diff)
    $('options').hidden=$('give-up').hidden=true
    $('reveal').hidden=$('verify').hidden=$('rush-source').hidden=false
    $('receipts').replaceChildren(proof(a,'A'),proof(b,'B'))
    $('morning-play').disabled=!pair.some(s=>s.peaks.length)
    chart()
    current={...current,view:'peak'}
    cursor(guess?a.peaks[0].time:current.time)
    if(pair.some(s=>s.suppressed)){
      $('axis').textContent='Suppressed counts (×) prevent a peak comparison. Bars appear only for complete groups with a positive count.'
    }
  }
  function guess(time){
    show(time)
    $('question').focus({preventScroll:true})
    $('race').scrollIntoView({block:'start'})
  }
  for(const time of morning){
    const b=el('button',start(time))
    b.setAttribute('aria-label',windowLabel(time))
    b.onclick=()=>guess(time)
    $('options').append(b)
  }
  $('give-up').onclick=()=>guess(null)
  $('another').onclick=()=>{
    const index=examples.findIndex(e=>e.place===current.place&&e.mode===current.mode&&e.compare===current.compare&&(e.against??e.place)===current.against)
    go({...examples[(index+1)%examples.length],view:'guess'})
  }
  $('morning-play').onclick=()=>{
    if(timer){stop();return}
    let frame=0
    cursor(morning[frame])
    $('morning-play').textContent='Ⅱ Pause'
    timer=setInterval(()=>{
      cursor(morning[++frame])
      if(frame===morning.length-1)stop()
    },presets.rushMilliseconds)
  }
  $('rush-share').onclick=async()=>{
    stop()
    const url=new URL(rushLink(current),location.href).href
    try{await navigator.clipboard.writeText(url);$('rush-share').textContent='Copied ✓'}
    catch{$('rush-copy').hidden=false;$('rush-copy').value=url;$('rush-copy').select()}
  }
  function render(next,datasets){
    stop()
    current=next
    pair=[morningSeries(catalog,datasets[0],next.place,next.mode),morningSeries(catalog,datasets[1],next.against,next.compare)]
    const [a,b]=pair
    pair.forEach((s,i)=>{
      groups[i].fill(datasets[i],s.place,s.mode)
      $(i?'rideB':'rideA').setAttribute('href','#'+ride(s.mode))
    })
    $('rush-hint').textContent=''
    $('rush-share').textContent='Copy link';$('rush-copy').hidden=true
    if(next.view==='peak'||!a.peaks.length){show(null);return}
    $('question').textContent='When did '+a.area+' peak?'
    $('prompt').replaceChildren(el('strong',a.label),el('br'),'Guess the start of the busiest half hour for arrivals at work.')
    $('options').hidden=$('give-up').hidden=false
    $('reveal').hidden=$('verify').hidden=$('rush-source').hidden=true
    $('skyline').style.removeProperty('--blue')
    $('sunrise').setAttribute('cy',82)
    $('meters').style.display='none'
    $('rideA').style.visibility=$('rideB').style.visibility='visible'
    $('rideA').style.transform='translateX(180px)'
    $('rideB').style.transform='translateX(390px)'
    $('readouts').replaceChildren(...[a,b].map((s,i)=>{
      const cell=el('div')
      cell.append(el('span',(i?'B':'A')+' · '+s.area),el('strong',s.label),el('b',i?'For comparison':'Your guess'))
      return cell
    }))
  }
  return {render,stop}
}
