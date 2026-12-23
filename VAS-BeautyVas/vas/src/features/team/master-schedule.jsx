const vasDayLabels=['Воскресенье','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота']
const vasDayShort=['Вс','Пн','Вт','Ср','Чт','Пт','Сб']
const vasWorkingWeek=[1,2,3,4,5,6,0]
function uiWeek(profile={},salon={}){
  return vasWorkingWeek.map(weekday=>{
    const row=profile.shifts?.find(x=>x.weekday===weekday)
    return {weekday,work:row?row.work:Array.isArray(profile.days)?profile.days.includes(weekday):weekday>=1&&weekday<=5,
      start:row?.start??profile.start??salon.open??540,end:row?.end??profile.end??salon.close??1260}
  })
}
function validSpan(r){return Number.isInteger(r.start)&&Number.isInteger(r.end)&&r.start>=0&&r.end<=1439&&r.start<r.end}
function WeekEditor({rows,onChange,salon}){
  const [copyDay,choose]=useState(1),[notice,say]=useState('')
  const active=rows.filter(x=>x.work),source=active.find(x=>x.weekday===copyDay)||active[0]
  function patch(day,values){say('');onChange(rows.map(r=>{
    if(r.weekday!==day)return r
    const update={...r,...values}
    if(!update.work&&!validSpan(update)){update.start=salon.open;update.end=salon.close}
    return update
  }))}
  function copyHours(){
    if(!source||!validSpan(source))return
    onChange(rows.map(r=>r.work?{...r,start:source.start,end:source.end}:r))
    say('Время скопировано на включённые рабочие дни.')
  }
  return <fieldset className="vas-week-editor"><legend>Недельный график</legend>
    <p>Включите рабочие дни и укажите время. {branchHours(salon)}{salon.hasHours?' · МСК':''}.</p>
    <div className="vas-week-editor__head" aria-hidden="true"><span>День</span><span>Начало</span><span>Конец</span></div>
    {rows.map(r=><div key={r.weekday} className={'vas-week-editor__row'+(r.work?'':' is-off')}>
      <label className="vas-week-editor__day"><input type="checkbox" checked={r.work} aria-label={'Рабочий день: '+vasDayLabels[r.weekday]} onChange={e=>patch(r.weekday,{work:e.target.checked})}/>
        <span className="vas-week-editor__tag"><span className="vas-week-editor__full">{vasDayLabels[r.weekday]}</span><span className="vas-week-editor__short" aria-hidden="true">{vasDayShort[r.weekday]}</span></span></label>
      {r.work?['start','end'].map((key,i)=><input key={key} type="time" required min={salon.hasHours?clock(salon.open):undefined} max={salon.hasHours?clock(salon.close):undefined} aria-label={(i?'Конец смены: ':'Начало смены: ')+vasDayLabels[r.weekday]} value={Number.isInteger(r[key])?clock(r[key]):''} onChange={e=>patch(r.weekday,{[key]:e.target.value?timesToMin(e.target.value):null})}/>):<span className="vas-week-editor__off">Выходной</span>}
    </div>)}
    {active.length>1&&<details className="vas-day-copy"><summary>Скопировать часы на рабочие дни</summary><div>
      <label>Взять часы из<select value={source.weekday} onChange={e=>{choose(Number(e.target.value));say('')}}>{active.map(d=><option key={d.weekday} value={d.weekday}>{vasDayLabels[d.weekday]}</option>)}</select></label>
      <button type="button" className="outline" disabled={!validSpan(source)||!active.some(x=>x.start!==source.start||x.end!==source.end)} onClick={copyHours}>Применить ко всем рабочим дням</button>
    </div>{notice&&<p role="status">{notice}</p>}</details>}
    {!active.length&&<p className="notice">Все дни выходные. У мастера не будет свободного времени для записи.</p>}
  </fieldset>
}
function MasterPrivateDetails({record}){
  const date=record?.employmentStart
  if(!date&&!record?.contactPhone)return null
  return <dl className="vas-staff-details">
    {date&&<div><dt>Дата начала работы</dt><dd>{prettyDate(date,{day:'2-digit',month:'2-digit',year:'numeric'})}</dd></div>}
    {record.contactPhone&&<div><dt>Служебный телефон</dt><dd>{record.contactPhone}</dd></div>}
  </dl>
}
function MasterWeekView({master,salon}){
  const week=uiWeek(master,salon)
  return <div className="vas-master-profile__hours"><span className="vas-master-label"><Icon name="clock" size={15}/>Рабочий график · МСК</span>
    <dl className="vas-day-agenda">{week.map(x=><div key={x.weekday}><dt><abbr title={vasDayLabels[x.weekday]}>{vasDayShort[x.weekday]}</abbr></dt><dd className={x.work?'':'off'}>{x.work?clock(x.start)+'–'+clock(x.end):'Выходной'}</dd></div>)}</dl>
  </div>
}
