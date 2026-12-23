import {branchHours,branchPhoneHref,branchMedia} from '/branch-info.mjs'
const shapes={
  plus:'M12 5v14M5 12h14',check:'m4.5 12 4.7 4.7L20 6',close:'m5 5 14 14M5 19 19 5',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  user:'M16 7.3a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21c0-4.4 3.2-7 8-7s8 2.6 8 7',
  clock:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0ZM12 6.5V12l3.5 2',
  phone:'M6 3H4a1 1 0 0 0-1 1c0 9.4 7.6 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2c-3-1.6-5.4-4-7-7l2-2-2-5Z',
  pin:'M19.5 10c0 5.2-7.5 12-7.5 12S4.5 15.2 4.5 10a7.5 7.5 0 1 1 15 0ZM14.8 10a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0Z',
  cut:'M9 6.1a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm0 11.8a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM8.1 8.2l12.7 12.2M8.2 15.8 20.8 3.6M12 12h.1',
  color:'M2 12h18c0 4.3-3.1 7.5-6.3 7.5H8.3C5 19.5 2 16.3 2 12Zm6.3 9h5.4M7 12l1.5-2.7 3 .3 2.1 2.4m-4.8-3 2-3.5 5.3 3-2.1 3.2m-.9-5.2L20.5 2l1.2 1.4-6.4 4.3',
  style:'M3 9a5.8 5.8 0 0 1 7.4-5.5L19 6v6l-8.6 2.5A5.8 5.8 0 0 1 3 9ZM19 6l2-1v8l-2-1M8 15l1.6 6h3l-1.3-6.5M11 9a2.3 2.3 0 1 1-4.6 0A2.3 2.3 0 0 1 11 9Z',
  care:'M10 3c-.9 3.4-6.5 8.4-6.5 12.1a6.5 6.5 0 0 0 13 0c0-1.7-1-3.4-2.2-5.3M7 15c0 1.6.9 2.6 2 3M18 2c0 3.4-1.8 5.2-4.5 5.2C16 7.2 18 9 18 12c0-3.1 1.4-4.8 4.4-4.8C19.5 7.2 18 5.4 18 2Z',
  fringe:'M2 17 16 3l5 5L7 22l-5-5Zm2 2 3-3m-1 5 3-3m0-4 3 3m-1-5 3 3m-1-5 3 3m-1-5 3 3m-1-5 3 3',
  nails:'M7 10V6a5 5 0 0 1 10 0v12a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3zm2 3V7a3 3 0 0 1 6 0v6a6 6 0 0 0-6 0Z',
  brow:'M2 10c3-5 9-6 15-3l5 3-7-1c-6-1-8 0-13 1Zm1 4c3 2 12 4 17-1m-15 2-2 2m6-1-1 3m5-3v3m4-4 2 2',
  make:'m6 18 8-8 2 2-8 8a1.4 1.4 0 1 1-2-2Zm8-8-1-3c2-4 4-5 8-4 1 4 0 6-4 9l-1 0m-5 1 2 2',
  back:'m15 5-7 7 7 7',next:'m9 5 7 7-7 7',up:'m5 15 7-7 7 7',down:'m5 9 7 7 7-7',
  edit:'M4 16 16.5 3.5a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1 1-5Zm10-10 4 4',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2Zm2-3v6m10-6v6M3 11h18',
  eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  exit:'M10 3H4v18h6M9 12h13m-5-5 5 5-5 5',copy:'M9 8h11v13H9zM5 16H3V3h12v2',
  bin:'M3 6h18M9 6V3h6v3m3 0-1 15H7L6 6m4 5v6m4-6v6'
}
function Icon({name,size=20}){return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={shapes[name]||shapes.care}/></svg>}
function Mark(){return <span className="mark" aria-hidden="true">{Array.from({length:8},(_,i)=><i key={i} style={{transform:'rotate('+i*22.5+'deg)'}}/>)}</span>}
function Tool({name,label,onClick,disabled=false,cls='',size=20}){return <button type="button" className={'tool '+cls} aria-label={label} title={label} onClick={onClick} disabled={disabled}><Icon name={name} size={size}/></button>}
function ServiceIcon({item}){
  let icon=shapes[item.id.split('-').at(-1)]?item.id.split('-').at(-1):['cut','nails','brow','make'][categories.indexOf(item.category)]||'care'
  return <span className={'serviceIcon '+icon}><Icon name={icon} size={24}/></span>
}
function BranchImage({src,logo=false,name}){
  const [failed,fail]=useState(false)
  if(!src||failed)return logo?<Mark/>:null
  return <img className={logo?'vas-branch-logo':'vas-branch-cover'} src={src}
    alt={logo?'Логотип '+name:''} referrerPolicy="no-referrer" onError={()=>fail(true)}/>
}
function Brand({salon,account}){
  const logo=branchMedia(salon.logoUrl),banner=branchMedia(salon.bannerUrl),phone=salon.phone?.trim(),tel=branchPhoneHref(phone)
  return <aside className="vas-branch-brand" data-salon={salon.id}>
    <BranchImage key={salon.id+'#cover#'+banner} src={banner}/>
    <div className="wordmark"><BranchImage key={salon.id+'#logo#'+logo} src={logo} logo name={salon.name}/>{salon.name}</div>{account}
    <ReturnLink route={route} id={salon.id} Icon={Icon}/>
    <div className="caption"><h2>Онлайн-запись <span className="provider">VAS'</span></h2>
      <p><Icon name="pin" size={18}/>{salon.address||'Адрес не указан'}</p>
      <p><Icon name="clock" size={18}/>{branchHours(salon)}</p>
      {phone&&<p><Icon name="phone" size={18}/>{tel?<a href={tel}>{phone}</a>:phone}</p>}
    </div>
  </aside>
}
function Pass({required=true,login=false,section=""}){
  const [show,toggle]=useState(false)
  return <label>{required?'Пароль':'Новый пароль'}<span className="pass"><input name="password" type={show?'text':'password'} required={required} minLength={login?1:8} maxLength="72" placeholder={login?'Пароль':required?'Минимум 8 символов':'Оставьте пустым, чтобы сохранить'} autoComplete={(section?section+' ':'')+(login?'current-password':'new-password')}/><Tool name="eye" label={show?'Скрыть пароль':'Показать пароль'} onClick={()=>toggle(!show)}/></span></label>
}
function Modal({title,close,children,wide=false}){
  const ref=useRef(null)
  useEffect(()=>{const node=ref.current;node.showModal();return ()=>node.close()},[])
  return <dialog ref={ref} aria-label={title} className={wide?'wide':''} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
    <div className="sheet"><div className="headline"><h2>{title}</h2><Tool name="close" label="Закрыть" onClick={close}/></div>{children}</div>
  </dialog>
}
