export function todayInfo(now=Date.now()){
  const moscow=new Date(now+10800000)
  return {date:moscow.toISOString().slice(0,10),minute:moscow.getUTCHours()*60+moscow.getUTCMinutes()}
}
export const addDays=(str,n)=>new Date(Date.parse(str+'T00:00:00Z')+n*86400000).toISOString().slice(0,10)
export const dayOf=str=>new Date(str+'T00:00:00Z').getUTCDay()
export const clock=min=>String(Math.floor(min/60)).padStart(2,'0')+':'+String(min%60).padStart(2,'0')
export const prettyDate=(day,options={day:'numeric', month:'long',weekday:'short'})=>new Date(day+'T12:00:00Z').toLocaleDateString('ru-RU',{...options,timeZone:'UTC'})
export const cost=n=>n.toLocaleString('ru-RU')+' ₽'
export const duration=m=>[m>=60?Math.floor(m/60)+' ч':'',m%60?m%60+' мин':''].filter(Boolean).join(' ')||'0 мин'
export const sum=(items,key)=>Math.round(items.reduce((a,x)=>a+x[key],0)*100)/100
export const overlaps=(a,b,c,d)=>a<d&&c<b
