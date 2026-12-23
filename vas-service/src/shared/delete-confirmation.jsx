// Only renders the control and confirmation. Authorization and archive checks belong to the server.
const vasDeleteTypes={
  salon:{object:'салон',label:'Салон',action:'Салон исчезнет из онлайн-записи. Его хосты, сотрудники и мастера больше не смогут войти в свои кабинеты.',kept:'История визитов, оценки и аккаунты клиентов сохранятся.',block:'Удаление недоступно, пока в салоне есть будущие записи или идёт визит.'},
  host:{object:'хоста',label:'Хост салона',action:'Хост потеряет доступ к управлению своим салоном. Сам салон продолжит работу.',kept:'Сотрудники, специалисты, записи и оценки сохранятся.'},
  service:{object:'услугу',label:'Услуга салона',action:'Услуга исчезнет из каталога, выбрать её для новой записи будет нельзя.',kept:'В прежних визитах название и стоимость услуги сохранятся.',block:'Удаление недоступно, пока у услуги есть будущие записи или идёт визит.'},
  master:{object:'мастера',label:'Профиль мастера',action:'Специалист исчезнет из каталога, и вход в его кабинет будет закрыт.',kept:'Прежние визиты и оценки сохранятся.',block:'Удаление недоступно, пока у мастера есть будущие записи или идёт визит.'},
  employee:{object:'сотрудника',label:'Сотрудник',action:'Сотрудник потеряет доступ к кабинету салона. Расписание и доступ остальных сотрудников не изменятся.',kept:'История визитов и оценки сохранятся.'},
  client:{object:'клиента',label:'Клиент',action:'Клиент больше не сможет войти в этот аккаунт.',kept:'История визитов и оценки сохранятся.',block:'Удаление недоступно, пока у клиента есть будущие записи или идёт визит.'},
  masterAccount:{object:'аккаунт мастера',label:'Аккаунт мастера',action:'Вход по этому аккаунту будет закрыт. Профиль мастера останется в салоне. Это не меняет доступность записи к мастеру.',kept:'Назначенные процедуры, история визитов и оценки сохранятся.'}
}
function DeleteAction({type,name,onClick}){
  const meta=vasDeleteTypes[type]
  if(!meta)return null
  const title='Удалить '+meta.object+': '+name
  return <button type="button" className="vas-delete-action" aria-label={title} title={title} onClick={onClick}><Icon name="bin" size={18}/></button>
}
function DeleteConfirm({type,name,detail,close,onConfirm}){
  const meta=vasDeleteTypes[type],id=React.useId(),modal=useRef(null),cancel=useRef(null),pending=useRef(false)
  const [busy,wait]=useState(false),[error,warn]=useState('')
  useEffect(()=>{
    const node=modal.current,trigger=document.activeElement
    if(!node)return
    node.showModal();cancel.current?.focus()
    return ()=>{node.close();queueMicrotask(()=>{
      if(trigger?.isConnected){trigger.focus();return}
      // When the deleted row disappears, return keyboard users to the active list tab.
      if(!document.activeElement||document.activeElement===document.body)document.querySelector?.('.dashboard .tabs .current')?.focus()
    })}
  },[])
  if(!meta)return null
  function dismiss(){if(!pending.current)close()}
  async function submit(){
    if(pending.current)return
    pending.current=true;wait(true);warn('')
    try{await onConfirm();close()}
    catch(e){pending.current=false;wait(false);warn(e?.message||'Не удалось удалить. Попробуйте ещё раз.')}
  }
  return <dialog ref={modal} className="vas-delete-dialog" aria-labelledby={id+'-title'} aria-describedby={id+'-record '+id+'-effect '+id+'-kept'+(meta.block?' '+id+'-block':'')} onCancel={e=>{e.preventDefault();dismiss()}} onClick={e=>{if(e.target===modal.current)dismiss()}}>
    <div className="sheet"><div className="headline"><h2 id={id+'-title'}>Удалить {meta.object}?</h2><button type="button" className="tool" aria-label="Закрыть" disabled={busy} onClick={dismiss}><Icon name="close" size={19}/></button></div>
      <div id={id+'-record'} className="vas-delete-record"><span className="vas-delete-icon" aria-hidden="true"><Icon name="bin" size={20}/></span><div><span className="vas-delete-label">{meta.label}</span><strong>{name}</strong>{detail&&detail!==name&&<small>{detail}</small>}</div></div>
      <p className="vas-delete-text" id={id+'-effect'}>{meta.action}</p><p className="vas-delete-kept" id={id+'-kept'}>{meta.kept}</p>
      {meta.block&&<p className="vas-delete-limit" id={id+'-block'}>{meta.block}</p>}
      {error&&<div role="alert" className="vas-delete-error">{error}</div>}
      <div className="vas-delete-actions" aria-busy={busy}><button type="button" ref={cancel} className="outline" disabled={busy} onClick={dismiss}>Отмена</button><button type="button" className="vas-delete-submit" disabled={busy} onClick={submit}>{busy?'Удаляем…':'Удалить'}</button></div>
    </div>
  </dialog>
}
