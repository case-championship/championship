const masterSortOptions=[
  {value:'price',label:'По цене'},
  {value:'average',label:'По рейтингу'},
  {value:'punctuality',label:'По пунктуальности'},
  {value:'politeness',label:'По вежливости'},
  {value:'quality',label:'По качеству работы'}
]
function choices(item,masters,sort='price'){
  const byPrice=(a,b)=>a.rates[item.id].price-b.rates[item.id].price||a.rates[item.id].min-b.rates[item.id].min
  return masters.filter(m=>m.rates[item.id]).sort((a,b)=>{
    if(sort!=='price'){
      const av=a.rating?.[sort],bv=b.rating?.[sort]
      const ar=Number.isFinite(av)&&a.rating.count>0,br=Number.isFinite(bv)&&b.rating.count>0
      if(ar!==br)return ar?-1:1
      if(ar&&av!==bv)return bv-av
    }
    return byPrice(a,b)
  })
}
function Services({data,items,update,cat,setCat}){
  const [query,search]=useState(null)
  const {services,masters}=data
  const cats=unique(services.map(s=>s.category))
  const current=cats.includes(cat)?cat:cats[0]
  const found=services.filter(s=>query===null?s.category===current:(s.name+' '+s.category).toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <div className="headline">
      {query===null?<><h1>Выберите услуги</h1><Tool name="search" label="Поиск услуг" size={23} onClick={()=>search('')}/></>:<>
        <input autoFocus className="searchInput" aria-label="Поиск услуг" placeholder="Поиск по всем услугам" value={query} onChange={e=>search(e.target.value)} onKeyDown={e=>e.key==='Escape'&&search(null)}/>
        <Tool name="close" label="Закрыть поиск" onClick={()=>search(null)}/></>}
    </div>
    {query===null&&<Tabs list={cats} value={current} select={setCat} counts={Object.fromEntries(cats.map(c=>[c,items.filter(x=>byId(services,x.service)?.category===c).length]))}/>}
    <div className="list scroll" key={current}>
      {found.map(s=>{
        const pool=choices(s,masters),chosen=items.find(i=>i.service===s.id),first=pool[0]
        if(!first)return null
        const base=chosen||first.rates[s.id]
        const variable=!chosen&&pool.some(m=>m.rates[s.id].price!==base.price)
        const times=chosen?[chosen.min]:pool.map(m=>m.rates[s.id].min),min=Math.min(...times)
        return <button className={cx('service',chosen&&'selected')} aria-pressed={!!chosen} key={s.id}
          onClick={()=>update(chosen?items.filter(i=>i!==chosen):[...items,{service:s.id,master:first.id,...base}])}>
          <ServiceIcon item={s}/>
          <span className="name">{s.name}<small>{Math.max(...times)!==min?'от ':''}{duration(min)}</small></span>
          <span className="price">{variable?'от ':''}{cost(base.price)}</span>
          <span className="add"><Icon name={chosen?'check':'plus'} size={18}/></span>
        </button>
      })}
      {!found.length&&<Empty>{query!==null?'Услуги не найдены':'В этом салоне пока нет доступных услуг.'}</Empty>}
    </div>
  </>
}
function Masters({items,data,update}){
  const [opened,open]=useState(0),[sort,setSort]=useState('price')
  const criterion=vasRatingFields.find(([key])=>key===sort)
  function shift(i,j){
    const next=[...items];[next[i],next[j]]=[next[j],next[i]]
    update(next);open(j)
  }
  return <><div className="vas-master-sorthead"><h1>Выберите мастера</h1>
      <div className="vas-master-sort"><FamilySelect label="Сортировка" ariaLabel="Сортировка мастеров" value={sort} options={masterSortOptions} onChange={setSort}/></div>
    </div>
    {items.length>1&&<p className="hint">Услуги идут подряд. Можно менять порядок и выбирать разных мастеров.</p>}
    <div className="scroll masters">
    {items.map((item,i)=>{
      const svc=byId(data.services,item.service)
      const master=byId(data.masters,item.master)
      const expanded=opened===i||items.length===1
      const defaultMasters=choices(svc,data.masters),ordered=sort==='price'?defaultMasters:choices(svc,data.masters,sort)
      return <section key={item.service} className="choice">
        <div className="choiceHead">
          <button aria-expanded={expanded} onClick={()=>open(expanded?-1:i)}><strong>{svc.name}</strong>{!expanded&&<small>{master.name} · {duration(item.min)} · {cost(item.price)}</small>}</button>
          {items.length>1&&<><Tool name="up" label="Переместить выше" onClick={()=>shift(i,i-1)} disabled={!i}/><Tool name="down" label="Переместить ниже" onClick={()=>shift(i,i+1)} disabled={i===items.length-1}/></>}
        </div>
        {expanded&&ordered.map(m=>{
          const rate=m.rates[svc.id],n=defaultMasters.findIndex(x=>x.id===m.id)
          return <div key={m.id} className="vas-master-choice-row"><button type="button" className={cx('master',master.id===m.id&&'picked')} aria-pressed={master.id===m.id} onClick={()=>{
            update(items.map(x=>x===item?{...x,master:m.id,...rate}:x))
            if(i<items.length-1)open(i+1)
          }}>
            <span className={'avatar a'+n}>{m.name.split(' ').slice(0,2).map(s=>s[0]).join('')}</span>
            <span className="name">{m.name}<small>{m.job}</small><RatingBadge rating={m.rating} label="Рейтинг специалиста" details={master.id===m.id}/>{criterion&&master.id!==m.id&&<small className="vas-sort-score">{criterion[1]}: <b>{Number.isFinite(m.rating?.[sort])&&m.rating.count>0?vasRatingValue.format(m.rating[sort]):'Нет оценки'}</b></small>}</span><span className="price">{cost(rate.price)}<small>{duration(rate.min)}</small></span><i className="radio"/>
          </button><PortfolioLink branch={data.salon.id} master={m}/></div>
        })}
      </section>
    })}
    </div></>
}
function Times({slots,day,setDay,start,setStart,priority=[]}){
  const dates=Object.keys(slots)
  const [week,move]=useState(Math.max(0,Math.floor(dates.indexOf(day)/7)))
  const seven=dates.slice(week*7,week*7+7)
  const visible=seven.includes(day)?day:seven.find(d=>slots[d].length)||seven[0]
  function jump(w){
    move(w)
    const days=dates.slice(w*7,w*7+7)
    setDay(days.find(d=>slots[d].length)||days[0])
    setStart(null)
  }
  function pickReleased(d,n){
    const i=dates.indexOf(d)
    if(i<0||!slots[d]?.includes(n))return
    move(Math.floor(i/7));setDay(d);setStart(n)
  }
  return <><h1>Дата и время</h1>
    <ReleasedWindows windows={priority} onPick={pickReleased}/>
    <div className="calendarHead"><b>{prettyDate(visible,{month:'long',year:'numeric'})}</b><span>МСК</span><Tool name="back" label="Предыдущая неделя" disabled={!week} onClick={()=>jump(week-1)}/><Tool name="next" label="Следующая неделя" disabled={week>=4} onClick={()=>jump(week+1)}/></div>
    <div className="days">{seven.map(d=><button key={d} title={prettyDate(d)} disabled={!slots[d].length} className={d===visible?'current':''} aria-pressed={d===visible} onClick={()=>{setDay(d);setStart(null)}}>{prettyDate(d,{weekday:'short'})}<b>{Number(d.slice(-2))}</b></button>)}</div>
    <div className="scroll times" key={visible}>
      {[[0,720,'Утро'],[720,1080,'День'],[1080,1440,'Вечер']].map(([from,to,label])=>{
        const list=slots[visible].filter(x=>x>=from&&x<to)
        return list.length?<div key={label}><strong>{label}</strong><div className="hours">{list.map(n=><button className={start===n?'current':''} key={n} aria-pressed={start===n} onClick={()=>{setDay(visible);setStart(n)}}>{clock(n)}</button>)}</div></div>:null
      })}
      {!slots[visible].length&&<Empty>{Object.values(slots).some(a=>a.length)?'На этой неделе свободного времени нет. Выберите другую неделю.':'Нет общего времени на ближайшие 35 дней. Измените порядок услуг или выберите других мастеров.'}</Empty>}
    </div></>
}
function Visit({v,actions,children}){
  return <article className="visit">
    <strong>{prettyDate(v.day)} · {intervals(v)}</strong>
    <small>{v.location.name} · {v.location.address}{v.upcoming&&v.status?' · '+v.status:''}</small>
    <FamilyVisitNote v={v}/>
    {v.contact&&<p>{v.contact}</p>}
    <Details items={v.items} start={v.start}/>
    <div className="flex"><b>{cost(v.total)} · {duration(v.end-v.start)}</b>{v.cancelled?(v.status||'Отменена'):actions}</div>
    {children}
  </article>
}
function ReminderSettings({channels}){
  const [connected,setConnected]=useState(null),[url,setUrl]=useState(''),[error,warn]=useState(''),[busy,wait]=useState(false)
  const pending=useRef(false)
  async function change(action){
    if(pending.current)return
    pending.current=true;wait(true);warn('')
    try{
      const answer=await request(action)
      setConnected(answer.connected)
      if(answer.connected||action==='telegramDisconnect')setUrl('')
      else if(answer.url)setUrl(answer.url)
      else if(url)warn('Пока нет подтверждения. Нажмите «Старт» в боте и проверьте ещё раз через несколько секунд.')
    }catch(e){warn(e.message)}finally{pending.current=false;wait(false)}
  }
  useEffect(()=>{
    if(!url)return
    const check=()=>change('telegramStatus')
    window.addEventListener('focus',check)
    return ()=>window.removeEventListener('focus',check)
  },[url])
  if(!channels?.email&&!channels?.telegram)return null
  return <details className="vas-reminders" onToggle={e=>{if(e.currentTarget.open&&channels.telegram)change('telegramStatus')}}>
    <summary>Напоминания о визитах</summary>
    {channels.email&&<p>Письмо придёт за сутки до визита. Если до него меньше суток, напомним ближе к началу.</p>}
    {channels.telegram&&<div className="vas-bot">
      {connected===true?<><span>Telegram подключён</span><button type="button" className="link" disabled={busy} onClick={()=>change('telegramDisconnect')}>Отключить</button></>
        :url?<><p>Откройте бота и нажмите «Старт». Ссылка действует 10 минут. Не пересылайте её другим людям.</p>
          <a className="outline" href={url} target="_blank" rel="noopener noreferrer">Открыть Telegram</a>
          <button type="button" className="link" disabled={busy} onClick={()=>change('telegramStatus')}>Проверить</button>
          <button type="button" className="link" disabled={busy} onClick={()=>change('telegramLink')}>Новая ссылка</button>
          <button type="button" className="link" disabled={busy} onClick={()=>change('telegramDisconnect')}>Отменить</button></>
        :<button type="button" className="link" disabled={busy} onClick={()=>change('telegramLink')}>{busy?'Проверяем…':'Подключить Telegram'}</button>}
      {error&&<p role="alert">{error}</p>}
    </div>}
  </details>
}
function History({data,refresh,move,moveGroup,repeat,loading=false,staff=false}){
  const [tab,set]=useState('Предстоящие'),[cancel,pick]=useState(null),[error,warn]=useState('')
  const [finish,setFinish]=useState(null),[review,setReview]=useState(null),[busy,wait]=useState(false),[notice,say]=useState('')
  const [cancelGroup,askGroup]=useState(null)
  const entries=data.visits.filter(v=>tab==='Предстоящие'?v.upcoming:!v.upcoming)
  if(tab!=='Предстоящие')entries.reverse()
  function changeTab(next){set(next);say('')}
  function select(setter,value){warn('');say('');setter(value)}
  async function change(action,v,close){
    wait(true);warn('')
    try{
      refresh(await request(action,{id:v.id}));close(null)
      say(action==='complete'?'Визит завершён. Теперь можно поставить оценки.':action==='groupCancel'?'Записи группы отменены.':'Запись отменена.')
    }catch(e){warn(e.message)}finally{wait(false)}
  }
  async function submitReview(scores){
    refresh(await request('review',{id:review.visit,master:review.master,...scores}));say('Оценка сохранена.')
  }
  function status(v){
    if(v.upcoming&&v.group){
      const inGroup=data.visits.filter(x=>x.group?.id===v.group.id)
      const active=inGroup.filter(x=>x.upcoming&&!x.cancelled).sort((a,b)=>a.group.index-b.group.index)
      // Only the owner sees group actions; each professional acts on their own visit.
      const ownerHere=data.user?.role==='client'&&active[0]?.id===v.id
      const whole=active.length===v.group.count&&inGroup.length===v.group.count
      return <span className="actions vas-family-history-actions">
        <button type="button" className="link" disabled={loading} onClick={()=>select(pick,v)}>Отменить эту запись</button>
        {ownerHere&&whole&&moveGroup&&<button type="button" className="link" disabled={loading} onClick={()=>moveGroup(v)}>Перенести группу</button>}
        {ownerHere&&active.length>1&&<button type="button" className="link" disabled={loading} onClick={()=>select(askGroup,{...v,activeCount:active.length})}>Отменить всю группу</button>}
      </span>
    }
    if(v.upcoming)return <span className="actions">{(!staff||data.user?.role==='host')&&typeof move==='function'&&<button className="link" disabled={loading} onClick={()=>move(v)}>Перенести</button>}<button className="link" disabled={loading} onClick={()=>select(pick,v)}>Отменить</button></span>
    if(v.canComplete&&staff)return <button className="outline" onClick={()=>select(setFinish,v)}>Завершить визит</button>
    if(v.completed)return <span className="vasVisitStatus">Визит завершён</span>
    if(v.day===data.today?.date&&v.end>data.today.minute)return <span className="vasVisitStatus">Идёт визит</span>
    return <span className="vasVisitStatus">Салон ещё не подтвердил визит</span>
  }
  return <>
    <Tabs list={['Предстоящие','История']} value={tab} select={changeTab}/>
    {notice&&<p className="notice" role="status">{notice}</p>}
    <div className="scroll history">
    {!staff&&data.user?.role==='client'&&<ReminderSettings channels={data.reminders}/>}
    {!entries.length&&<Empty>{tab==='Предстоящие'?'Нет предстоящих записей':'Здесь появятся прошедшие и отменённые записи.'}</Empty>}
    {entries.map(v=><Visit v={v} key={v.id} actions={status(v)}>
      {!staff&&repeat&&data.user?.role==='client'&&v.items.length>0&&(!v.group||v.group.index===0)&&
        <button type="button" className="outline vas-repeat" disabled={busy||loading} onClick={()=>repeat(v)}>
          {v.group?'Повторить запись группы':'Повторить запись'}
        </button>}
      {staff&&v.clientRating&&<RatingBadge rating={v.clientRating} label="Рейтинг клиента в этом салоне" details/>}
      {v.completed&&!v.cancelled&&Boolean(v.reviewTargets?.length)&&<div className="vasVisitReviews">
        {v.reviewTargets.map(t=><div key={t.master} className="vasVisitReview">
          <span>{staff?'От мастера: ':''}{t.name}</span>
          {t.reviewed?<small>Оценка оставлена</small>:t.canReview&&<button type="button" className="outline"
            aria-label={staff?'Оценить клиента от мастера '+t.name:'Оценить мастера '+t.name}
            onClick={()=>select(setReview,{visit:v.id,master:t.master,name:staff?(v.clientName||'Клиент'):t.name})}>
            {staff?'Оценить клиента':'Оценить мастера'}
          </button>}
        </div>)}
      </div>}
    </Visit>)}
    </div>
    {cancelGroup&&<Modal title="Отменить все записи группы?" close={()=>!busy&&askGroup(null)}>
      <p>{prettyDate(cancelGroup.day)} · {cancelGroup.location.name}. Предстоящих записей к отмене: {cancelGroup.activeCount}.</p>
      {error&&<div role="alert">{error}</div>}
      <div className="actions"><button type="button" className="outline" disabled={busy} onClick={()=>askGroup(null)}>Оставить записи</button><button type="button" className="primary" disabled={busy} onClick={()=>change('groupCancel',{id:cancelGroup.group.id},askGroup)}>Да, отменить всю группу</button></div>
    </Modal>}
    {cancel&&<Modal title="Отменить запись?" close={()=>!busy&&pick(null)}>
      <p>{prettyDate(cancel.day)} · {intervals(cancel)} · {cancel.location.name}</p>{cancel.group&&<p>Будет отменена только запись участника «{cancel.group.label}». Остальные записи группы сохранятся.</p>}
      {error&&<div role="alert">{error}</div>}
      <div className="actions"><button className="outline" disabled={busy} onClick={()=>pick(null)}>Оставить</button><button className="primary" disabled={busy} onClick={()=>change('cancel',cancel,pick)}>Да, отменить</button></div>
    </Modal>}
    {finish&&<Modal title="Завершить визит?" close={()=>!busy&&setFinish(null)}>
      <p>{prettyDate(finish.day)} · {intervals(finish)} · {finish.clientName||'Клиент'}</p>
      <p>Подтвердите, что визит состоялся. После этого клиент и специалисты смогут оценить друг друга.</p>
      {error&&<div role="alert">{error}</div>}
      <div className="actions"><button className="outline" disabled={busy} onClick={()=>setFinish(null)}>Назад</button><button className="primary" disabled={busy} onClick={()=>change('complete',finish,setFinish)}>Подтвердить</button></div>
    </Modal>}
    {review&&<RatingForm kind={staff?'client':'master'} name={review.name} close={()=>setReview(null)} onSubmit={submitReview}/>}
  </>
}
