const registrationConsentVersion='personal-data-2026-12-23-v1'
// A pending activation is not a session. Only server-confirmed login advances booking.
function Auth({mode,set,close,done,after,onPending,recovery}){
  const [error,warn]=useState(''),[busy,wait]=useState(false),[challenge,setChallenge]=useState(null)
  const [resendAt,setResendAt]=useState(0),[remaining,setRemaining]=useState(0),[notice,say]=useState('')
  const login=mode!=='register',pending=useRef(false),mounted=useRef(true)
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false}},[])
  useEffect(()=>{
    if(!resendAt)return
    function tick(){const n=Math.max(0,Math.ceil((resendAt-Date.now())/1000));setRemaining(n);if(!n)setResendAt(0)}
    tick();const timer=setInterval(tick,500);return ()=>clearInterval(timer)
  },[resendAt])
  function showChallenge(result,resend=false){
    const id=result.challengeId||challenge?.id,email=result.email||challenge?.email
    if(!id||!email)throw Error('Не удалось начать подтверждение. Войдите ещё раз.')
    const seconds=Number.isFinite(result.resendAfterSeconds)?Math.max(0,Math.ceil(result.resendAfterSeconds)):60
    setChallenge({email,id});setRemaining(seconds);setResendAt(seconds?Date.now()+seconds*1000:0)
    if(!resend)onPending?.()
    say(resend?'Новое письмо запрошено. Откройте ссылку из последнего письма.':'')
  }
  function change(next){if(!pending.current){warn('');say('');setChallenge(null);setResendAt(0);setRemaining(0);set(next)}}
  async function submit(e){
    e.preventDefault();if(pending.current)return
    const fields=Object.fromEntries(new FormData(e.currentTarget))
    if(!login){
      if(fields.consent!=='on'){warn('Чтобы создать аккаунт, подтвердите согласие на обработку персональных данных.');return}
      fields.consent=true
      fields.consentVersion=registrationConsentVersion
    }
    pending.current=true;wait(true);warn('')
    try{
      const data=await request(login?'login':'register',login?{email:fields.email,password:fields.password}:fields)
      if(data.activationRequired)showChallenge(data)
      else if(data.user)await done(data,after)
      else throw Error('Не удалось войти. Попробуйте ещё раз.')
    }catch(ex){warn(ex.message)}
    finally{pending.current=false;wait(false)}
  }
  async function checkSession(manual=false){
    if(pending.current||!challenge)return
    pending.current=true
    if(manual){wait(true);warn('');say('')}
    try{
      const current=await request('state')
      if(!mounted.current)return
      if(current.user?.email?.toLowerCase()===challenge.email.toLowerCase())await done(current,after)
      else if(manual)say('Подтверждённый вход пока не найден. Если вы открыли ссылку на другом устройстве, войдите здесь по паролю.')
    }catch(ex){if(manual&&mounted.current)warn(ex.message)}
    finally{pending.current=false;if(manual&&mounted.current)wait(false)}
  }
  useEffect(()=>{
    if(!challenge)return
    const check=()=>{if(document.visibilityState!=='hidden')checkSession(false)}
    window.addEventListener('focus',check);document.addEventListener('visibilitychange',check)
    return ()=>{window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check)}
  },[challenge])
  async function resend(){
    if(pending.current||!challenge||remaining)return
    pending.current=true;wait(true);warn('');say('')
    try{showChallenge(await request('resendActivation',{challengeId:challenge.id}),true)}
    catch(ex){warn(ex.message)}
    finally{pending.current=false;wait(false)}
  }
  if(challenge)return <Modal title="Проверьте почту" close={()=>!pending.current&&close()}>
    <section className="vas-email-verify" aria-label="Подтверждение электронной почты">
      <p className="vas-email-intro">Ссылка для подтверждения отправлена на <strong className="vas-email-address">{challenge.email}</strong></p>
      <div className="form vas-email-form" aria-busy={busy}>
        <p>Откройте письмо от VAS и нажмите «Подтвердить почту». Вы вернётесь к записи в салон.</p>
        <p className="vas-email-hint">Письма нет? Проверьте папку «Спам» или запросите новую ссылку. После активации вы также можете войти по паролю.</p>
        {notice&&<p className="vas-email-status" role="status">{notice}</p>}
        {error&&<div role="alert">{error}</div>}
        <button type="button" className="primary" disabled={busy} onClick={()=>checkSession(true)}>{busy?'Подождите…':'Я подтвердил почту'}</button>
      </div>
      <div className="vas-email-actions"><button type="button" className="link" disabled={busy||remaining>0} onClick={resend}>{remaining?'Повторная отправка через '+remaining+' с':'Отправить ссылку ещё раз'}</button>
        <button type="button" className="link" disabled={busy} onClick={()=>change('login')}>Войти по паролю</button></div>
    </section>
  </Modal>
  return <Modal title={login?'Вход':'Регистрация'} close={()=>!pending.current&&close()}>
    {recovery&&<p className="notice" role="status">{recovery}</p>}
    {after&&<p>Войдите или создайте аккаунт, чтобы подтвердить запись. Ваш выбор сохранится.</p>}
    <form className="form" key={mode} onSubmit={submit}>
      {!login&&<label>Имя и фамилия<input name="name" required minLength="2" maxLength="60" autoComplete="name"/></label>}
      <label>Электронная почта<input type="email" name="email" required autoComplete={login?'username':'email'} placeholder="name@example.invalid"/></label>
      {!login&&<label>Телефон для связи (необязательно)<input name="phone" type="tel" autoComplete="tel" placeholder="+7 900 000-00-00"/></label>}
      <Pass login={login}/>
      {!login&&<div className="vas-consent">
        <label><input type="checkbox" name="consent" value="on" required/><span>Даю согласие на обработку моих персональных данных</span></label>
        <a href="/consent.html" target="_blank" rel="noopener noreferrer">Прочитать согласие (152‑ФЗ)</a>
      </div>}
      {error&&<div role="alert">{error}</div>}
      <button className="primary" disabled={busy}>{busy?'Подождите…':login?'Войти':'Зарегистрироваться'}</button>
    </form>
    <button type="button" className="link center" disabled={busy} onClick={()=>change(login?'register':'login')}>{login?'Создать аккаунт':'Уже есть аккаунт? Войти'}</button>
  </Modal>
}
function BookingEmailReceipt({queued}){
  return queued===true?<p className="vas-email-receipt" role="status"><span>Карточка записи с услугами, датой и временем в очереди на отправку по почте. Если до визита достаточно времени, мы также пришлём напоминание.</span></p>:queued===false?<p className="vas-email-receipt" role="status"><span>Почтовое уведомление недоступно. Запись сохранена в сервисе.</span></p>:null
}
function AdminPortal({data,done}){
  const [setup,setSetup]=useState(false),[busy,wait]=useState(false),[error,warn]=useState('')
  const pending=useRef(false),canSetup=!!data.setup
  const settingUp=setup&&canSetup
  function change(){if(!pending.current){setSetup(!settingUp);warn('')}}
  async function submit(e){
    e.preventDefault();if(pending.current)return
    pending.current=true;wait(true);warn('')
    const fields=Object.fromEntries(new FormData(e.target))
    try{done(await request(settingUp?'setup':'login',settingUp?fields:{...fields,expectedRole:'admin'}))}
    catch(ex){warn(ex.message)}
    finally{pending.current=false;wait(false)}
  }
  return <main className="dashboard vas-service-portal">
    <header><span className="wordmark"><Mark/>VAS</span><a className="link" href={route.href('s',data.user?.salon||slug)}>К онлайн-записи</a></header>
    <div className="vas-portal-content">
      <h1>{settingUp?'Первый администратор':'Администратор сервиса'}</h1>
      <p>{settingUp?'Создайте первый аккаунт для управления всеми салонами VAS.':'Отдельный вход для управления всеми салонами VAS. Используйте действующую почту и пароль администратора.'}</p>
      {data.user&&<p className="notice">Сейчас вы вошли как {data.user.name} ({fullName[data.user.role]}). Новый вход сменит текущий аккаунт.</p>}
      <form className="form" key={settingUp?'setup':'admin'} onSubmit={submit}>
        {settingUp&&<label>Имя и фамилия<input name="name" required minLength="2" maxLength="60" autoComplete="name"/></label>}
        <label>Электронная почта<input type="email" name="email" required autoComplete="section-service-admin username" placeholder="name@example.invalid"/></label>
        <Pass login={!settingUp} section="section-service-admin"/>
        {error&&<div role="alert">{error}</div>}
        <button className="primary" disabled={busy}>{busy?'Подождите…':settingUp?'Создать администратора':'Войти'}</button>
      </form>
      {canSetup&&<button type="button" className="link center" disabled={busy} onClick={change}>{settingUp?'Назад ко входу':'Первичная настройка администратора'}</button>}
    </div>
  </main>
}
