const timesToMin=s=>{const [h,m]=s.split(':').map(Number);return h*60+m}
const sections={salon:'Салоны и филиалы',host:'Хосты',employee:'Сотрудники',client:'Клиенты',master:'Мастера',masterAccess:'Мастера',service:'Услуги',visits:'Записи',ratings:'Оценки'}
const labels={salon:'салон',host:'хоста',employee:'сотрудника',client:'клиента',master:'мастера',service:'услугу'}
function Editor({type,record:r,data,close,done}){
  const [busy,wait]=useState(false),[error,warn]=useState(''),[rates,assign]=useState(r.rates||{})
  const person=['client','employee','host'].includes(type),master=type==='master'
  const [shifts,setShifts]=useState(()=>master?uiWeek(r,data.salon):[])
  const editRate=(id,k,v)=>assign({...rates,[id]:{...rates[id],[k]:v===''?'':Number(v)}})
  async function submit(e){
    e.preventDefault();wait(true);warn('')
    const fd=new FormData(e.target)
    const b={...(data.user?.role==='host'?{slug:data.salon.id}:{}),id:r.id,...Object.fromEntries(fd),active:fd.has('active')}
    if(person)b.role=type
    if(type==='salon'){
      if(Boolean(b.open)!==Boolean(b.close)){warn('Укажите оба времени или оставьте оба поля пустыми.');wait(false);return}
      const open=b.open?timesToMin(b.open):null,closeAt=b.close?timesToMin(b.close):null
      if(open!==null&&open>=closeAt){warn('Закрытие должно быть позже открытия.');wait(false);return}
      if(open===(r.hasHours?r.open:null)&&closeAt===(r.hasHours?r.close:null)){delete b.open;delete b.close}
      else {b.open=open;b.close=closeAt}
      for(const field of ['phone','logoUrl','bannerUrl']){
        if(!fd.has(field)){delete b[field];continue}
        const value=String(fd.get(field)||'').trim()
        if(value===(r[field]||'')||(!r.id&&!value)){delete b[field];continue}
        if(value&&field!=='phone'&&!branchMedia(value)){warn('Для изображения нужна HTTPS-ссылка без логина и пароля или путь к файлу /имя.webp.');wait(false);return}
        b[field]=value||null
      }
    }
    if(master){
      const invalid=shifts.find(row=>row.work&&(!validSpan(row)||(data.salon.hasHours&&(row.start<data.salon.open||row.end>data.salon.close))))
      if(invalid){warn(vasDayLabels[invalid.weekday]+': укажите начало раньше окончания, в пределах часов салона.');wait(false);return}
      b.shifts=shifts;b.rates=rates
    }
    try{done(await request(person?'account':type,b));close()}catch(ex){warn(ex.message);wait(false)}
  }
  return <Modal title={(r.id?'Изменить ':'Добавить ')+labels[type]} close={close} wide={master}>
    <form className="form" onSubmit={submit}>
      <label>{person||master?'Имя и фамилия':'Название'}<input name="name" required maxLength={type==='salon'?45:60} defaultValue={r.name}/></label>
      {person&&<>
        <label>Электронная почта<input type="email" name="email" required defaultValue={r.email}/></label>
        <label>Телефон<input type="tel" name="phone" defaultValue={r.phone}/></label>
        {(type==='host'||type==='employee')&&<label>Салон<select name="salon" required defaultValue={r.salon}>{data.salons.map(s=><option key={s.id} value={s.id}>{s.name} · {s.address}</option>)}</select></label>}
        {type==='host'&&<small>Хост управляет только выбранным салоном. Пароль передайте лично.</small>}
        <Pass required={!r.id}/>
      </>}
      {type==='salon'&&<>
        <label>Адрес<input name="address" required maxLength="120" defaultValue={r.address}/></label>
        {!r.id&&<label>Код для ссылки<input name="code" placeholder="studio-2" required pattern="[a-z0-9][a-z0-9\-]+" maxLength="50"/></label>}
        <div className="columns"><label>Открытие<input name="open" type="time" defaultValue={r.hasHours?clock(r.open):''}/></label>
        <label>Закрытие<input name="close" type="time" defaultValue={r.hasHours?clock(r.close):''}/></label></div>
        <label>Телефон филиала<input name="phone" type="tel" maxLength={26} defaultValue={r.phone||''}/></label>
        <label>Логотип салона<input name="logoUrl" inputMode="url" spellCheck={false} maxLength={2048} defaultValue={r.logoUrl||''} disabled={data.user?.role!=='admin'&&!r.canEditLogo}/></label>
        {data.user?.role!=='admin'&&!r.canEditLogo&&<small>Логотип общий для нескольких филиалов. Его меняет администратор сервиса.</small>}
        <label>Фон записи<input name="bannerUrl" inputMode="url" spellCheck={false} maxLength={2048} defaultValue={r.bannerUrl||''}/></label>
        <small>Для изображений укажите HTTPS-ссылку или путь к файлу сайта, например /atelier.webp.</small>
      </>}
      {type==='service'&&<>
        <label>Категория<input list="categories" name="category" required defaultValue={r.category} maxLength="30"/><datalist id="categories">{unique([...categories,...data.services.map(s=>s.category)]).map(c=><option key={c} value={c}/>)}</datalist></label>
        <small>Чтобы открыть запись, назначьте услугу и укажите цену в карточке мастера.</small>
      </>}
      {master&&<>
        <label>Специализация<input name="job" required maxLength="60" defaultValue={r.job}/></label>
        <WeekEditor rows={shifts} onChange={setShifts} salon={data.salon}/>
        <fieldset className="vas-staff-fields"><legend>Служебные сведения</legend>
          <p>Необязательно. Эти данные не видны клиентам.</p>
          <div className="columns"><label>Дата начала работы<input name="employmentStart" type="date" defaultValue={r.employmentStart||''}/></label>
          <label>Служебный телефон<input name="contactPhone" type="tel" maxLength="26" placeholder="+7 900 000-00-00" defaultValue={r.contactPhone||''}/></label></div>
        </fieldset>
        <div><div className="tariff captions"><span>Услуга</span><span>Цена, ₽</span><span>Минуты</span></div>
        {!data.services.length&&<p>Сначала добавьте услуги в каталог.</p>}
        {data.services.map(s=>{
          const rate=rates[s.id]
          return <div key={s.id} className="tariff">
          <label className="checkbox"><input type="checkbox" checked={!!rate} onChange={()=>{const copy={...rates};if(rate)delete copy[s.id];else copy[s.id]={price:'',min:''};assign(copy)}}/>{s.name}{!s.active?' (скрыта)':''}</label>
          {rate&&<><input aria-label={s.name+' цена'} type="number" min="0" max="1000000" step="0.01" required value={rate.price} onChange={e=>editRate(s.id,'price',e.target.value)}/>
          <input aria-label={s.name+' минуты'} type="number" min="5" max="720" required value={rate.min} onChange={e=>editRate(s.id,'min',e.target.value)}/></>}
        </div>})}</div>
      </>}
      {type!=='salon'&&<label className="checkbox"><input type="checkbox" name="active" defaultChecked={r.active!==false}/>{person?'Разрешить вход':'Доступно для записи'}</label>}
      {error&&<div role="alert">{error}</div>}
      <button className="primary" disabled={busy}>Сохранить</button>
    </form>
  </Modal>
}
function MasterAccess({record,close,done}){
  const [busy,wait]=useState(false),[error,warn]=useState('')
  const existing=record.account
  async function submit(e){
    e.preventDefault()
    if(busy)return
    const fd=new FormData(e.target)
    warn('');wait(true)
    try{
      const data=await request('masterAccount',{...(record.salon?{slug:record.salon}:{}),master:record.id,createOnly:!existing,expectedAccountId:existing?record.accountId:undefined,email:fd.get('email'),password:fd.get('password')||'',active:fd.has('active')})
      done(data);close()
    }catch(ex){warn(ex.message);wait(false)}
  }
  return <Modal title="Доступ мастера" close={()=>!busy&&close()}>
    <p><strong>{record.name}</strong><br/>{record.salonName}</p>
    <p>{existing?'Изменяйте данные, только если это необходимо: после сохранения мастеру нужно снова войти.':'Укажите почту и задайте пароль. Мастер сможет войти в VAS со страницы записи салона. Письмо не отправляется.'}</p>
    {record.active===false&&<p className="notice">Профиль мастера отключён. Вход недоступен, пока салон не включит профиль.</p>}
    <form className="form" onSubmit={submit}>
      <label>Электронная почта мастера<input type="email" name="email" required maxLength={160} autoComplete="off" defaultValue={existing?.email} placeholder="master@example.invalid"/></label>
      <Pass required={!existing}/>
      <label className="checkbox"><input type="checkbox" name="active" defaultChecked={existing?.active!==false}/>Разрешить вход в кабинет мастера</label>
      {error&&<div role="alert">{error}</div>}
      <button className="primary" type="submit" disabled={busy}>{busy?'Сохраняем…':existing?'Сохранить доступ':'Создать доступ'}</button>
    </form>
  </Modal>
}
function Management({data,refresh,logout}){
  const admin=data.user.role==='admin', RowActions=admin?'div':React.Fragment
  const types=admin?['salon','employee','masterAccess','client','ratings']:['master','service','visits','ratings']
  const [type,tab]=useState(types[0]),[edit,show]=useState(null),[notice,say]=useState(''),[q,search]=useState('')
  const [access,setAccess]=useState(null),[deleting,setDeleting]=useState(null)
  const archiveType=type==='masterAccess'?'masterAccount':type
  const canArchive=x=>admin&&(['salon','host','employee','client'].includes(type)||type==='masterAccess'&&x.account&&x.accountId)
  function prepareArchive(x){
    if(!canArchive(x))return
    say('');setDeleting({type:archiveType,id:type==='masterAccess'?x.accountId:x.id,name:x.name,
      detail:type==='masterAccess'?x.account.email:type==='salon'?x.address:x.email})
  }
  async function archiveSelected(){
    if(!admin||!deleting)throw Error('Недостаточно прав')
    const result=await request('archive',{type:deleting.type,id:deleting.id,confirm:true})
    refresh(result)
    const messages={host:'Доступ хоста удалён',salon:'Салон удалён из активного списка',employee:'Сотрудник удалён из активного списка',client:'Клиент удалён из активного списка',masterAccount:'Вход мастера удалён. Профиль сохранён'}
    say(messages[deleting.type]+': '+deleting.name)
  }
  const entries=({salon:data.salons,master:data.masters,service:data.services,masterAccess:data.masterAccounts||[]})[type]||data.users?.filter(u=>u.role===type)||[]
  const found=entries.filter(x=>[x.name,x.email,x.account?.email,x.phone,x.address,x.job,x.category,['masterAccess','host','employee'].includes(type)&&byId(data.salons,x.salon)?.name].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
  function description(x){
    if(type==='salon')return [x.address,branchHours(x),x.phone].filter(Boolean).join(' · ')
    if(type==='masterAccess')return 'Салон: '+(byId(data.salons,x.salon)?.name||x.salon)
    if(type==='master')return x.job+' · Рабочих дней: '+uiWeek(x,data.salon).filter(d=>d.work).length+' из 7 · Услуг: '+Object.keys(x.rates).length
    if(type==='service')return x.category+' · Мастеров: '+data.masters.filter(m=>m.rates[x.id]&&m.active).length
    return [x.email,x.phone,byId(data.salons,x.salon)?.name].filter(Boolean).join(' · ')
  }
  async function copyLink(id){
    const url=location.origin+'/s/'+id
    try{await navigator.clipboard.writeText(url);say('Ссылка скопирована · '+url)}catch{say(url)}
  }
  return <main className="dashboard">
    <header><div className="wordmark"><Mark/>{admin?'VAS':data.salon.name}</div>
      <div className="identity"><span>{data.user.name}<small>{fullName[data.user.role]}</small></span><Tool name="exit" label="Выйти" onClick={logout}/></div>
    </header>
    <div className="dashBody">
      <Tabs list={types.map(t=>sections[t])} value={sections[type]} select={str=>{search('');say('');tab(types.find(t=>sections[t]===str))}}/>
      {type==='ratings'?<ManagedRatings data={data} refresh={refresh}/>:type==='visits'?<History data={data} refresh={refresh} staff/>:<>
        <div className="tools"><div className="finder"><Icon name="search"/><input type="search" placeholder="Поиск" aria-label="Поиск" value={q} onChange={e=>search(e.target.value)}/></div>{type!=='masterAccess'&&<button className="primary" onClick={()=>show({})}><Icon name="plus" size={18}/>Добавить {labels[type]}</button>}</div>
        {notice&&<p className="notice" role="status">{notice}</p>}
        {!found.length&&<Empty>{q?'Ничего не найдено':'Список пока пуст'}</Empty>}
        {found.map(x=><div className="row" key={x.id}>
          <div className="grow"><strong>{x.name}</strong>{x.active===false&&<small>Отключено</small>}<small>{description(x)}</small>{type==='salon'&&<small>/s/{x.id}</small>}
            {(type==='master'||type==='client')&&<RatingBadge label={type==='client'?'Рейтинг клиента':'Рейтинг специалиста'} rating={x.rating} details/>}
            {(type==='master'||type==='masterAccess')&&<MasterPrivateDetails record={x}/>}
            {(type==='master'||type==='masterAccess'&&x.salon===data.salon?.id)&&<OvertimeControl master={type==='master'?x:byId(data.masters,x.id)} salon={data.salon} today={data.today} refresh={refresh}/>}
            {(type==='master'||type==='masterAccess')&&<div className="vas-access-strip">
              <small>{!x.account?'Личный кабинет ещё не настроен':(x.active!==false&&x.account.active?'Вход разрешён':'Вход отключён')+' · '+x.account.email}</small>
              <button type="button" className="outline" aria-label={'Доступ мастера: '+x.name} onClick={()=>{say('');setAccess({...x,salonName:admin?byId(data.salons,x.salon)?.name:data.salon?.name})}}>Доступ мастера</button>
            </div>}
          </div>
          <RowActions {...(admin?{className:"vas-admin-row-actions"}:{})}>
          {type==='salon'&&<Tool name="copy" label="Скопировать ссылку для записи" onClick={()=>copyLink(x.id)}/>}
          {type!=='masterAccess'&&<Tool name="edit" label={'Изменить '+x.name} onClick={()=>show(x)}/>}
          {canArchive(x)&&<DeleteAction type={archiveType} name={x.name} onClick={()=>prepareArchive(x)}/>}
          </RowActions>
        </div>)}
      </>}
      {admin&&deleting&&<DeleteConfirm type={deleting.type} name={deleting.name} detail={deleting.detail} close={()=>setDeleting(null)} onConfirm={archiveSelected}/>}
      {access&&<MasterAccess record={access} close={()=>setAccess(null)} done={d=>{refresh(d);say('Доступ мастера сохранён')}}/>}
      {edit&&<Editor type={type} record={edit} data={data} close={()=>show(null)} done={d=>{refresh(d);search('');say('Изменения сохранены')}}/>}
    </div>
  </main>
}
