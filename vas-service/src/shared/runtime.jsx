import React, {ReactDOM} from '/vendor/react.mjs'
import {clock,prettyDate,cost,duration,sum,dayOf,addDays} from '/time.mjs'
const {useState,useEffect,useRef}=React
import {readRoute,SalonPage,ReturnLink,applyChoice} from '/sites.mjs'
const route=readRoute(location), slug=route.slug
const byId=(a,id)=>a?.find(x=>x.id===id)
const cx=(...args)=>args.filter(Boolean).join(' ')
const unique=a=>[...new Set(a)]
const fullName={admin:'Администратор',host:'Хост',employee:'Сотрудник',master:'Мастер',client:'Клиент'}
const categories=['Волосы','Ногти','Брови и ресницы','Макияж','Спа и массаж']
const intervals=m=>m.start!==undefined?clock(m.start)+' – '+clock(m.end):clock(m.open)+' – '+clock(m.close)
async function request(action,values={}){
  const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,...values,action})})
  const data=await res.json()
  if(!res.ok)throw Object.assign(new Error(data.error||'Ошибка сервера'),{status:res.status})
  return data
}
