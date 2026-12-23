function CustomerRating({user}){
  return <details className="vasOwnRating"><summary>Мой рейтинг {user?.rating?.count>0?'· '+user.rating.average.toLocaleString('ru-RU',{maximumFractionDigits:1})+' из 5':'· Нет оценок'}</summary>
    <RatingBadge label="Оценки от специалистов" rating={user?.rating} details/>
  </details>
}
function App(){
  const [data,setData]=useState(null),[error,warn]=useState(''),[busy,wait]=useState(false)
  const [step,go]=useState(1),[cat,setCat]=useState('Волосы'),[items,setItems]=useState([])
  const [day,setDay]=useState(''),[start,setStart]=useState(null),[slots,setSlots]=useState({})
  const [auth,show]=useState(null),[after,setAfter]=useState(false),[old,transfer]=useState(null)
  const [success,confirm]=useState(null),[priority,setPriority]=useState([])
  const [mode,setMode]=useState('solo'),[groupEdit,setGroupEdit]=useState(null)
  const [familyDraft,setFamilyDraft]=useState(null),[activationMessage,tell]=useState('')
  const activation=route.query.get('activation'),recoverDraft=useRef(false)
  const recoveryText='Ссылка больше не действует. Войдите по паролю: если почта ещё не подтверждена, вы сможете запросить новое письмо.'
  function forgetActivationQuery(){
    if(!window.history?.replaceState)return
    const here=new URL(location.href)
    here.searchParams.delete('activation')
    window.history.replaceState(window.history.state,'',here.pathname+here.search+here.hash)
  }
  async function restoreDraft(d,draft){
    if(!draft||!d.salon||d.user?.role!=='client')return false
    if(draft.mode!=='solo'){
      setFamilyDraft(draft);setMode(draft.mode)
      return true
    }
    const selected=draft.members.map(x=>{
      const rate=byId(d.masters,x.master)?.rates[x.service]
      return byId(d.services,x.service)&&rate?{...x,...rate}:null
    })
    if(selected.some(x=>!x)){
      warn('Каталог обновился. Пожалуйста, выберите услуги и мастеров заново.')
      return true
    }
    setItems(selected);setCat(byId(d.services,selected[0].service).category)
    if(draft.step<3){go(draft.step);return true}
    wait(true)
    try{
      const latest=await request('slots',{slug:d.salon.id,items:selected})
      const dates=Object.keys(latest.slots)
      const sameTime=draft.start!==null&&latest.slots[draft.day]?.includes(draft.start)
      const nextDay=latest.slots[draft.day]?.length?draft.day:dates.find(k=>latest.slots[k].length)||dates[0]||''
      setSlots(latest.slots);setPriority(latest.prioritySlots||[]);setDay(nextDay);setStart(sameTime?draft.start:null)
      go(sameTime?4:3)
      if(!sameTime&&draft.start!==null)warn('Выбранное время больше недоступно. Выберите другое свободное время.')
    }catch(e){go(2);fail(e)}
    finally{wait(false)}
    return true
  }
  function rememberDraft(){
    if(!old&&data?.salon&&!recoverDraft.current)saveActivationDraft(data.salon.id,{mode:'solo',step,day,start,members:items})
  }
  function fail(e){warn(e.message==='Failed to fetch'?'Нет связи с сервером. Попробуйте ещё раз.':e.message)}
  const historyLink=route.query.get('view')==='history'
  useEffect(()=>{request('state').then(async d=>{
    setData(d)
    if(activation==='success'||activation==='invalid'){
      forgetActivationQuery()
      if(activation==='success'&&d.user){
        tell('Почта подтверждена. Можно продолжить запись.')
        await restoreDraft(d,popActivationDraft(d.salon?.id))
      }else if(d.user){
        tell('Ссылка больше не действует. Вы уже вошли и можете продолжить запись.')
      }else{
        recoverDraft.current=true
        tell(activation==='invalid'?recoveryText:'Почта подтверждена. Войдите по паролю, чтобы продолжить запись.')
        login(false)
      }
      return
    }
    if(historyLink){
      if(d.user?.role==='client')go(6)
      else if(!d.user)login(false)
    }else {
      applyChoice(d,route,setItems,setCat)
      if(!d.user&&d.salon&&route.query.get('auth')==='register')show('register')
    }
  }).catch(fail)},[])
  useEffect(()=>{document.title=route.adminEntry?'Администратор сервиса · VAS':'VAS · '+(data?.salon?.name||'Салон')+' · Онлайн-запись'},[data?.salon])
  function move(n){warn('');go(n)}
  function reset(n=1){tell('');setFamilyDraft(null);setMode('solo');setGroupEdit(null);setPriority([]);move(n);setItems([]);setDay('');setStart(null);transfer(null);confirm(null);setCat('Волосы')}
  function login(required){show('login');setAfter(required)}
  async function logged(d){
    setData(d);show(null)
    if(recoverDraft.current){
      recoverDraft.current=false;tell('')
      if(await restoreDraft(d,popActivationDraft(d.salon?.id)))return
    }
    if(d.user.role!=='client')reset()
    else if(!old&&items.some(x=>{
      const rate=byId(d.masters,x.master)?.rates[x.service]
      return !byId(d.services,x.service)||!rate||rate.min!==x.min||rate.price!==x.price
    })){
      reset()
      warn('Каталог обновился. Пожалуйста, выберите услуги заново.')
    }
    else if(after&&!old)await restoreDraft(d,{mode:'solo',step:3,members:items,day,start})
    else if(after)move(4)
    else if(historyLink)move(6)
  }
  async function logout(){
    try{setData(await request('logout'));popActivationDraft(data.salon?.id);reset()}catch(e){fail(e)}
  }
  async function list(){
    try{
      const latest=await request('state')
      setData(latest);reset(latest.user?6:1)
      if(!latest.user)login(false)
    }catch(e){fail(e)}
  }
  async function repeatVisit(v){
    if(busy)return
    wait(true);warn('')
    try{
      const latest=await request('state',{slug:v.salon})
      if(!latest.user||latest.user.role!=='client'||latest.user.id!==data.user.id)throw Error('Сеанс изменился. Обновите страницу и войдите снова.')
      if(!latest.salon||latest.salon.id!==v.salon)throw Error('Запись в этот филиал больше недоступна.')
      const source=byId(latest.visits,v.id)
      if(!source||source.salon!==v.salon)throw Error('Запись недоступна. Обновите историю.')
      const group=source.group
      const rows=group?latest.visits.filter(x=>x.group?.id===group.id).sort((a,b)=>a.group.index-b.group.index):[source]
      if(group&&rows.length!==group.count)throw Error('Не удалось восстановить состав группы. Создайте новую запись.')
      const selected=rows.flatMap(row=>row.items).map(({service,master,who,name},i)=>{
        const current=byId(latest.services,service),person=byId(latest.masters,master)
        const rate=person?.rates?.[service]
        if(!current||!rate||person.active===false||group?.mode==='child'&&!!current.childEligible!==(i>0))
          throw Error('Нельзя повторить запись на «'+name+'» у мастера '+who+'. Выберите услугу и мастера в новой записи.')
        return {service,master,price:rate.price,min:rate.min}
      })
      if(!selected.length)throw Error('В этой записи нет доступных услуг.')
      // Keep the new booking independent. No visit ID or previous start time is submitted.
      if(group){
        reset(6);setData(latest)
        setFamilyDraft({mode:group.mode,together:group.together,step:2,day:'',start:null,
          members:selected.map(({service,master})=>({service,master}))})
        tell('Повторная запись для всей группы. Проверьте состав и выберите новое время.')
        setMode(group.mode)
      }else{
        const result=await request('slots',{slug:source.salon,items:selected})
        const dates=Object.keys(result.slots)
        reset(3);setData(latest);setItems(selected)
        setCat(byId(latest.services,selected[0].service).category)
        setSlots(result.slots);setPriority(result.prioritySlots||[])
        setDay(dates.find(d=>result.slots[d].length)||dates[0])
        tell('Повторная запись · '+unique(selected.map(x=>byId(latest.masters,x.master).name)).join(', '))
      }
    }catch(e){fail(e)}finally{wait(false)}
  }
  async function moveGroup(v){
    wait(true);warn('')
    try{
      const latest=await request('state',{slug:v.salon})
      const visits=(latest.visits||[]).filter(row=>row.group?.id===v.group.id).sort((a,b)=>a.group.index-b.group.index)
      if(!latest.salon||visits.length!==v.group.count||visits.some(x=>x.cancelled||!x.upcoming))throw Error('Эту группу больше нельзя перенести целиком.')
      setGroupEdit({catalog:latest,visits});setMode(v.group.mode)
    }catch(e){fail(e)}finally{wait(false)}
  }
  async function times(visit=null,notice=''){
    wait(true)
    try{
      const d=await request('slots',{items,id:visit?.id,slug:visit?.salon||data?.salon?.id||slug})
      const dates=Object.keys(d.slots)
      const nextDay=d.prioritySlots?.[0]?.day||dates.find(dy=>d.slots[dy].length)||dates[0]
      setPriority(d.prioritySlots||[])
      setDay(day&&d.slots[day]?.length?day:nextDay)
      setSlots(d.slots);setStart(null);transfer(visit)
      go(3);warn(notice)
    }catch(e){
      if(e.status===409&&!visit){const fresh=await request('state',{slug:data.salon.id});setData(fresh);reset()}
      fail(e)
    }finally{wait(false)}
  }
  if(!data)return <div className="loading">{error||'Загрузка…'}{error&&<button className="link" onClick={()=>location.reload()}>Повторить</button>}</div>
  const user=data.user
  if(route.adminEntry&&user?.role!=='admin')return <AdminPortal data={data} done={logged}/>
  if(user?.role==='host')return <HostWorkspace data={data} refresh={setData} logout={logout}/>
  if(user?.role==='master')return <MasterWorkspace data={data} refresh={setData} logout={logout}/>
  if(user?.role==='admin'||user?.role==='employee')return <Management data={data} refresh={setData} logout={logout}/>
  if(mode!=='solo'&&(groupEdit?.catalog.salon||data.salon))return <FamilyBooking key={mode+(groupEdit?.visits[0].group.id||'')} mode={mode} draft={familyDraft} message={activationMessage} changeMode={m=>{if(step===6)reset();setFamilyDraft(null);setMode(m)}} data={data} refresh={setData} existing={groupEdit} history={list} back={()=>{if(groupEdit||familyDraft&&step===6)list();else {setFamilyDraft(null);setMode('solo')}}}/>
  if(!data.salon&&!old)return <main className="dashboard">
    <header><div className="wordmark"><Mark/>VAS</div>
      {user?<button className="link" onClick={logout}>Выйти</button>:<button className="account" onClick={()=>login(false)}><Icon name="user" size={18}/>Войти</button>}
    </header>
    <div className="dashBody vas-closed-catalog">
      <h1>{user?'Мои записи':'Запись в этот салон недоступна'}</h1>
      {user?<><p className="hint">{user.name} · {user.email}</p><CustomerRating user={user}/><History data={data} refresh={setData} move={v=>times(v)} moveGroup={moveGroup} repeat={repeatVisit} loading={busy}/></>:<p>Проверьте ссылку для записи. Чтобы открыть личный кабинет или посмотреть свои визиты, войдите в VAS.</p>}
      {error&&<div role="alert">{error}</div>}
    </div>
    {auth&&<Auth mode={auth} set={show} close={()=>show(null)} done={logged} setup={data.setup} after={false} recovery={activationMessage}/>}
  </main>
  const salon=old?.location||data.salon
  const lines=old?.items||items.map(x=>({...x,who:byId(data.masters,x.master)?.name,name:byId(data.services,x.service)?.name}))
  const total=sum(lines,'price'),minutes=sum(lines,'min')
  const estimate=step===1&&items.some(x=>choices(byId(data.services,x.service),data.masters).some(m=>m.rates[x.service].price>x.price))
  async function book(){
    wait(true);warn('')
    try{
      const d=await request('book',{id:old?.id,slug:salon.id,items,day,start})
      popActivationDraft(salon.id);tell('');confirm(byId(d.visits,d.confirmed));setData(d);move(5)
    }catch(e){
      if(e.status===409)await times(old,e.message)
      else if(e.status===401){reset();setData(await request('state'));login(false);warn('Войдите снова и выберите услуги.')}
      else fail(e)
    }finally{wait(false)}
  }
  function next(){
    if(step===1)move(2)
    if(step===2)times()
    if(step===3)user?move(4):login(true)
    if(step===4)book()
  }
  function prev(){
    if(old&&step===3)reset(6)
    else move(step-1)
  }
  function update(v){tell('');setItems(v);setStart(null);setDay('');warn('')}
  const account=step!==6&&<button className="account" disabled={busy} onClick={()=>user?list():login(false)}><Icon name={user?'calendar':'user'} size={18}/>{user?'Мои записи':'Войти'}</button>
  const nav=step<=4
  return <main className="booking">
    <Brand salon={salon} account={account}/>
    <div className="panel">
      <div className="top">
        {nav?<div className="progress">
          {step>1&&<Tool name="back" label="Назад" onClick={prev} disabled={busy}/>}
          <span>{old?'Перенос':'Шаг'} {old?step-2:step} из {old?2:4}</span>
          <div className="dashes">{Array.from({length:old?2:4},(_,i)=><i key={i} className={i<(old?step-2:step)?'ink':''}/>)}</div>
        </div>:<button className="link" disabled={busy} onClick={()=>reset()}>Новая запись</button>}
        {step===6?<button className="account logout" disabled={busy} onClick={logout}><Icon name="exit" size={18}/>Выйти</button>:account}
      </div>
      {activationMessage&&!auth&&<p className="vas-activation-message" role="status">{activationMessage}</p>}
      {step===1&&<FamilyModes mode="solo" onChange={setMode}/>}
      {step===1&&<Services data={data} items={items} update={update} cat={cat} setCat={setCat}/>}
      {step===2&&<Masters items={items} data={data} update={update}/>}
      {step===3&&<Times {...{slots,day,setDay,start,setStart,priority}}/>}
      {step===4&&<><h1>{old?'Проверьте перенос':'Проверьте запись'}</h1>
        <div className="scroll review">
          <div className="highlight"><Icon name="calendar" size={23}/><b>{prettyDate(day)} · {clock(start)} – {clock(start+minutes)}</b></div>
          <Details items={lines} start={start}/>
          <p>{user?.name}<small>{user?.email}</small></p>
        </div></>}
      {step===5&&<div className="scroll success"><span className="tick"><Icon name="check" size={34}/></span><h1>{old?'Запись перенесена':'Вы записаны'}</h1><Visit v={success}/><BookingEmailReceipt queued={data.emailQueued}/><button className="primary" onClick={list}>Посмотреть мои записи</button></div>}
      {step===6&&<><h1>Мои записи</h1><p className="hint">{user?.name} · {user?.email}</p>
        <CustomerRating user={user}/>
        <History data={data} refresh={setData} move={v=>times(v)} moveGroup={moveGroup} repeat={repeatVisit} loading={busy}/></>}
      {error&&<div role="alert">{error}</div>}
      {nav&&<footer>
        <div className="totals"><div><b>{estimate?'от ':''}{cost(total)}</b><span/><Icon name="clock" size={16}/>{duration(minutes)}</div>
          {items.length>0&&step===1&&<small>Выбрано услуг: {items.length}</small>}
        </div>
        <button className="primary" disabled={busy||(!lines.length)||(step===3&&start===null)} onClick={next}>
          {busy?'Подождите…':step===4?(old?'Подтвердить перенос':'Подтвердить запись'):step===2?'Выбрать время':'Продолжить'}
        </button>
      </footer>}
    </div>
    {auth&&<Auth mode={auth} set={show} close={()=>show(null)} done={logged} setup={data.setup} after={after} onPending={rememberDraft} recovery={recoverDraft.current?activationMessage:''}/>}
  </main>
}
ReactDOM.createRoot(document.getElementById('root')).render(route.showcase&&!route.query.has('activation')?React.createElement(SalonPage,{key:route.slug,route,request,Icon,Mark,Modal,RatingBadge,Auth}):React.createElement(App,null))
