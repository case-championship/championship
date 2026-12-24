/** A previous visit is only a shortcut to selection, never an appointment. */
function repeatableSelection(data){
  const suggestion=data.repeatSuggestion
  if(data.user?.role!=='client'||!suggestion?.items?.length)return null
  const lines=suggestion.items.map(({service,master})=>{
    const currentService=byId(data.services,service)
    const currentMaster=byId(data.masters,master)
    const rate=currentMaster?.rates?.[service]
    if(!currentService||!currentMaster||!rate||!Number.isFinite(rate.price)||!(rate.min>0))return null
    return {service,master,name:currentService.name,who:currentMaster.name,price:rate.price,min:rate.min}
  })
  return lines.every(Boolean)?lines:null
}
function RepeatVisitCard({data,onPick}){
  const lines=repeatableSelection(data)
  if(!lines||typeof onPick!=='function')return null
  const names=unique(lines.map(x=>x.who)).join(', ')
  return <section className="vas-repeat-card" aria-label="Повторная запись">
    <div className="vas-repeat-card__main">
      <small>Ваш прошлый визит</small>
      <strong>{lines.map(x=>x.name).join(' + ')}</strong>
      <span>{names} · {cost(sum(lines,'price'))} · {duration(sum(lines,'min'))}</span>
    </div>
    <button type="button" className="vas-repeat-action" onClick={()=>onPick(lines)}>
      Повторить запись <Icon name="next" size={15}/>
    </button>
  </section>
}
function isExtraTime(rows,day,start){
  return Array.isArray(rows)&&rows.some(slot=>slot.day===day&&slot.start===start)
}
function ExtraTimeNote({group=false}){
  return <p className="vas-extra-note"><Icon name="clock" size={16}/><span><b>Дополнительное время.</b> {group?'Вариант включает приём за пределами обычной смены.':'Мастер открыл время за пределами обычной смены.'}</span></p>
}
/** Extra hours are a one-date opt-in; regular weekly shifts remain unchanged. */
function upcomingOvertime(windows,today){
  const lastDay=addDays(today.date,34)
  return windows.filter(w=>w&&typeof w.day==='string'&&w.day>=today.date&&w.day<=lastDay&&
    Number.isInteger(w.start)&&Number.isInteger(w.end)&&w.start>=0&&w.end<=1440&&w.start<w.end&&
    (w.day!==today.date||w.end>today.minute)).sort((a,b)=>a.day.localeCompare(b.day))
}
function OvertimeControl({master,salon,today,refresh}){
  const [opened,open]=useState(false),[notice,say]=useState('')
  if(!master||!salon||!today?.date||master.active===false||!Array.isArray(master.overtime))return null
  const windows=upcomingOvertime(master.overtime,today)
  return <div className="vas-extra-control">
    <button type="button" className="vas-extra-trigger" aria-haspopup="dialog" aria-label={'Дополнительные часы: '+master.name} onClick={()=>{say('');open(true)}}>
      <Icon name="clock" size={16}/>Дополнительные часы{windows.length>0&&<b>{windows.length}</b>}
    </button>
    {notice&&<p role="status">{notice}</p>}
    {opened&&<OvertimeEditor windows={windows} master={master} salon={salon} today={today} refresh={refresh} close={()=>open(false)} saved={msg=>{open(false);say(msg)}}/>}
  </div>
}
function OvertimeEditor({windows,master,salon,today,refresh,close,saved}){
  const regular=uiWeek(master,salon)
  function shiftEnd(day){
    const shift=regular.find(s=>s.weekday===dayOf(day)&&s.work)
    return shift?Math.min(shift.end,salon.close??shift.end):null
  }
  function lengths(day){
    const start=shiftEnd(day)
    return start===null?[]:[15,30,45,60,75,90,105,120].filter(n=>start+n<=1440&&(day!==today.date||start+n>today.minute))
  }
  const dates=Array.from({length:35},(_,i)=>addDays(today.date,i)).filter(d=>lengths(d).length||windows.some(w=>w.day===d))
  const [day,changeDay]=useState(dates[0]||''),[edited,changeMinutes]=useState(null)
  const [busy,wait]=useState(false),[error,warn]=useState(''),lock=useRef(false)
  const exists=windows.find(w=>w.day===day),start=shiftEnd(day),choices=lengths(day)
  const desired=edited??(exists?exists.end-exists.start:(choices.includes(60)?60:choices[0]))
  function pick(value){changeDay(value);changeMinutes(null);warn('')}
  async function save(n){
    if(lock.current||!day||(n===0?!exists:!choices.includes(n)))return
    lock.current=true;wait(true);warn('')
    try{
      const latest=await request('overtime',{slug:salon.id,master:master.id,day,extraMinutes:n})
      refresh(latest)
      saved(n?'Открыто для записи: '+prettyDate(day)+' · '+clock(start)+'–'+clock(start+n)+'.':'Дополнительные часы на '+prettyDate(day)+' закрыты.')
    }catch(e){warn(e.message||'Не удалось изменить часы. Попробуйте ещё раз.')}
    finally{lock.current=false;wait(false)}
  }
  return <Modal title="Дополнительные часы" close={()=>!lock.current&&close()}>
    <section className="vas-extra-editor" aria-busy={busy}>
      <p className="vas-extra-intro"><strong>{master.name}</strong> · {salon.name}</p>
      <p>Откройте приём после смены на выбранную дату. Недельный график не изменится.</p>
      {windows.length>0&&<div className="vas-extra-published"><b>Уже открыто</b><div>{windows.map(w=><button type="button" key={w.day} disabled={busy} onClick={()=>pick(w.day)} aria-pressed={day===w.day}>
        {prettyDate(w.day,{day:'numeric',month:'short'})} · {clock(w.start)}–{clock(w.end)}
      </button>)}</div></div>}
      {dates.length>0?<form className="form" onSubmit={e=>{e.preventDefault();save(desired)}}>
        <div className="vas-extra-fields">
          <label>Рабочий день<select aria-label="Рабочий день" value={day} disabled={busy} onChange={e=>pick(e.target.value)}>
            {dates.map(d=><option key={d} value={d}>{prettyDate(d)}</option>)}
          </select></label>
          <label>После смены<select aria-label="Длительность дополнительного приёма" value={desired??''} disabled={busy||!choices.length} onChange={e=>{changeMinutes(Number(e.target.value));warn('')}}>
            {choices.map(n=><option key={n} value={n}>{duration(n)}</option>)}
          </select></label>
        </div>
        {Number.isInteger(start)&&choices.includes(desired)&&<div className="vas-extra-preview"><Icon name="clock" size={17}/><span>Время для записи <strong>{clock(start)}–{clock(start+desired)} МСК</strong></span></div>}
        {error&&<div role="alert">{error}</div>}
        <div className="vas-extra-editor-actions">
          <button type="submit" className="primary" disabled={busy||!choices.includes(desired)||(exists?.end-exists?.start===desired)}>{busy?'Сохраняем…':exists?'Изменить время':'Открыть для записи'}</button>
          {exists&&<button type="button" className="outline" disabled={busy} onClick={()=>save(0)}>Закрыть эти часы</button>}
        </div>
      </form>:<p className="notice">В ближайшие 35 дней нет смен, после которых можно открыть дополнительное время.</p>}
    </section>
  </Modal>
}
