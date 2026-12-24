import {sortedTracts,fmt,contains} from './model.mjs'

const $=id=>document.getElementById(id)
const NS='http://www.w3.org/2000/svg'
const colours=['#c8d4d3','#effcc5','#9dddb4','#42b9a2','#167895','#193359']
function extent(rings){
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
  for(const ring of rings)for(let i=0;i<ring.length;i+=2){
    minX=Math.min(minX,ring[i]);maxX=Math.max(maxX,ring[i])
    minY=Math.min(minY,ring[i+1]);maxY=Math.max(maxY,ring[i+1])
  }
  return [minX,minY,maxX,maxY]
}
function viewport([x,y,xx,yy],margin=1.06){
  const w=Math.max(10,xx-x)*margin,h=Math.max(10,yy-y)*margin
  return [(x+xx-w)/2,(y+yy-h)/2,w,h]
}
function pathData(rings,k){
  const out=[]
  for(const ring of rings) {
    const xy=ring.map((v,i)=>i%2?-v:Math.round(v*k))
    out.push('M'+xy.join(' ')+'Z')
  }
  return out.join('')
}
function key(max){
  const steps=[0,...new Set([.05,.2,.5,.8,1].map(v=>Math.max(1,Math.ceil(v*max))))]
  return steps.map((high,i)=>[high,colours[i],i===0?'0':high===steps[i-1]+1?fmt(high):fmt(steps[i-1]+1)+'–'+fmt(high)])
}

export function mapExplorer(choose) {
  const svg=$('drawing')
  let shapes,paths,sorted,selected,bounds,zoom,drag,longitudeScale,allExtent
  function draw(){svg.setAttribute('viewBox',bounds.join(' '))}
  function fit(){bounds=viewport(allExtent);zoom=1;draw()}
  function focus(code){
    if(!shapes[code]){fit();return}
    const [x,y,w,h]=viewport(extent(shapes[code]),3)
    bounds=[Math.round(x*longitudeScale),-y-h,Math.max(10,Math.round(w*longitudeScale)),h]
    zoom=allExtent[2]-allExtent[0]
    zoom=Math.max(1,zoom/bounds[2])
    draw()
  }
  function changeScale(factor){
    if(zoom*factor<1){fit();return}
    if(zoom*factor>1024)return
    const [x,y,w,h]=bounds
    bounds=[x+(w-w/factor)/2,y+(h-h/factor)/2,w/factor,h/factor]
    zoom*=factor;draw()
  }
  function init(source){
    shapes=source
    const [x,y,xx,yy]=extent(Object.values(shapes).flat())
    longitudeScale=Math.cos((y+yy)*Math.PI/36e6)
    allExtent=[Math.round(x*longitudeScale),-yy,Math.round(xx*longitudeScale),-y]
    const frag=document.createDocumentFragment()
    paths=new Map()
    for(const [code,rings]of Object.entries(shapes)){
      const shape=document.createElementNS(NS,'path')
      shape.dataset.code=code
      shape.setAttribute('d',pathData(rings,longitudeScale))
      paths.set(code,shape);frag.append(shape)
    }
    svg.replaceChildren(frag)
    $('query').value='';$('latlon').value=''
    $('located').textContent='Use decimal degrees in the selected region. The search stays on this device.'
    $('hover').textContent='Select a shape or drag to move the map.'
    fit()
  }
  function showList(){
    const q=$('query').value.trim().toUpperCase()
    const frag=document.createDocumentFragment()
    for(const {place,count} of sorted){
      if(!('2021S0507'+place).includes(q))continue
      const btn=document.createElement('button'),n=document.createElement('span')
      btn.textContent=place.slice(3)
      n.textContent=fmt(count);btn.append(n)
      btn.setAttribute('aria-pressed',place===selected?'true':'false')
      btn.onclick=()=>{choose(place);focus(place)}
      frag.append(btn)
    }
    if(!frag.childNodes.length)frag.append('No matching tract in this region.')
    $('rank').replaceChildren(frag)
  }
  function status(code){
    const row=sorted.find(v=>v.place===code)
    if(row)$('hover').textContent='Tract '+code.slice(3)+' · '+fmt(row.count)+' arrivals'
  }
  function update(catalog,data,view){
    const changed=data.shapes!==shapes
    if(changed)init(data.shapes)
    const previous=selected
    selected=view.place
    sorted=sortedTracts(catalog,data,view)
    const legend=key(sorted[0]?.count==='x'?0:sorted[0]?.count??0)
    $('scale').replaceChildren()
    for(const [,colour,text] of [...legend,[null,'#738486','Suppressed'],[null,'#ffc23e','Selected']]){
      const keyEl=document.createElement('span'),marker=document.createElement('i')
      marker.style.background=colour
      keyEl.append(marker,text);$('scale').append(keyEl)
    }
    for(const {place,count} of sorted){
      const path=paths.get(place)
      path.classList.toggle('selected',place===selected)
      path.setAttribute('fill',count==='x'?'#738486':legend.find(([limit])=>count<=limit)[1])
    }
    if(paths.has(selected)){
      svg.append(paths.get(selected));status(selected)
      if(changed||previous!==selected)focus(selected)
    } else {
      $('hover').textContent='Select a shape or drag to move the map.'
      if(previous!==selected)fit()
    }
    showList()
  }
  $('query').oninput=showList
  $('zoomin').onclick=()=>changeScale(1.8)
  $('zoomout').onclick=()=>changeScale(1/1.8)
  $('fit').onclick=fit
  $('locate').onsubmit=e=>{
    e.preventDefault()
    const parts=$('latlon').value.trim().split(/[,\s]+/).map(Number)
    if(parts.length!==2||parts.some(n=>!Number.isFinite(n))||Math.abs(parts[0])>90||Math.abs(parts[1])>180){
      $('located').textContent='Enter latitude first and longitude second, for example 44.648, -63.575.';return
    }
    const matches=Object.keys(shapes).filter(k=>contains(shapes[k],...parts))
    if(matches.length!==1){
      $('located').textContent=matches.length?'Near a boundary. Check the two sides on the map.':'No match in this region. Check the region and coordinates, or choose a shape.';return
    }
    const code=matches[0]
    $('query').value=''
    choose(code);focus(code)
    $('located').textContent='Approximate match · tract '+code.slice(3)+'. Check the map near boundaries.'
  }
  svg.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return
    drag={x:e.clientX,y:e.clientY,bounds:[...bounds],code:e.target.dataset.code,moved:false}
    svg.setPointerCapture(e.pointerId)
  }
  svg.onpointermove=e=>{
    if(!drag){status(e.target.dataset.code);return}
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(Math.hypot(dx,dy)<5&&!drag.moved)return
    drag.moved=true
    const [x,y,w,h]=drag.bounds,k=svg.getScreenCTM().a
    bounds=[x-dx/k,y-dy/k,w,h];draw()
  }
  svg.onpointerup=e=>{
    if(drag&&!drag.moved&&drag.code)choose(drag.code)
    drag=null
  }
  svg.onpointercancel=()=>{drag=null}
  return {update}
}
