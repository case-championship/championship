import React from './vendor/react.mjs'
import {duration,cost} from './time.mjs'
import {branchHours,branchPhoneHref,branchMedia} from './branch-info.mjs'

import {salonEntry} from './entry.mjs'
const h=React.createElement
const commonTheme={type:'Салон красоты',title:['Время','для себя'],description:'Выберите услугу, мастера и время визита',photo:'Укладка волос'}
const studios={
  'branch-1':{...commonTheme,design:'atelier',title:['Искусство','быть собой'],description:'Стрижки, окрашивание, маникюр и макияж'},
  'branch-2':{...commonTheme,design:'forma',title:['Форма','и цвет'],photo:'Волнистые волосы с окрашиванием балаяж'},
  'branch-3':{...commonTheme,design:'aura',title:['Пауза','для себя'],photo:'Уход за лицом'}
}
export function readRoute(loc,offline=false){
  const fragment=loc.hash?.slice(1)||'/'
  const path=offline?(fragment.startsWith('/')?fragment:'/s/'+fragment):loc.pathname+loc.search
  const url=new URL(path,'https://vas.example')
  const [kind,slug='branch-1']=url.pathname.split('/').filter(Boolean)
  const adminEntry=kind==='admin'||url.searchParams.get('entry')==='admin'
  const showcase=(!kind||kind==='salon')&&!adminEntry
  return {slug,showcase,offline,adminEntry,adminHref:(offline?'#':'')+'/admin',landingHome:!kind&&!adminEntry,home:offline?'#/':'/',query:url.searchParams,
    href:(section,id=slug,params={})=>{
      const q=new URLSearchParams(params).toString()
      return (offline?'#':'')+'/'+section+'/'+encodeURIComponent(id)+(q?'?'+q:'')
    }}
}
export function applyChoice(data,route,setItems,setCat){
  const id=route.query.get('service')
  const service=data.services?.find(s=>s.id===id)
  if(!service)return
  const choices=data.masters.filter(m=>m.rates[id]).sort((a,b)=>a.rates[id].price-b.rates[id].price)
  const master=choices.find(m=>m.id===route.query.get('master'))||choices[0]
  if(master){setItems([{service:id,master:master.id,...master.rates[id]}]);setCat(service.category)}
}
export function salonWebsite(route,id) {return route.href('salon',id)}
export function ReturnLink({route,id,Icon}){
  return h('a',{className:'returnSite',href:route.href('salon',id)},h(Icon,{name:'back',size:15}),'На сайт салона')
}
function Flower(){
  return h('svg',{className:'bloom',viewBox:'0 0 220 310',fill:'none',stroke:'currentColor',strokeWidth:1,'aria-hidden':true},
    h('g',{transform:'translate(120,98) rotate(24)'},
      ...Array.from({length:10},(_,i)=>h('path',{key:i,transform:'rotate('+(i*36)+')',d:'M0 5C-6-10-44-35-27-67C-19-78-7-70 2-82C17-95 34-77 29-53C27-29 11-13 0 5ZM0 5Q-16-29 -14-56M0 5Q14-29 19-54M0 5Q5-28 1-65'}))),
    h('path',{d:'M118 106C92 155 116 225 65 325M94 236Q107 199 194 176Q166 234 94 236L168 194M95 229C89 204 47 196 23 154Q35 212 95 229L42 183'}))
}
export function SalonPage({route,request,Icon,Mark,Modal,RatingBadge}){
  const [data,load]=React.useState(null), [error,setError]=React.useState(''), [section,show]=React.useState('')
  const [master,select]=React.useState(null),[category,choose]=React.useState(''),[failedLogo,noLogo]=React.useState(null)
  const slug=data?.salon?.id||route.slug, href=route.href, theme=Object.hasOwn(studios,slug)?studios[slug]:commonTheme
  React.useEffect(()=>{
    let live=true
    salonEntry(request,route.landingHome?null:route.slug).then(result=>{
      if(!live)return
      load(result);document.title=result.salon.name+' · '+theme.type
    }).catch(e=>{if(live)setError(e.message)})
    return ()=>{live=false}
  },[])
  if(error)return h('div',{className:'loading'},error,h('a',{href:route.home},'На главную'))
  if(!data)return h('div',{className:'loading'},'Загрузка…')
  const {salon,masters,services}=data
  const time=branchHours(salon),logo=branchMedia(salon.logoUrl),phone=salon.phone?.trim(),tel=branchPhoneHref(phone)
  const phoneLink=phone&&(tel?h('a',{href:tel},phone):phone)
  const labels=['Услуги','Мастера','Контакты']
  const icon=(name,size=18)=>h(Icon,{name,size})
  const book=(label='Записаться онлайн')=>h('a',{className:'bookNow',href:href('s',slug)},icon('calendar',19),label)
  const info=h('div',{className:'placeInfo'},h('span',null,icon('pin'),salon.address||'Адрес не указан'),h('span',null,icon('clock'),time),phone&&h('span',null,icon('phone'),phoneLink))
  const available=services.filter(s=>!master||master.rates[s.id])
  const cats=[...new Set(available.map(s=>s.category))]
  const current=cats.includes(category)?category:cats[0]
  const menu=()=>h('div',{className:'salonMenu'},
    master&&h(RatingBadge,{rating:master.rating,label:'Рейтинг специалиста',details:true}),
    master&&h('button',{className:'allTeam',onClick:()=>select(null)},icon('back',15),'Все мастера'),
    cats.length>1&&h('div',{className:'tabs'},...cats.map(c=>h('button',{key:c,className:current===c?'current':'',onClick:()=>choose(c)},c))),
    !available.length&&h('p',null,'Пока нет доступных услуг.'),
    ...available.filter(s=>s.category===current).map(s=>{
      const rates=(master?[master]:masters).map(m=>m.rates[s.id]).filter(Boolean)
      const min=Math.min(...rates.map(r=>r.min)),price=Math.min(...rates.map(r=>r.price))
      const params=master?{service:s.id,master:master.id}:{service:s.id}
      return h('a',{key:s.id,className:'menuEntry',href:href('s',slug,params)},
        h('span',null,s.name,h('small',null,(rates.some(r=>r.min!==min)?'от ':'')+duration(min))),
        h('b',null,(rates.some(r=>r.price!==price)?'от ':'')+cost(price)),icon('plus',18))
    }))
  function details(){
    if(section==='Услуги'||master)return menu()
    if(section==='Мастера')return h('div',null,...masters.filter(m=>services.some(s=>m.rates[s.id])).map(m=>h('button',{key:m.id,className:'menuEntry',onClick:()=>{select(m);choose('')}},
      h('span',null,m.name,h('small',null,m.job),h(RatingBadge,{rating:m.rating,label:'Рейтинг специалиста'})),h('span',{className:'menuNote'},'Услуги'),icon('next',16))),
      services.length===0&&h('p',null,'Нет мастеров для записи.'))
    return h('div',{className:'contactInfo'},h('p',null,icon('pin'),salon.address||'Адрес не указан'),
      h('p',null,icon('clock'),time+(salon.hasHours?' (МСК)':'')),phone&&h('p',null,icon('phone'),phoneLink),book())
  }
  return h('div',{className:'showcase '+(theme.design||slug)},
    h('main',{className:'front'},
      h('div',{className:'intro'},
        h('div',{className:'frontHeader'},
          h('div',{className:'wordmark'},logo&&failedLogo!==logo?h('img',{className:'vas-branch-logo',src:logo,referrerPolicy:'no-referrer',alt:'Логотип '+salon.name,onError:()=>noLogo(logo)}):h(Mark),salon.name),
          h('nav',{'aria-label':'Разделы салона'},...labels.map(label=>h('button',{key:label,onClick:()=>{show(label);select(null);choose('')}},label)))),
        h('div',{className:'splash'},
          h('div',{className:'studioType'},theme.type),
          h('h1',null,theme.title[0],h('em',null,theme.title[1])),
          h('p',null,theme.description),book("Записаться через VAS'"),
          h('a',{className:'vasRegisterLink',href:href('s',slug,{auth:'register'})},"Регистрация в VAS'")),
        info,slug==='branch-1'&&h(Flower)),
      h('div',{className:'portrait',role:'img','aria-label':theme.photo})),
    section&&h(Modal,{title:master?.name||section,close:()=>show(''),wide:section!=='Контакты'},details()))
}
