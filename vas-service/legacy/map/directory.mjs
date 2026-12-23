import React from '../../public/vendor/react.mjs'
import {clock,todayInfo} from '../../public/time.mjs'
import {CityPlan,spots} from './plan.mjs'

const de=React.createElement
const glyphs={
  heart:'M12 21S2 14.8 2 8.6C2 3 8.6 1.4 12 6.1 15.4 1.4 22 3 22 8.6 22 14.8 12 21 12 21Z',
  filter:'M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  plus:'M4 12h16M12 4v16',minus:'M4 12h16',expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  target:'M12 2v3m0 14v3M2 12h3m14 0h3M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-5 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9.1 9a3 3 0 1 1 4 2.8c-1 .4-1.1 1.1-1.1 2.2M12 17v.1'
}
function symbol(name,size=20,solid=false){
 return de('svg',{viewBox:'0 0 24 24',width:size,height:size,fill:solid?'currentColor':'none',stroke:'currentColor',strokeWidth:1.75,strokeLinejoin:'round',strokeLinecap:'round','aria-hidden':true},de('path',{d:glyphs[name]}))
}
function iconButton(label,action,content,props={}){
 return de('button',{type:'button',title:label,'aria-label':label,onClick:action,...props},content)
}
const normalize=s=>s.toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const aliases={'branch-1':'барби','branch-2':'бьюти хаус','branch-3':'бьюти хаус'}
const filters=['Волосы','Ногти','Брови и ресницы','Макияж','Спа и массаж']
const groups=[/волос|стриж|окрашивание балаяж|укладка для съ/,/ногти|маникюр|педикюр|гель-лак/,/бров|ресни/,/макияж/,/спа|массаж/]
export function filterSalons(entries,query,category,onlyOpen,minute){
 const words=normalize(query).split(' ')
 return entries.filter(s=>{
   if(onlyOpen&&(minute<s.open||minute>=s.close))return false
   const services=s.services.map(v=>v.category+' '+v.name).join(' ').toLowerCase()
   const active=groups.map((rx,i)=>rx.test(services)?filters[i]:'')
   if(category&&!active.includes(category))return false
   const terms=normalize([s.name,s.address,s.type,aliases[s.id],services].join(' '))
   return words.every(w=>terms.includes(w))
 })
}
function shortAddress(s){return s.address.replace(/^(?:г\.\s*)?Ярославль,\s*/i,'')}
function Photo({salon}){
 return de('span',{className:'beautyPhoto photo-'+(salon.design||salon.id),'aria-hidden':true})
}
function Card({salon:s,route,Icon,loved,favorite,lit,hover,focus}){
 const site=route.href('salon',s.id)
 const booking=route.href('s',s.id)
 return de('article',{className:'salonCard'+(lit?' linked':''),onMouseEnter:()=>hover(s.id),onMouseLeave:()=>hover(null),onFocus:()=>hover(s.id),onBlur:()=>hover(null)},
   de('a',{className:'salonCover',href:site,'aria-label':'Сайт салона '+s.name},
     de(Photo,{salon:s}),de('div',{className:'coverName'},de('span',null,s.type),de('h2',null,s.name))),
   iconButton((loved?'Убрать из избранного':'В избранное')+' · '+s.name,favorite,symbol('heart',18,loved),{className:'likeSalon','aria-pressed':loved}),
   de('div',{className:'cardInfo'},
     de('div',{className:'salonDetails'},
       de(Object.hasOwn(spots,s.id)?'button' :'span',Object.hasOwn(spots,s.id)?{type:'button',title:'Показать на карте',onClick:()=>focus(s.id)}:null,de(Icon,{name:'pin',size:16}),shortAddress(s)),
       de('span',null,de(Icon,{name:'clock',size:16}),clock(s.open)+' – '+clock(s.close))),
     de('a',{className:'fastBook',href:booking,'aria-label':'Записаться · '+s.name},'Записаться')))
}
const homeView={x:0,y:0,z:1}
function MapPanel({entries,Icon,route,hover,highlight,selected,pick,focusToken,expanded,expand}){
 const frame=React.useRef(null),tracking=React.useRef(null),[bounds,resize]=React.useState([660,800])
 const [view,setView]=React.useState(homeView)
 const [w,h]=bounds
 const small=w<540||h<420
 const scale=Math.min(w/(small?775:835),h/(small?610:760))
 // Ensure the illustrated city always extends at least to all four edges.
 const base=Math.max(scale,w/1800,h/1800)
 const k=base*view.z
 const clamp=(n,max)=>Math.max(-max,Math.min(max,n))
 const adjust=(x,y,z)=>({x:clamp(x,Math.max(0,945*base*z-w/2)),y:clamp(y,Math.max(0,945*base*z-h/2)),z})
 const px=x=>w/2+(x-450)*k+view.x
 const py=y=>h/2+(y-434)*k+view.y
 function zoom(delta){
   const z=Math.min(3.2,Math.max(1,+(view.z+delta).toFixed(2)))
   setView(adjust(view.x*z/view.z,view.y*z/view.z,z))
 }
 function reset(){setView(homeView);pick(null)}
 React.useEffect(()=>{
   const el=frame.current
   const update=()=>{resize([el.clientWidth||660,el.clientHeight||800]);setView(homeView)}
   update()
   if(typeof ResizeObserver==='undefined')return
   const observer=new ResizeObserver(update);observer.observe(el)
   return ()=>observer.disconnect()
 },[])
 React.useEffect(()=>{
   if(!focusToken)return
   if(selected&&Object.hasOwn(spots,selected)){
     const [a,b]=spots[selected]
     const z=Math.max(view.z,1.3)
     setView(adjust((450-a)*base*z,(434-b)*base*z,z))
   }else setView(homeView)
 },[focusToken])
 React.useEffect(()=>{
   const escape=e=>{if(e.key==='Escape'){if(selected)pick(null);else if(expanded)expand(false)}}
   window.addEventListener('keydown',escape);return ()=>window.removeEventListener('keydown',escape)
 },[selected,expanded])
 function down(e){
   if(e.button!==0||e.target.closest('button,a,.mapPopup'))return
   tracking.current={pointer:e.pointerId,x:e.clientX,y:e.clientY,view}
   frame.current.setPointerCapture(e.pointerId)
 }
 function drag(e){
   const d=tracking.current
   if(!d||d.pointer!==e.pointerId)return
   const x=e.clientX-d.x,y=e.clientY-d.y
   if(Math.abs(x)+Math.abs(y)>3)d.moved=true
   if(d.moved)setView(adjust(d.view.x+x,d.view.y+y,d.view.z))
 }
 function up(e){
   const d=tracking.current
   if(!d||e.pointerId!==d.pointer)return
   if(!d.moved)pick(null)
   tracking.current=null
 }
 const active=entries.find(s=>s.id===selected)
 const action=(title,fn,child,extra={})=>iconButton(title,fn,child,{className:'mapBtn',...extra})
 return de('section',{ref:frame,'aria-label':'Схема салонов Ярославля',className:'mapPanel'+(expanded?' mapMax':''),onPointerDown:down,onPointerMove:drag,onPointerUp:up,onPointerCancel:()=>{tracking.current=null}},
   de('div',{className:'citySurface',style:{width:1900*k,height:1900*k,left:px(-500),top:py(-500)}},de(CityPlan)),
   ...entries.filter(s=>Object.hasOwn(spots,s.id)).map(s=>{
     const [x,y,icon]=spots[s.id],on=selected===s.id,lit=highlight===s.id
     return iconButton(s.name+' · '+shortAddress(s),()=>pick(on?null:s.id),de(React.Fragment,null,
        de('span',{className:'dropPin'},de(Icon,{name:icon,size:23})),
        de('span',{className:'mapTag'},s.name)),{key:s.id,className:'geoPin'+(on||lit?' hot':''),style:{left:px(x),top:py(y)},'aria-pressed':on,
        onMouseEnter:()=>hover(s.id),onMouseLeave:()=>hover(null),onFocus:()=>hover(s.id),onBlur:()=>hover(null)})
   }),
   de('div',{className:'mapExpand'},action(expanded?'Свернуть карту':'Развернуть карту',()=>expand(!expanded),expanded?de(Icon,{name:'close'}):symbol('expand',19))),
   de('div',{className:'mapControls'},de('div',null,
     action('Приблизить',()=>zoom(.4),symbol('plus'),{disabled:view.z>=3.2}),
     action('Отдалить',()=>zoom(-.4),symbol('minus'),{disabled:view.z<=1})),
     action('Показать все метки',reset,symbol('target'))),
   de('span',{className:'mapKey'},'Схема Ярославля'),
   active&&de('div',{className:'mapPopup','aria-live':'polite'},
    de('a',{href:route.href('salon',active.id)},de(Photo,{salon:active}),de('div',null,de('b',null,active.name),de('small',null,shortAddress(active)))),
    de('a',{href:route.href('s',active.id),className:'fastBook'},'Записаться'),
    iconButton('Закрыть карточку',()=>pick(null),de(Icon,{name:'close',size:16}))))
}
function SearchFilters({Modal,Icon,value,apply,close}){
 const [category,choose]=React.useState(value.category),[onlyOpen,opening]=React.useState(value.onlyOpen)
 return de(Modal,{title:'Фильтры',close},
   de('div',{className:'filterBody'},
    de('b',null,'Направление'),
    de('div',{className:'filterGroup'},...['',...filters].map(s=>de('button',{key:s,'aria-pressed':s===category,onClick:()=>choose(s)},s||'Все'))),
    de('label',null,de('input',{type:'checkbox',checked:onlyOpen,onChange:e=>opening(e.target.checked)}),'Открыто сейчас'),
    de('div',{className:'filterActions'},de('button',{onClick:()=>{choose('');opening(false)}},'Сбросить'),
     de('button',{className:'fastBook',onClick:()=>{apply({category,onlyOpen});close()}},'Показать салоны'))))
}
const emptyFilter={category:'',onlyOpen:false}
function loadHearts(){
 try{const a=JSON.parse(localStorage.getItem('beautyvas.liked')||'[]');if(Array.isArray(a))return a}catch{}
 return []
}
export function Directory({route,request,Icon,Mark,Modal,Auth,studios,commonTheme}){
 const [data,load]=React.useState(null),[error,warn]=React.useState('')
 const [query,search]=React.useState(''),[onlyLoved,showLoved]=React.useState(false),[loves,like]=React.useState(loadHearts)
 const [criteria,apply]=React.useState(emptyFilter),[popup,show]=React.useState(''),[auth,authorize]=React.useState('')
 const [selected,pick]=React.useState(null),[highlight,hover]=React.useState(null),[focusToken,locate]=React.useState(0)
 const [expanded,expand]=React.useState(false),[minute,tick]=React.useState(()=>todayInfo().minute)
 const list=React.useRef(null),input=React.useRef(null)
 React.useEffect(()=>{
   document.title='VAS · Салоны красоты в Ярославле'
   let live=true
   request('directory').then(v=>{if(live)load(v)}).catch(e=>{if(live)warn(e.message)})
   const timer=setInterval(()=>tick(todayInfo().minute),30000)
   return ()=>{live=false;clearInterval(timer)}
 },[])
 React.useEffect(()=>{
   pick(null);hover(null);locate(n=>n+1)
   if(list.current)list.current.scrollTop=0
 },[query,onlyLoved,criteria])
 if(!data)return de('div',{className:'loading'},error||'Загрузка…',error&&de('button',{className:'link',onClick:()=>location.reload()},'Повторить'))
 const entries=data.salons.map(s=>({...s,design:studios[s.id]?.design,type:(Object.hasOwn(studios,s.id)?studios[s.id]:commonTheme).type}))
 const liked=entries.filter(s=>loves.includes(s.id))
 const matches=filterSalons(onlyLoved?liked:entries,query,criteria.category,criteria.onlyOpen,minute)
 const filtering=!!criteria.category||criteria.onlyOpen
 function favorite(id){
   const next=loves.includes(id)?loves.filter(x=>x!==id):[...loves,id]
   like(next);try{localStorage.setItem('beautyvas.liked',JSON.stringify(next))}catch{}
   if(onlyLoved&&id===selected)pick(null)
 }
 function clear(){search('');apply(emptyFilter);showLoved(false);pick(null);locate(n=>n+1);if(list.current)list.current.scrollTop=0}
 function focus(id){
   pick(id);locate(n=>n+1)
   if(window.innerWidth<=900)window.scrollTo({top:0,behavior:'smooth'})
 }
 function openAccount(user=data.user){location.href=route.href('s',user?.salon||entries[0]?.id||'branch-1',{view:'history'})}
 const help=()=>show('Как это работает')
 const close=()=>show('')
 const account=data.user?(data.user.role==='client'?'Мои записи':'Кабинет'):'Войти'
 const label=onlyLoved?'Избранное':query.trim()||filtering?'Результаты поиска':'Салоны красоты'
 return de('div',{className:'directory'+(expanded?' fullMap':'')},
   de('header',{className:'dirHeader',inert:expanded||undefined},
     de('div',{className:'brandGroup'},
       de('button',{className:'dirBrand',onClick:clear,'aria-label':'VAS · Все салоны'},de(Mark),'VAS'),
       de('span',{className:'cityName'},de(Icon,{name:'pin',size:18}),'Ярославль')),
     de('nav',{className:'dirNav','aria-label':'Меню'},
       de('button',{onClick:help,className:'aboutDir','aria-label':'Как это работает'},symbol('help',18),de('span',null,'Как это работает')),
       de('button',{onClick:()=>{showLoved(!onlyLoved);search('');apply(emptyFilter)},'aria-label':'Избранное','aria-pressed':onlyLoved},symbol('heart',19,onlyLoved),de('span',null,'Избранное'),liked.length>0&&de('b',null,liked.length)),
       de('button',{className:'dirLogin','aria-label':account,onClick:data.user?()=>openAccount():()=>authorize('login')},de(Icon,{name:data.user?.role==='client'?'calendar':'user',size:19}),de('span',null,account)))),
   de('main',{className:'dirMain'},
     de(MapPanel,{entries:matches,Icon,route,hover,highlight,selected,pick,focusToken,expanded,expand}),
     de('section',{className:'dirList',ref:list,'aria-label':'Каталог салонов',inert:expanded||undefined},
      de('div',{className:'dirTop'},
       de('form',{className:'dirSearch',role:'search',onSubmit:e=>{e.preventDefault();if(matches.length===1&&Object.hasOwn(spots,matches[0].id))focus(matches[0].id);else{locate(n=>n+1);pick(null)}input.current.blur()}},
        de('input',{ref:input,placeholder:'Название салона, услуга или улица','aria-label':'Найти салон, услугу или улицу',value:query,onChange:e=>search(e.target.value)}),
        query&&iconButton('Очистить поиск',()=>{search('');input.current.focus()},de(Icon,{name:'close',size:17})),
        de('button',{className:'goSearch',type:'submit','aria-label':'Найти'},de(Icon,{name:'search',size:22}))),
       de('div',{className:'dirTitle'},de('h1',{'aria-live':'polite'},label,' ',de('span',null,matches.length)),
         de('button',{className:'openFilters','aria-pressed':filtering,onClick:()=>show('Фильтры')},symbol('filter',18),'Фильтры',filtering&&de('b',null,Number(!!criteria.category)+Number(criteria.onlyOpen)))),
       filtering&&de('div',{className:'filterChips'},...['category','onlyOpen'].map(key=>criteria[key]&&de('button',{key,onClick:()=>apply({...criteria,[key]:emptyFilter[key]})},key==='category'?criteria.category:'Открыто сейчас',de(Icon,{name:'close',size:13}))))),
      matches.length?de('div',{className:'salonGrid'},...matches.map(s=>de(Card,{key:s.id,salon:s,route,Icon,loved:loves.includes(s.id),favorite:()=>favorite(s.id),lit:highlight===s.id||selected===s.id,hover,focus}))):
        de('div',{className:'dirEmpty'},symbol(onlyLoved?'heart':'help',25),de('p',null,onlyLoved&&!liked.length?'Сохраните понравившиеся салоны с помощью сердечка.':'По вашему запросу ничего не нашлось.'),de('button',{className:'fastBook',onClick:clear},'Все салоны')))),
   popup==='Как это работает'&&de(Modal,{title:popup,close},de('div',{className:'helpDir'},
    de('p',null,'Выберите салон на карте или найдите его по названию, услуге или улице. Нажмите на фото, чтобы открыть сайт салона.'),
    de('p',null,'Нажмите «Записаться», отметьте одну или несколько услуг и выберите мастера для каждой. Процедуры идут подряд.'),
    de('p',null,'Выберите свободное время. Войдите по почте и паролю, проверьте стоимость и подтвердите запись.'),
    de('small',null,'Расположение на схеме условное. Время московское.'))),
   popup==='Фильтры'&&de(SearchFilters,{Modal,Icon,value:criteria,apply,close}),
   auth&&de(Auth,{mode:auth,set:authorize,close:()=>authorize(''),setup:data.setup,done:d=>{authorize('');load({...data,user:d.user,setup:d.setup});if(d.user.role!=='client')openAccount(d.user)}}))
}
