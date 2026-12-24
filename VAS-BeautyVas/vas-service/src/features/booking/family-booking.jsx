const familyModes=[['solo','Один'],['family','Вместе'],['child','С ребёнком']]
const personLabel=(mode,i)=>mode==='child'?(i===0?'Родитель':i===1?'Ребёнок':'Ребёнок '+i):(i===0?'Вы':'Участник '+(i+1))
const blankMember=()=>({service:'',master:null})
function FamilyModes({mode,onChange,disabled=false}){
  return <div className="vas-family-modes" role="group" aria-label="Формат записи">{familyModes.map(([id,title])=>
    <button type="button" key={id} disabled={disabled} aria-pressed={mode===id} className={id===mode?'selected':''} onClick={()=>onChange(id)}>{title}</button>)}</div>
}
function ReleasedWindows({windows,onPick,overtimeSlots=[]}){
  if(!windows?.length)return null
  return <div className="vas-released"><strong>Недавно освободилось</strong><div>{windows.slice(0,3).map(w=>
    <button type="button" key={w.day+'-'+w.start} onClick={()=>onPick(w.day,w.start)}>{prettyDate(w.day,{day:'numeric',month:'short'})} · {clock(w.start)}{isExtraTime(overtimeSlots,w.day,w.start)&&' · после смены'}</button>)}</div></div>
}
function FamilyTimeOptions({options,start,onPick,extra=false}){
  if(!options.length)return null
  return <div role="group" aria-label={extra?'Дополнительное время':'Время начала'} className="vas-family-times">
    {options.map(o=><button type="button" key={o.start} aria-pressed={start===o.start} aria-label={extra?clock(o.start)+' · дополнительное время':undefined}
      className={start===o.start?'current':''} title={o.priority?'Недавно освободилось':undefined} onClick={()=>onPick(o.start)}>
      {clock(o.start)}{o.priority&&<i aria-hidden="true"/>}
    </button>)}
  </div>
}
function FamilyVisitNote({v}){
  return v.group?<small className="vas-family-note"><b>{v.group.mode==='child'?'С ребёнком':'Семейная запись'}</b> · {v.group.label||personLabel(v.group.mode,v.group.index)} · {Number(v.group.index)+1} из {v.group.count}{v.ownerName?' · Владелец: '+v.ownerName:''}</small>:null
}
function FamilyPlan({option,mode,branch}){
  return <div className="vas-family-plan">{option.members.map((m,i)=><div key={i}>
    <div className="vas-family-plan-main"><div className="vas-family-plan-title"><span>{personLabel(mode,i)}</span><b>{m.name}</b></div><small>{m.who}</small>{branch&&<PortfolioLink branch={branch} master={{id:m.master,name:m.who}}/>}</div>
    <div className="vas-family-plan-meta"><b>{clock(m.from)}–{clock(m.to)}</b><small>{cost(m.price)}</small></div>
  </div>)}</div>
}
// Accessible, styled selection used only in the family flow; no changes to booking data.
function FamilySelect({label,ariaLabel,value,options,onChange,disabled=false,placeholder}){
  const id=React.useId(),trigger=useRef(null),menu=useRef(null),typed=useRef({text:'',at:0})
  const [open,show]=useState(false),[active,focusOption]=useState(0),[position,place]=useState(null)
  const selected=options.findIndex(o=>o.value===value),choice=options[selected]
  function close(){show(false);place(null);typed.current={text:'',at:0}}
  function start(index=selected>=0?selected:0){if(!disabled&&options.length){focusOption(index);show(true)}}
  function choose(index){const option=options[index];if(option){onChange(option.value);close();trigger.current?.focus({preventScroll:true})}}
  function layout(){
    const r=trigger.current?.getBoundingClientRect();if(!r)return
    const vw=window.innerWidth,vh=window.innerHeight,gap=7,pad=10
    const availableBelow=vh-r.bottom-gap-pad,availableAbove=r.top-gap-pad
    const maxWanted=Math.min(300,options.length*43+12)
    const upward=availableBelow<Math.min(190,maxWanted)&&availableAbove>availableBelow
    const maxHeight=Math.max(55,Math.min(maxWanted,upward?availableAbove:availableBelow))
    const width=Math.min(Math.max(r.width,Math.min(235,vw-2*pad)),vw-2*pad)
    place({left:Math.max(pad,Math.min(r.left,vw-pad-width)),width,maxHeight,...(upward?{bottom:vh-r.top+gap}:{top:r.bottom+gap})})
  }
  React.useLayoutEffect(()=>{
    if(!open)return
    if(disabled){close();return}
    const el=menu.current;layout()
    if(typeof el?.showPopover==='function')try{el.showPopover()}catch{}
    const outside=e=>{if(!trigger.current?.contains(e.target)&&!menu.current?.contains(e.target))close()}
    const scroll=e=>{if(!menu.current?.contains(e.target)){const r=trigger.current?.getBoundingClientRect();if(!r||r.bottom<=0||r.top>=window.innerHeight)close();else layout()}}
    document.addEventListener('pointerdown',outside,true);window.addEventListener('resize',layout);window.addEventListener('scroll',scroll,true)
    return ()=>{document.removeEventListener('pointerdown',outside,true);window.removeEventListener('resize',layout);window.removeEventListener('scroll',scroll,true);if(typeof el?.hidePopover==='function')try{el.hidePopover()}catch{}}
  },[open,disabled,options.length])
  useEffect(()=>{if(open&&menu.current){const box=menu.current,el=box.querySelector('[data-index="'+active+'"]');if(el){const b=box.getBoundingClientRect(),r=el.getBoundingClientRect();if(r.top<b.top+4)box.scrollTop-=b.top+4-r.top;else if(r.bottom>b.bottom-4)box.scrollTop+=r.bottom-(b.bottom-4)}}},[open,active])
  function key(e){
    const k=e.key
    if(k==='Tab'){if(open)close();return}
    if(k==='Escape'&&open){e.preventDefault();e.stopPropagation();close();return}
    if(k==='ArrowDown'||k==='ArrowUp'||k==='Home'||k==='End'){
      e.preventDefault();const count=options.length;if(!count)return
      if(!open){start(k==='Home'?0:k==='End'?count-1:selected>=0?selected:k==='ArrowUp'?count-1:0);return}
      focusOption(i=>k==='Home'?0:k==='End'?count-1:Math.max(0,Math.min(count-1,i+(k==='ArrowDown'?1:-1))));return
    }
    if(k==='Enter'||k===' '){e.preventDefault();if(open)choose(active);else start();return}
    if(k.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&options.length){
      const now=Date.now(),prefix=(now-typed.current.at>850?'':typed.current.text)+k.toLocaleLowerCase('ru')
      typed.current={at:now,text:prefix};const match=options.findIndex(o=>o.label.toLocaleLowerCase('ru').startsWith(prefix))
      if(match>=0){e.preventDefault();if(!open)start(match);else focusOption(match)}
    }
  }
  return <div className="vas-family-select-field">
    <span className="vas-family-select-label">{label}</span>
    <button ref={trigger} type="button" role="combobox" aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} aria-controls={open?id+'-list':undefined} aria-activedescendant={open?id+'-option-'+active:undefined} disabled={disabled||!options.length} onClick={()=>open?close():start()} onKeyDown={key} className={'vas-family-select-trigger'+(choice?'':' is-placeholder')+(open?' is-open':'')}>
      <span>{choice?.label||placeholder}</span><Icon name="down" size={15}/>
    </button>
    {open&&<div ref={menu} id={id+'-list'} role="listbox" aria-label={ariaLabel} popover="manual" className="vas-family-select-menu" style={position||{visibility:'hidden'}}>
      {options.map((option,i)=><div key={option.value} id={id+'-option-'+i} role="option" aria-selected={value===option.value} data-index={i} data-value={option.value} className={'vas-family-select-option'+(active===i?' is-active':'')+(value===option.value?' is-selected':'')} onMouseEnter={()=>focusOption(i)} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(i)}>
        <div><span>{option.label}</span>{option.detail&&<small>{option.detail}</small>}</div>{value===option.value&&<Icon name="check" size={16}/>}
      </div>)}
    </div>}
  </div>
}
function FamilyBooking({mode,changeMode,data,refresh,history,back,existing,draft,message}){
  const child=mode==='child',initialVisits=existing?.visits,editing=!!initialVisits
  const salon=editing?existing.catalog.salon:data.salon
  const catalog=editing?existing.catalog:data
  const initialDraft=!editing&&draft?.mode===mode?draft:null
  const [members,assign]=useState(()=>{
    if(editing)return initialVisits.map(v=>({service:v.items[0].service,master:v.items[0].master}))
    if(!initialDraft)return Array.from({length:2},blankMember)
    return initialDraft.members.map((row,i)=>{
      const svc=byId(catalog.services,row.service)
      if(!svc||(child&&!!svc.childEligible!==(i>0))||!catalog.masters.some(m=>m.rates[svc.id]))return blankMember()
      return {service:svc.id,master:byId(catalog.masters,row.master)?.rates[svc.id]?row.master:null}
    })
  })
  const [together,parallel]=useState(editing?initialVisits[0].group.together:initialDraft?.together??true)
  const [stage,go]=useState(1),[result,store]=useState(null),[day,chooseDay]=useState(''),[start,chooseStart]=useState(null)
  const [auth,show]=useState(null),[after,setAfter]=useState(false),[busy,wait]=useState(false),[error,warn]=useState('')
  const [confirmed,finish]=useState([]),pending=useRef(false)
  const eligible=(i)=>catalog.services.filter(s=>(!child||(i>0?!!s.childEligible:!s.childEligible))&&catalog.masters.some(m=>m.rates[s.id]))
  const masterList=(svc)=>catalog.masters.filter(m=>m.rates[svc])
  const ready=members.every((m,i)=>eligible(i).some(s=>s.id===m.service)&&(!m.master||masterList(m.service).some(x=>x.id===m.master)))
  const repeated=together&&members.some((m,i)=>m.master&&members.slice(0,i).some(other=>other.master===m.master))
  const selected=result?.options?.[day]?.find(o=>o.start===start)
  const optionsToday=result?.options?.[day]||[]
  const extraOption=o=>o?.overtime===true||isExtraTime(result?.overtimeSlots,day,o?.start)
  const regularOptions=optionsToday.filter(o=>!extraOption(o)),extraOptions=optionsToday.filter(extraOption)
  const days=Object.keys(result?.options||{}).filter(d=>result.options[d].length).sort()
  const scope={slug:salon.id,mode,together,members,...(editing?{id:initialVisits[0].group.id}:{})}
  function pick(d,n){chooseDay(d);chooseStart(n)}
  function setMember(i,patch){warn('');assign(list=>list.map((m,j)=>j===i?{...m,...patch}:m))}
  function resize(n){warn('');assign(list=>Array.from({length:n},(_,i)=>list[i]||blankMember()))}
  async function fetchOptions(message='',desired=null,review=false){
    const d=await request('groupSlots',scope)
    const exact=desired&&d.options?.[desired.day]?.find(o=>o.start===desired.start)
    const sameDay=desired&&d.options?.[desired.day]?.[0]
    const preferred=exact?desired:sameDay?{day:desired.day,start:sameDay.start}:d.prioritySlots?.[0]||d.nearest
    store(d);pick(preferred?.day||'',preferred?.start??null);go(review&&exact?3:2)
    warn(desired&&desired.start!==null&&!exact?'Выбранное время больше недоступно. Проверьте новые варианты.':message)
  }
  useEffect(()=>{
    if(!initialDraft||initialDraft.step!==2)return
    if(!ready||repeated){warn('Состав услуг изменился. Проверьте выбор участников.');return}
    pending.current=true;wait(true)
    fetchOptions('',initialDraft,true).catch(e=>warn(e.message)).finally(()=>{pending.current=false;wait(false)})
  },[])
  function rememberDraft(){
    if(!editing)saveActivationDraft(salon.id,{mode,members,together,step:stage,day,start})
  }
  async function logged(d){
    show(null);refresh(d)
    if(after&&d.user?.role==='client'){
      pending.current=true;wait(true)
      try{await fetchOptions('',{day,start},true)}catch(e){go(1);warn(e.message)}
      finally{pending.current=false;wait(false)}
    }
  }
  async function search(){
    if(pending.current||!ready||repeated)return
    pending.current=true;wait(true);warn('')
    try{await fetchOptions()}catch(e){warn(e.message)}finally{pending.current=false;wait(false)}
  }
  async function book(){
    if(pending.current||!selected)return
    pending.current=true;wait(true);warn('')
    try{
      const latest=await request('groupBook',{...scope,day,start,selection:selected.members})
      const visits=latest.confirmedVisits.map(id=>byId(latest.visits,id)).filter(Boolean)
      popActivationDraft(salon.id);finish(visits);refresh(latest);go(4)
    }catch(e){
      if(e.status===409){try{await fetchOptions('Этот вариант изменился. Выберите другое свободное время.')}catch(next){go(1);warn(next.message)}}
      else if(e.status===401){show('login');setAfter(true);warn('Войдите снова, чтобы подтвердить запись.')}
      else warn(e.message)
    }finally{pending.current=false;wait(false)}
  }
  function pageBack(){
    warn('')
    if(stage===2){editing?back():go(1)}
    else if(stage===3)go(2)
    else back()
  }
  function login(advance){setAfter(advance);show('login')}
  function review(){data.user?go(3):login(true)}
  const account=<button className="account" disabled={busy} onClick={()=>data.user?history():login(false)}><Icon name={data.user?'calendar':'user'} size={18}/>{data.user?'Мои записи':'Войти'}</button>
  return <main className="booking vas-family-book"><Brand salon={salon} account={account}/>
    <div className="panel">
      <div className="top"><div className="progress">
        {stage<4&&<Tool name="back" label="Назад" onClick={pageBack} disabled={busy}/>}
        <span>{stage===4?'Готово':(editing?'Перенос':'Шаг')+' '+stage+' из 3'}</span>
      </div>{stage!==4&&account}</div>
      {message&&stage<4&&<p className="vas-activation-message" role="status">{message}</p>}
      {stage===1&&!editing&&<FamilyModes mode={mode} onChange={changeMode} disabled={busy}/>}
      {stage===1&&<><div className="vas-family-heading"><h1>{editing?'Перенести группу':child?'Запись с ребёнком':'Запись вместе'}</h1>
        <p>{editing?'Участники и услуги не изменятся.':child?'Подберём разных мастеров на одно время.':'Один аккаунт, до пяти человек.'}</p></div>
        <div className="scroll vas-family-form">
          {!child&&!editing&&<div className="vas-family-controls"><label className="vas-family-count vas-family-slider"><span className="vas-family-count-label">Человек <strong aria-hidden="true">{members.length}</strong></span><input type="range" min="2" max="5" step="1" disabled={busy} aria-label="Количество участников" aria-valuetext={members.length+(members.length===5?' человек':' человека')} value={members.length} style={{'--count-progress':((members.length-2)/3*100)+'%'}} onChange={e=>resize(Number(e.target.value))}/><span className="vas-family-range-labels" aria-hidden="true">{[2,3,4,5].map(n=><span key={n} className={n===members.length?'current':''}>{n}</span>)}</span></label>
            <label className="vas-family-together"><span>В одно время<small>{together?'Разные мастера':'По очереди в один день'}</small></span><input type="checkbox" disabled={busy} checked={together} onChange={e=>{parallel(e.target.checked);warn('')}}/></label>
          </div>}
          <div className="vas-family-members">{members.map((m,i)=><fieldset key={i} className="vas-family-member" disabled={busy||editing}><legend>{personLabel(mode,i)}</legend>
            <FamilySelect label="Услуга" ariaLabel={'Услуга: '+personLabel(mode,i)} value={m.service} disabled={busy||editing} placeholder="Выберите услугу" options={eligible(i).map(s=>({value:s.id,label:s.name,detail:s.category}))} onChange={v=>setMember(i,{service:v,master:null})}/>
            <FamilySelect label="Мастер" ariaLabel={'Мастер: '+personLabel(mode,i)} value={m.master||''} disabled={busy||editing||!m.service} placeholder="Подобрать автоматически" options={[{value:'',label:'Подобрать автоматически',detail:'Выберем свободного мастера'},...masterList(m.service).map(p=>({value:p.id,label:p.name,detail:cost(p.rates[m.service].price)+' · '+duration(p.rates[m.service].min)}))]} onChange={v=>setMember(i,{master:v||null})}/>
            {m.master&&!editing&&<div className="vas-family-portfolio"><PortfolioLink branch={salon.id} master={byId(catalog.masters,m.master)} disabled={busy}/></div>}
            {child&&i>0&&!eligible(i).length&&<p className="vas-family-explain">Сейчас в этом филиале нет детской услуги для онлайн-записи.</p>}
          </fieldset>)}</div>
          {child&&!editing&&<div className="vas-family-kids-actions"><button type="button" className="vas-family-add-child" disabled={busy||members.length>=5} onClick={()=>resize(members.length+1)}><Icon name="plus" size={17}/>Добавить ребёнка</button>{members.length>2&&<button type="button" className="vas-family-remove-child" disabled={busy} onClick={()=>resize(members.length-1)}>Убрать последнего</button>}</div>}
          {editing&&!ready&&<p className="notice">Услуга или мастер из этой группы больше недоступны. Перенести все записи вместе не получится.</p>}
          {repeated&&<p className="notice" role="status">Для одновременного начала нужны разные мастера. Измените выбор или включите автоподбор.</p>}
        </div></>}
      {stage===2&&<><div className="vas-family-heading"><h1>Свободное время для всех</h1><p>{together?'Все участники начнут одновременно.':'Услуги пройдут по очереди.'}</p></div><div className="scroll vas-family-results">
        {!days.length?<Empty>{together?'Общего свободного времени на ближайшие 35 дней нет.':'За ближайшие 35 дней не удалось найти время для всех в один день.'} {editing?'Попробуйте позже.':'Вернитесь и измените состав услуг или выбор мастеров.'}</Empty>:<>
          <ReleasedWindows windows={result.prioritySlots} overtimeSlots={result.overtimeSlots} onPick={pick}/>
          <div className="vas-family-date-row"><label className="vas-family-day">День визита<select aria-label="День визита" value={day} onChange={e=>pick(e.target.value,result.options[e.target.value][0].start)}>{days.map(d=><option key={d} value={d}>{prettyDate(d)}</option>)}</select></label>
          {result.nearest&&<button type="button" className="vas-family-nearest" onClick={()=>pick(result.nearest.day,result.nearest.start)}><span>Ближайшее время</span><b>{prettyDate(result.nearest.day,{day:'numeric',month:'short'})} · {clock(result.nearest.start)}{isExtraTime(result.overtimeSlots,result.nearest.day,result.nearest.start)&&' · после смены'}</b></button>}</div>
          <FamilyTimeOptions options={regularOptions} start={start} onPick={chooseStart}/>
          {extraOptions.length>0&&<div className="vas-extra-times"><strong>Дополнительное время</strong><p>Один или несколько мастеров открыли приём после смены.</p>
            <FamilyTimeOptions options={extraOptions} start={start} onPick={chooseStart} extra/>
          </div>}
          {selected&&<section className="vas-family-summary"><h2 className="vas-family-subhead">Ваши мастера</h2><FamilyPlan option={selected} mode={mode} branch={salon.id}/></section>}
        </>}
      </div></>}
      {stage===3&&selected&&<><div className="vas-family-heading"><h1>{editing?'Проверьте перенос':'Проверьте записи'}</h1><p>{members.length} чел. · {together?'Одно время':'По очереди'}</p></div><div className="scroll vas-family-review">
        <div className="vas-family-review-date"><Icon name="calendar" size={20}/><div><b>{prettyDate(day)} · {clock(selected.start)} МСК</b><small>{salon.name} · {salon.address}</small></div></div><FamilyPlan option={selected} mode={mode} branch={salon.id}/>
        {extraOption(selected)&&<ExtraTimeNote group/>}
        <p className="hint">Все записи {editing?'переносятся':'подтверждаются'} вместе.</p>
      </div></>}
      {stage===4&&<div className="scroll success vas-family-success"><span className="tick"><Icon name="check" size={30}/></span><h1>{editing?'Записи перенесены':'Все записаны'}</h1>
        <p>Участников: {confirmed.length} · {salon.name}</p>
        {confirmed.map(v=><Visit v={v} key={v.id}/>)}<BookingEmailReceipt queued={data.emailQueued}/><button type="button" className="primary" onClick={history}>Посмотреть мои записи</button>
      </div>}
      {error&&<div role="alert">{error}</div>}
      {stage<4&&<footer><div className="totals"><div><b>{stage===1?members.length+' чел.':selected?cost(sum(selected.members,'price')):'—'}</b></div>
        {stage>1&&selected&&<small>Итого за всех</small>}</div>
        <button type="button" className="primary" disabled={busy||(stage===1?(!ready||repeated):!selected)} onClick={stage===1?search:stage===2?review:book}>{busy?'Подождите…':stage===1?'Найти свободное время':stage===2?'Выбрать это время':editing?'Подтвердить перенос':'Подтвердить записи'}</button>
      </footer>}
    </div>
    {auth&&<Auth mode={auth} set={show} close={()=>show(null)} done={logged} onPending={rememberDraft} setup={data.setup} after={after}/>}
  </main>
}
