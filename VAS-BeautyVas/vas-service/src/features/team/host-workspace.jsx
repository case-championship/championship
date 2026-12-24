const vasHostSections={visits:'Записи',clients:'Клиенты',master:'Мастера',service:'Услуги',employee:'Сотрудники',salon:'Салон'}
function HostBooking({data,clients,clientId,old,close,done}){
  const [step,go]=useState(old?4:clientId?2:1),[client,pick]=useState(old?.client||clientId||''),[items,setItems]=useState([]),[cat,setCat]=useState('')
  const [slots,setSlots]=useState(null),[day,setDay]=useState(''),[start,setStart]=useState(null),[busy,wait]=useState(false),[error,warn]=useState('')
  const [overtimeSlots,setOvertimeSlots]=useState([])
  const lock=useRef(false),alive=useRef(true),salon=data.salon
  const activeMasters=data.masters.filter(m=>m.active!==false&&!m.archived&&m.salon===salon.id)
  const catalog={salon,masters:activeMasters,services:data.services.filter(s=>s.salon===salon.id&&s.active!==false&&!s.archived&&activeMasters.some(m=>m.rates?.[s.id]))}
  const person=clients.find(c=>c.id===client),lines=old?.items||items.map(x=>({...x,who:byId(catalog.masters,x.master)?.name||'',name:byId(catalog.services,x.service)?.name||''}))
  const title=old?'Перенести запись':'Новая запись',total=sum(lines,'price'),minutes=sum(lines,'min'),name=person?.name||old?.clientName||'Клиент'
  const params=()=>old?{id:old.id,slug:salon.id}:{slug:salon.id,client,items}
  function dismiss(){if(!lock.current)close()}
  async function loadSlots(msg=''){
    if(lock.current)return
    lock.current=true;wait(true);warn('');setSlots(null);setDay('');setStart(null)
    try{const response=await request('slots',params());if(!alive.current)return
      const s=response.slots||{};setSlots(s);setOvertimeSlots(response.overtimeSlots||[]);const first=Object.keys(s).find(d=>s[d]?.length)||Object.keys(s)[0]||'';setDay(first);go(4);warn(msg)
    }catch(e){if(alive.current)warn(e.message||'Не удалось загрузить время.')}
    finally{lock.current=false;if(alive.current)wait(false)}
  }
  useEffect(()=>{alive.current=true;if(old)loadSlots();return()=>{alive.current=false}},[])
  async function save(){
    if(lock.current||!day||start===null)return
    lock.current=true;wait(true);warn('')
    try{const res=await request('book',{...params(),day,start});if(alive.current){done(res,(old?'Запись перенесена: ':'Запись создана: ')+name+' · '+prettyDate(day)+' · '+clock(start)+(res.emailQueued===true?'. Письмо клиенту в очереди на отправку.':''));close()}}
    catch(e){if(alive.current){if(e.status===409){lock.current=false;go(4);await loadSlots(e.message+' Выберите свободное время.')}else warn(e.message||'Не удалось сохранить запись.')}}
    finally{lock.current=false;if(alive.current)wait(false)}
  }
  function prev(){warn('');if(old)go(4);else go(Math.max(1,step-1))}
  return <Modal title={title} close={dismiss} wide><div className="vas-host-book">
    <div className="vas-host-flow"><span>{salon.name}</span><b>{old?'Перенос · ':''}Шаг {old?step-3:step} из {old?2:5}</b></div>
    {step===1&&<div className="vas-host-pick"><h3>Выберите клиента</h3><p>Здесь только клиенты, у которых уже есть или была запись в вашем салоне.</p><label>Клиент салона<select value={client} onChange={e=>pick(e.target.value)}><option value="">Выберите клиента</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}{c.phone?' · '+c.phone:c.email?' · '+c.email:''}</option>)}</select></label></div>}
    {step>1&&step<5&&<div className="vas-host-person-line"><Icon name="user" size={15}/><span>{name}</span></div>}
    {step===2&&<Services data={catalog} items={items} update={setItems} cat={cat} setCat={setCat}/>}
    {step===3&&<Masters items={items} data={catalog} update={setItems}/>}
    {step===4&&(slots&&Object.keys(slots).length?<Times key={Object.keys(slots)[0]} {...{slots,day,setDay,start,setStart,overtimeSlots}}/>:<div className="vas-host-pick"><h3>Дата и время</h3><p>{busy?'Проверяем расписание…':'Не удалось показать свободное время.'}</p>{!busy&&<button type="button" className="outline" onClick={()=>loadSlots()}>Обновить время</button>}</div>)}
    {step===5&&<div className="vas-host-check"><h3>{old?'Проверьте перенос':'Проверьте запись'}</h3><div className="highlight"><Icon name="calendar" size={21}/><span><b>{prettyDate(day)} · {clock(start)}–{clock(start+minutes)}</b><small>{name} · {salon.name}</small></span></div>{isExtraTime(overtimeSlots,day,start)&&<ExtraTimeNote/>}<Details items={lines} start={start}/><div className="vas-host-book-total">Итого <strong>{cost(total)} · {duration(minutes)}</strong></div></div>}
    {error&&<div role="alert">{error}</div>}
    <div className="vas-host-book-actions"><button type="button" className="outline" disabled={busy} onClick={(step===1||(old&&step===4))?dismiss:prev}>{(step===1||(old&&step===4))?'Закрыть':'Назад'}</button>
      <button type="button" className="primary" disabled={busy||(step===1&&!client)||(step===2&&!items.length)||(step===4&&(start===null||!day))} onClick={()=>{if(step===5)save();else if(step===3)loadSlots();else{warn('');go(step+1)}}}>{busy?'Подождите…':step===5?(old?'Подтвердить перенос':'Подтвердить запись'):step===3?'Выбрать время':'Продолжить'}</button>
    </div>
  </div></Modal>
}
function HostWorkspace({data,refresh,logout}){
  const [tab,setTab]=useState('visits'),[q,search]=useState(''),[notice,say]=useState(''),[error,warn]=useState('')
  const [editor,setEditor]=useState(null),[access,setAccess]=useState(null),[remove,setRemove]=useState(null),[booking,setBooking]=useState(null),[updating,wait]=useState(false)
  const salon=data.salon,owner=data.user
  if(!salon||owner?.role!=='host'||owner.salon!==salon.id)return <main className="loading"><h1>Кабинет салона недоступен</h1><p>Для этого аккаунта не назначен действующий салон.</p><button className="outline" onClick={logout}>Выйти</button></main>
  const visits=(data.visits||[]).filter(v=>v.salon===salon.id), customers=new Set(visits.map(v=>v.client))
  const clients=(data.users||[]).filter(u=>u.role==='client'&&customers.has(u.id)&&!u.archived),staff=(data.users||[]).filter(u=>u.role==='employee'&&u.salon===salon.id&&!u.archived)
  const masters=(data.masters||[]).filter(m=>m.salon===salon.id&&!m.archived),services=(data.services||[]).filter(s=>s.salon===salon.id&&!s.archived)
  const scoped={...data,salons:[salon],users:[...clients,...staff],visits,masters,services},bookable=clients.filter(c=>c.active!==false)
  const available=services.some(s=>s.active!==false&&masters.some(m=>m.active!==false&&m.rates?.[s.id]))
  const entries=({clients,master:masters,service:services,employee:staff})[tab]||[],needle=q.trim().toLocaleLowerCase('ru')
  const filtered=entries.filter(x=>[x.name,x.phone,x.email,x.job,x.category,x.account?.email].filter(Boolean).join(' ').toLocaleLowerCase('ru').includes(needle))
  function choose(t){setTab(t);search('');say('');warn('')}
  function startBooking(c=null,old=null){say('');warn('');setBooking({client:c,old})}
  function saved(d,msg='Изменения сохранены.'){refresh(d);say(msg);warn('')}
  async function sync(){if(updating)return;wait(true);warn('');say('');try{saved(await request('state',{slug:salon.id}),'Данные салона обновлены.')}catch(e){warn(e.message)}finally{wait(false)}}
  function deletion(type,x){say('');warn('');setRemove({type,id:type==='masterAccount'?x.accountId:x.id,name:x.name,detail:type==='masterAccount'?x.account?.email:x.email})}
  async function archive(){if(!remove)return;const d=await request('archive',{id:remove.id,type:remove.type,confirm:true});saved(d,(remove.type==='masterAccount'?'Вход мастера удалён: ':'Удалено: ')+remove.name)}
  const firstTimes=visits.filter(v=>v.upcoming&&!v.cancelled).length,section=vasHostSections[tab]
  return <main className="dashboard vas-host-desk"><header className="vas-host-header"><div className="wordmark"><Mark/>VAS</div><div className="identity"><span>{owner.name}<small>Администратор салона · Хост</small></span><Tool name="exit" label="Выйти" onClick={logout}/></div></header>
    <div className="vas-host-body"><section className="vas-host-hero" aria-label="Салон в управлении"><div><div className="vas-host-kicker">Кабинет салона</div><h1>{salon.name}</h1><p><Icon name="pin" size={15}/>{salon.address}</p></div><div className="vas-host-counter"><b>{firstTimes}</b><span>предстоящих записей</span></div></section>
    <nav className="vas-host-tabs" aria-label="Управление салоном">{Object.entries(vasHostSections).map(([k,t])=><button type="button" key={k} aria-pressed={tab===k} onClick={()=>choose(k)}>{t}</button>)}</nav>
    {notice&&<p role="status" className="notice">{notice}</p>}{error&&<div role="alert">{error}</div>}
    <div className="vas-host-title"><h2>{section==='Салон'?'Профиль салона':section}</h2><button className="tool" type="button" aria-label="Обновить данные салона" title="Обновить данные салона" disabled={updating} onClick={sync}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round"><path d="M4 10a8 8 0 0 1 13.4-4L20 8.5M20 3.5v5h-5M20 14a8 8 0 0 1-13.4 4L4 15.5m0 5v-5h5"/></svg></button></div>
    {tab==='visits'?<><button type="button" className="primary" disabled={!bookable.length||!available} onClick={()=>startBooking()}><Icon name="plus" size={17}/>Записать клиента</button>
      {!bookable.length?<p className="vas-host-help">Первая запись нового клиента оформляется по <a href={route.href('s',salon.id)} target="_blank" rel="noreferrer">ссылке салона</a>. После неё клиент появится здесь.</p>:!available&&<p className="vas-host-help">Чтобы открыть запись, назначьте услугу активному мастеру.</p>}
      <History data={scoped} refresh={refresh} staff move={v=>startBooking(null,v)}/></>:tab==='salon'?<section className="vas-host-studio"><div><b>{salon.name}</b><p>{salon.address}</p><p><Icon name="clock" size={16}/>{branchHours(salon)}{salon.hasHours?' · МСК':''}</p></div><div className="vas-host-card-buttons"><button type="button" className="outline" onClick={()=>setEditor({type:'salon',record:salon})}><Icon name="edit" size={15}/>Изменить салон</button><a className="vas-host-public-link" href={route.href('s',salon.id)} target="_blank" rel="noreferrer">Страница записи ↗</a></div></section>:<>
      <div className="vas-host-tools"><label className="vas-host-search"><Icon name="search" size={17}/><input aria-label={'Поиск: '+section} type="search" placeholder={tab==='clients'?'Поиск по имени, почте или телефону':'Поиск по списку'} value={q} onChange={e=>search(e.target.value)}/></label>
        {tab!=='clients'&&<button type="button" className="primary" onClick={()=>setEditor({type:tab,record:{}})}><Icon name="plus" size={16}/>Добавить {labels[tab]}</button>}</div>
      {tab==='clients'&&<p className="vas-host-help">Только клиенты с записями в этом салоне. Их аккаунты и пароли здесь не меняются.</p>}
      {!filtered.length?<div className="vas-host-empty"><Icon name="search" size={21}/><b>{needle?'Ничего не найдено':'Список пока пуст'}</b><span>{needle?'Попробуйте другое имя или название.':tab==='clients'?'После первого визита или бронирования клиент появится здесь.':'Добавьте первую запись в этот раздел.'}</span></div>:<div className="vas-host-list">{filtered.map(x=><article className="vas-host-card" key={x.id}><div className="vas-host-card-main"><h3>{x.name}</h3>{x.active===false&&<span className="vas-host-state">{tab==='clients'||tab==='employee'?'Вход отключён':'Не участвует в записи'}</span>}
        {(tab==='clients'||tab==='employee')&&<p className="vas-host-contact">{[x.phone,x.email].filter(Boolean).join(' · ')||'Контакты не указаны'}</p>}
        {tab==='clients'&&<><span className="vas-host-muted">Записей в этом салоне: {visits.filter(v=>v.client===x.id).length}</span><RatingBadge rating={x.rating} label="Рейтинг в этом салоне" details/></>}
        {tab==='service'&&<p>{x.category} · Мастеров: {masters.filter(m=>m.active!==false&&m.rates?.[x.id]).length}</p>}
        {tab==='master'&&<><p>{x.job} · Услуг: {Object.keys(x.rates||{}).length}</p><RatingBadge label="Рейтинг мастера" rating={x.rating} details/><MasterPrivateDetails record={x}/><details className="vas-host-week"><summary>Рабочий график</summary><MasterWeekView master={x} salon={salon}/></details><OvertimeControl master={x} salon={salon} today={data.today} refresh={refresh}/><div className="vas-host-access"><span>{x.account?(x.account.active&&x.active!==false?'Вход разрешён':'Вход отключён')+' · '+x.account.email:'Вход мастера не настроен'}</span><div className="vas-host-card-buttons"><button type="button" className="outline" aria-label={'Доступ мастера: '+x.name} onClick={()=>setAccess(x)}>Доступ мастера</button>{x.account&&x.accountId&&<DeleteAction type="masterAccount" name={x.name} onClick={()=>deletion('masterAccount',x)}/>}</div></div></>}
        </div><div className="vas-host-card-buttons">{tab==='clients'?x.active!==false&&available&&<button type="button" className="outline" aria-label={'Записать клиента: '+x.name} onClick={()=>startBooking(x.id)}>Записать</button>:<><Tool name="edit" label={'Изменить '+x.name} onClick={()=>setEditor({type:tab,record:x})}/><DeleteAction type={tab} name={x.name} onClick={()=>deletion(tab,x)}/></>}</div></article>)}</div>}
    </>}
    </div>
    {editor&&<Editor type={editor.type} record={editor.record} data={scoped} close={()=>setEditor(null)} done={d=>saved(d)}/>}
    {access&&<MasterAccess record={{...access,salonName:salon.name}} close={()=>setAccess(null)} done={d=>saved(d,'Доступ мастера сохранён.')}/>}
    {remove&&<DeleteConfirm type={remove.type} name={remove.name} detail={remove.detail} close={()=>setRemove(null)} onConfirm={archive}/>}
    {booking&&<HostBooking data={scoped} clients={bookable} clientId={booking.client} old={booking.old} close={()=>setBooking(null)} done={(d,m)=>{setTab('visits');saved(d,m)}}/>}
  </main>
}
