const vasMasterTabs=['Предстоящие','История','Мои клиенты','Портфолио']
function vasMasterStatus(v,today){
  if(v.cancelled)return [v.status||'Отменено','quiet']
  if(v.completed)return ['Визит завершён','done']
  if(v.myPartCompleted)return ['Ваши услуги завершены','done']
  if(v.canComplete)return ['Нужно подтвердить','pending']
  if(v.day===today?.date&&v.items.some(x=>x.from<=today.minute&&x.to>today.minute))return ['Идёт приём','active']
  if(v.day===today?.date&&v.end<=today.minute||today?.date&&v.day<today.date)return ['Ожидает окончания визита','quiet']
  return [v.status||'Запланировано','quiet']
}
function vasMasterUpcoming(v,today){
  if(v.cancelled||v.completed||v.myPartCompleted||v.canComplete)return false
  return !today?.date?!!v.upcoming:v.day>today.date||v.day===today.date&&v.end>today.minute
}
function VasMasterVisit({v,master,today,onFinish,onReview,onCancel}){
  const [status,tone]=vasMasterStatus(v,today),review=v.reviewTargets?.find(r=>r.master===master)
  const rows=v.items.slice().sort((a,b)=>a.from-b.from)
  return <article className="vas-master-visit">
    <div className="vas-master-visit__body"><div className="vas-master-visit__heading"><h3>{v.clientName||'Клиент'}</h3><span className={'vas-master-status vas-master-status--'+tone}>{status}</span></div>
      <FamilyVisitNote v={v}/><div className="vas-master-services">{rows.map((x,i)=><div key={i}><span className="vas-master-time">{clock(x.from)}–{clock(x.to)}</span><span>{x.name}</span></div>)}</div>
      <div className="vas-master-visit__foot"><span>{duration(v.ownMinutes??rows.reduce((n,x)=>n+x.to-x.from,0))} · {cost(v.total)}</span>
        {v.canCancel&&<button type="button" className="outline vas-cancel-master" onClick={()=>onCancel(v)}>Отменить запись</button>}
        {!v.cancelled&&v.canComplete&&!v.myPartCompleted&&<button type="button" className="outline" onClick={()=>onFinish(v)}>Завершить свои услуги</button>}
        {!v.cancelled&&v.completed&&review?.canReview&&<button type="button" className="outline" onClick={()=>onReview(v)}>Оценить клиента</button>}
        {!v.cancelled&&v.completed&&review?.reviewed&&<span className="vas-master-reviewed"><Icon name="check" size={15}/>Оценка оставлена</span>}
      </div>
      {!v.cancelled&&v.myPartCompleted&&!v.completed&&<p className="vas-master-note">Оценить клиента можно после завершения всего визита.</p>}
    </div>
  </article>
}
function MasterWorkspace({data,refresh,logout}){
  const [tab,setTab]=useState(vasMasterTabs[0]),[term,search]=useState(''),[finish,setFinish]=useState(null),[review,setReview]=useState(null)
  const [cancel,setCancel]=useState(null)
  const [updating,setUpdating]=useState(false),[busy,wait]=useState(false),[error,warn]=useState(''),[notice,say]=useState(''),lock=useRef(false)
  const m=data.masterProfile,today=data.today
  if(!m)return <main className="loading"><h1>Кабинет мастера</h1><p>Профиль мастера недоступен. Обратитесь к хосту салона.</p><button className="outline" onClick={logout}>Выйти</button></main>
  const visits=(data.visits||[]).map(v=>({...v,items:(v.items||[]).filter(x=>x.master===m.id)})).filter(v=>v.items.length).sort((a,b)=>a.day.localeCompare(b.day)||a.start-b.start)
  const next=visits.filter(v=>vasMasterUpcoming(v,today)),past=visits.filter(v=>!vasMasterUpcoming(v,today)).reverse()
  const pending=past.filter(v=>v.canComplete&&!v.cancelled&&!v.myPartCompleted&&!v.completed).length
  const uniqueClients=new Map()
  for(const v of visits){
    const group=uniqueClients.get(v.client)||{id:v.client,name:v.clientName||'Клиент',rating:v.clientRating,count:0,next:null,last:null}
    group.count++;group.last=v;group.rating=v.clientRating||group.rating
    if(!group.next&&vasMasterUpcoming(v,today))group.next=v
    uniqueClients.set(v.client,group)
  }
  const clients=[...uniqueClients.values()].sort((a,b)=>a.name.localeCompare(b.name,'ru')).filter(c=>c.name.toLocaleLowerCase('ru').includes(term.trim().toLocaleLowerCase('ru')))
  const list=tab===vasMasterTabs[0]?next:past,groups=[]
  for(const v of list){if(groups.at(-1)?.day!==v.day)groups.push({day:v.day,entries:[]});groups.at(-1).entries.push(v)}
  const dateLabel=d=>d===today?.date?'Сегодня, '+prettyDate(d,{day:'numeric',month:'long'}):prettyDate(d,{weekday:'long',day:'numeric',month:'long',year:'numeric'})
  function selectTab(t){setTab(t);search('');say('');warn('')}
  async function syncSchedule(){
    if(updating||lock.current)return
    setUpdating(true);warn('');say('')
    try{refresh(await request('state'));say('Расписание обновлено.')}
    catch(e){warn(e.message||'Не удалось обновить расписание. Попробуйте ещё раз.')}
    finally{setUpdating(false)}
  }
  async function cancelVisit(){
    if(!cancel||lock.current)return
    lock.current=true;wait(true);warn('')
    try{
      const latest=await request('cancel',{id:cancel.id})
      refresh(latest);setCancel(null);setTab(vasMasterTabs[1]);say('Запись отменена. Всё время визита освобождено.')
    }catch(e){warn(e.message||'Не удалось отменить запись. Попробуйте ещё раз.')}
    finally{lock.current=false;wait(false)}
  }
  async function completeVisit(){
    if(!finish||lock.current)return
    lock.current=true;wait(true);warn('')
    try{const response=await request('complete',{id:finish.id});refresh(response);say(response.visits.find(v=>v.id===finish.id)?.completed?'Визит завершён. Теперь можно оценить клиента.':'Ваши услуги завершены. Оценка станет доступна, когда завершится весь визит.');setFinish(null)}
    catch(e){warn(e.message||'Не удалось подтвердить услуги. Попробуйте ещё раз.')}
    finally{lock.current=false;wait(false)}
  }
  async function saveReview(scores){refresh(await request('review',{id:review.id,master:m.id,...scores}));say('Оценка клиента сохранена.')}
  return <main className="dashboard vas-master-desk">
    <header className="vas-master-header"><div className="wordmark"><Mark/>VAS</div><div className="vas-master-header__right"><span>{data.salon?.name||'Салон красоты'}</span><button className="outline" type="button" onClick={logout}><Icon name="exit" size={16}/>Выйти</button></div></header>
    <div className="vas-master-content"><div className="vas-master-intro"><div><div className="vas-master-kicker">Рабочее пространство</div><h1>Кабинет мастера</h1></div></div>
      <section className="vas-master-profile" aria-label="Мой профиль"><div className="vas-master-profile__identity"><span aria-hidden="true" className="vas-master-monogram">{m.name.split(/\s+/).filter(Boolean).slice(0,2).map(s=>s[0]).join('')}</span><div><h2>{m.name}</h2><p>{m.job||'Специалист салона'}</p><MasterPrivateDetails record={m}/></div></div>
        <div><MasterWeekView master={m} salon={data.salon}/><OvertimeControl master={m} salon={data.salon} today={today} refresh={refresh}/></div>
        <div className="vas-master-profile__rating"><span className="vas-master-label">Рейтинг от клиентов</span><RatingBadge rating={m.rating} details/></div>
      </section>
      <section className="vas-master-agenda" aria-labelledby="vas-master-schedule"><div className="vas-master-agenda__heading"><h2 id="vas-master-schedule">{tab===vasMasterTabs[3]?'Моё портфолио':'Мои записи'}</h2>{tab!==vasMasterTabs[3]&&<div className="vas-master-agenda__tools"><span className="vas-master-total">Предстоящих: <b>{next.length}</b></span><button type="button" className="vas-master-sync" disabled={updating} onClick={syncSchedule} aria-label="Обновить расписание" title="Обновить расписание"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round"><path d="M4 10a8 8 0 0 1 13.4-4L20 8.5M20 3.5v5h-5M20 14a8 8 0 0 1-13.4 4L4 15.5m0 5v-5h5"/></svg></button></div>}</div>
        <nav className="vas-master-nav" aria-label="Разделы кабинета">{vasMasterTabs.map(t=><button type="button" key={t} aria-pressed={t===tab} onClick={()=>selectTab(t)}>{t}</button>)}</nav>
        {pending>0&&tab===vasMasterTabs[0]&&<button type="button" className="vas-master-reminder" onClick={()=>selectTab(vasMasterTabs[1])}><Icon name="clock" size={17}/><span>Требуют завершения: {pending}</span><Icon name="next" size={16}/></button>}
        {notice&&<p role="status" className="notice">{notice}</p>}{error&&!finish&&!cancel&&<div role="alert">{error}</div>}
        {tab===vasMasterTabs[3]?<MasterPortfolio key={m.id} master={m} branch={m.salon||data.salon?.id} own/>:tab===vasMasterTabs[2]?<div className="vas-master-clients">
          {uniqueClients.size>0&&<label className="vas-master-search"><Icon name="search" size={17}/><input aria-label="Поиск клиента по имени" type="search" value={term} onChange={e=>search(e.target.value)} placeholder="Поиск по имени клиента"/></label>}
          {clients.length===0?<div className="vas-master-empty"><Icon name="user" size={23}/><b>{term?'Клиент не найден':'Пока нет клиентов'}</b><span>{term?'Попробуйте другое имя.':'Здесь появятся клиенты из ваших записей.'}</span></div>:clients.map(c=><article key={c.id} className="vas-master-person"><h3>{c.name}</h3><span>Записей к вам: {c.count}</span><p>{c.next?'Ближайшая запись: ':'Последняя запись: '}{prettyDate((c.next||c.last).day,{day:'numeric',month:'long',year:'numeric'})} · {clock((c.next||c.last).start)}</p><RatingBadge rating={c.rating} label="По вашим оценкам" details/></article>)}
        </div>:<div className="vas-master-days">
          {!groups.length&&<div className="vas-master-empty"><Icon name="calendar" size={23}/><b>{tab===vasMasterTabs[0]?'Нет предстоящих записей':'История пока пуста'}</b><span>{tab===vasMasterTabs[0]?'Здесь появятся назначенные вам визиты.':'Здесь будут завершённые и отменённые записи.'}</span></div>}
          {groups.map(g=><section className="vas-master-day" key={g.day}><h3 className="vas-master-date">{dateLabel(g.day)}</h3>{g.entries.map(v=><VasMasterVisit key={v.id} v={v} today={today} master={m.id} onCancel={v=>{if(!updating){warn('');say('');setCancel(v)}}} onFinish={v=>{if(!updating){warn('');say('');setFinish(v)}}} onReview={v=>{if(!updating){say('');setReview(v)}}}/>)}</section>)}
        </div>}
      </section>
    </div>
    {cancel&&<Modal title="Отменить запись?" close={()=>{if(!lock.current){warn('');setCancel(null)}}}>
      <p><strong>{cancel.clientName||'Клиент'}</strong> · {prettyDate(cancel.day)}<br/>Ваши услуги: {cancel.items.map(x=>clock(x.from)+' '+x.name).join('; ')}</p>
      {cancel.items.length>1||cancel.hasOtherMasters?<p className="vas-cancel-notice"><strong>Будет отменён весь визит.</strong> {cancel.hasOtherMasters?'Отменятся и услуги других мастеров.':'Отменятся все услуги этой записи.'} Клиенту потребуется записаться заново.</p>:<p>Время освободится для новой записи. Отменённый визит сохранится в истории.</p>}
      {error&&<div role="alert">{error}</div>}
      <div className="vas-master-modal-actions"><button type="button" className="outline" disabled={busy} onClick={()=>{warn('');setCancel(null)}}>Оставить запись</button>
        <button type="button" className="primary vas-master-confirm-cancel" disabled={busy} onClick={cancelVisit}>{busy?'Отменяем…':'Да, отменить'}</button></div>
    </Modal>}
    {finish&&<Modal title="Завершить свои услуги?" close={()=>{if(!lock.current)setFinish(null)}}><p><strong>{finish.clientName||'Клиент'}</strong> · {prettyDate(finish.day)}</p><p>Подтвердите, что вы оказали свои услуги. Другие мастера отмечают свои услуги отдельно.</p>{error&&<div role="alert">{error}</div>}<div className="vas-master-modal-actions"><button type="button" className="outline" disabled={busy} onClick={()=>setFinish(null)}>Назад</button><button type="button" className="primary" disabled={busy} onClick={completeVisit}>{busy?'Сохраняем…':'Подтвердить'}</button></div></Modal>}
    {review&&<RatingForm kind="client" name={review.clientName||'Клиент'} close={()=>setReview(null)} onSubmit={saveReview}/>}
  </main>
}
