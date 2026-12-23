const ratingSubject=r=>r.direction==='master'?r.masterName:r.clientName
const ratingAuthor=r=>r.direction==='master'?r.clientName:r.masterName
const ratingKind=r=>r.direction==='master'?'Оценка мастера':'Оценка клиента'
const ratingCriteria=r=>r.direction==='master'?vasRatingFields:vasRatingFields.slice(0,2)
const ratingSearch=s=>String(s||'').trim().toLocaleLowerCase('ru').replaceAll('ё','е')
function ratingBranch(r,data){
  const branch=data.salons?.find(b=>b.id===r.salon)||(data.salon?.id===r.salon?data.salon:null)
  return [r.salonName||branch?.name||r.salon,r.salonAddress||branch?.address].filter(Boolean).join(' · ')
}
function ManagedRatingDialog({entry,action,branch,close,saved}){
  const deleting=action==='delete',criteria=ratingCriteria(entry),pending=useRef(false)
  const [values,set]=useState(()=>Object.fromEntries(criteria.map(([key])=>[key,entry[key]??''])))
  const [busy,wait]=useState(false),[error,warn]=useState('')
  const changed=criteria.some(([key])=>values[key]!== (entry[key]??''))
  async function submit(event){
    event.preventDefault()
    if(pending.current||(!deleting&&!changed))return
    pending.current=true;wait(true);warn('')
    const fields=deleting?{confirm:true}:Object.fromEntries(criteria.map(([key])=>[key,values[key]===''?null:values[key]]))
    try{
      const latest=await request('ratingModerate',{id:entry.id,operation:action,...fields})
      saved(latest,deleting?'Оценка удалена.':'Изменения сохранены.')
    }catch(e){warn(e.message||'Не удалось сохранить изменение. Попробуйте ещё раз.');pending.current=false;wait(false)}
  }
  return <Modal title={deleting?'Удалить оценку?':'Изменить оценку'} close={()=>!pending.current&&close()}>
    <p className="vas-reviews-dialog-who"><strong>{ratingKind(entry)}: {ratingSubject(entry)}</strong><br/>{branch}</p>
    <p>Оценку поставил{entry.direction==='master'?' клиент':' мастер'}: {ratingAuthor(entry)}.</p>
    <form className="form" onSubmit={submit} aria-busy={busy}>
      {deleting?<p>После удаления баллы больше не будут учитываться в рейтинге. Запись на услугу и встречная оценка сохранятся.</p>:criteria.map(([key,label])=>
        <label key={key}>{label}<select aria-label={label} disabled={busy} value={values[key]} onChange={e=>set(prev=>({...prev,[key]:e.target.value===''?'':Number(e.target.value)}))}>
          {entry[key]==null&&<option value="">Не указано</option>}
          {[1,2,3,4,5].map(n=><option key={n} value={n}>{n} из 5</option>)}
        </select></label>)}
      {error&&<div role="alert">{error}</div>}
      <div className="vas-reviews-dialog-actions">
        <button type="button" className="outline" disabled={busy} onClick={close}>Отмена</button>
        <button type="submit" className={deleting?'vas-delete-submit':'primary'} disabled={busy||(!deleting&&!changed)} aria-label={deleting?'Подтвердить удаление оценки':'Сохранить оценку'}>
          {busy?'Подождите…':deleting?'Удалить оценку':'Сохранить оценку'}
        </button>
      </div>
    </form>
  </Modal>
}
function ManagedRatings({data,refresh}){
  const [direction,choose]=useState('all'),[branch,filter]=useState('all'),[q,search]=useState('')
  const [dialog,open]=useState(null),[notice,say]=useState('')
  const admin=data.user?.role==='admin'
  if(!admin&&data.user?.role!=='employee')return null
  const rows=(data.ratingEntries||[]).filter(r=>admin||r.salon===data.user.salon)
  const branches=[...new Map(rows.map(r=>[r.salon,ratingBranch(r,data)])).entries()].sort((a,b)=>a[1].localeCompare(b[1],'ru'))
  const terms=ratingSearch(q).split(/\s+/).filter(Boolean)
  const shown=rows.filter(r=>(direction==='all'||r.direction===direction)&&(!admin||branch==='all'||r.salon===branch)&&
    terms.every(term=>ratingSearch([r.clientName,r.masterName,ratingBranch(r,data),r.day].filter(Boolean).join(' ')).includes(term)))
  function reset(){choose('all');filter('all');search('')}
  function select(entry,action){say('');open({entry,action})}
  function saved(d,message){refresh(d);open(null);say(message)}
  return <section className="vas-reviews" aria-label="Управление оценками">
    <h2>Оценки</h2>
    <p className="vas-reviews-intro">{admin?'Оценки клиентов и мастеров во всех филиалах.':'Оценки клиентов и мастеров вашего филиала.'}</p>
    <div className="vas-reviews-filters">
      <label>Поиск<input type="search" placeholder="Имя клиента или мастера" value={q} onChange={e=>search(e.target.value)}/></label>
      <label>Кому поставили оценку<select aria-label="Кому поставили оценку" value={direction} onChange={e=>choose(e.target.value)}>
        <option value="all">Всем</option><option value="master">Мастерам</option><option value="client">Клиентам</option>
      </select></label>
      {admin&&branches.length>0&&<label>Филиал<select aria-label="Филиал" value={branch} onChange={e=>filter(e.target.value)}>
        <option value="all">Все филиалы</option>{branches.map(([id,text])=><option key={id} value={id}>{text}</option>)}
      </select></label>}
    </div>
    {notice&&<p className="notice" role="status">{notice}</p>}
    {!shown.length?<div className="vas-reviews-empty"><Empty>{rows.length?'По вашему запросу оценок нет.':'Здесь пока нет оценок.'}</Empty>{rows.length>0&&<button type="button" className="outline" onClick={reset}>Сбросить фильтры</button>}</div>:
      <><small aria-live="polite">Показано: {shown.length} из {rows.length}</small>
      <div className="vas-reviews-list">{shown.map(r=><article key={r.id} className="vas-reviews-card">
        <div className="vas-reviews-summary">
          <span className="vas-reviews-type">{ratingKind(r)}</span>
          <h3>{ratingSubject(r)}</h3>
          <p>От кого: {ratingAuthor(r)} <span>({r.direction==='master'?'клиент':'мастер'})</span></p>
          <small>{ratingBranch(r,data)}{r.day?' · '+prettyDate(r.day,{day:'numeric',month:'long',year:'numeric'}):''}</small>
        </div>
        <dl>{ratingCriteria(r).map(([key,title])=><div key={key}><dt>{title}</dt><dd>{r[key]==null?'Не указано':r[key]+' / 5'}</dd></div>)}</dl>
        <div className="vas-reviews-actions">
          <button type="button" className="outline" aria-label={'Изменить: '+ratingKind(r).toLowerCase()+' '+ratingSubject(r)} onClick={()=>select(r,'update')}><Icon name="edit" size={15}/>Изменить</button>
          <button type="button" className="vas-delete-action" aria-label={'Удалить: '+ratingKind(r).toLowerCase()+' '+ratingSubject(r)} onClick={()=>select(r,'delete')}><Icon name="bin" size={17}/></button>
        </div>
      </article>)}</div></>}
    {dialog&&<ManagedRatingDialog key={dialog.entry.id+dialog.action} {...dialog} branch={ratingBranch(dialog.entry,data)} close={()=>open(null)} saved={saved}/>}
  </section>
}
