const registrationConsentVersion='personal-data-2026-12-23-v1'
// A pending challenge is not a session. Only a verified response advances booking.
function Auth({mode,set,close,done,after}){
  const [error,warn]=useState(''),[busy,wait]=useState(false),[challenge,setChallenge]=useState(null)
  const [code,setCode]=useState(''),[resendAt,setResendAt]=useState(0),[remaining,setRemaining]=useState(0),[notice,say]=useState('')
  const login=mode!=='register',pending=useRef(false),codeField=useRef(null),hintId=React.useId()
  useEffect(()=>{
    if(!resendAt)return
    function tick(){const n=Math.max(0,Math.ceil((resendAt-Date.now())/1000));setRemaining(n);if(!n)setResendAt(0)}
    tick();const timer=setInterval(tick,500);return ()=>clearInterval(timer)
  },[resendAt])
  function showChallenge(result,resend=false){
    if(!result.challengeId||!result.email)throw Error('Не удалось начать подтверждение. Войдите ещё раз.')
    const seconds=Number.isFinite(result.resendAfterSeconds)?Math.max(0,Math.ceil(result.resendAfterSeconds)):60
    setChallenge({email:result.email,id:result.challengeId});setCode('')
    setRemaining(seconds);setResendAt(seconds?Date.now()+seconds*1000:0)
    say(resend?'Новый код запрошен. Используйте код из последнего письма.':'')
  }
  function change(next){if(!pending.current){warn('');say('');setChallenge(null);setCode('');setResendAt(0);setRemaining(0);set(next)}}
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
      if(data.verificationRequired)showChallenge(data)
      else done(data,after)
    }catch(ex){warn(ex.message)}
    finally{pending.current=false;wait(false)}
  }
  async function verify(e){
    e.preventDefault();if(pending.current||!challenge||!/^\d{6}$/.test(code))return
    pending.current=true;wait(true);warn('');say('')
    try{done(await request('verifyEmail',{challengeId:challenge.id,code}),after)}
    catch(ex){warn(ex.message);codeField.current?.select()}
    finally{pending.current=false;wait(false)}
  }
  async function resend(){
    if(pending.current||!challenge||remaining)return
    pending.current=true;wait(true);warn('');say('')
    try{showChallenge(await request('resendVerification',{challengeId:challenge.id}),true);codeField.current?.focus()}
    catch(ex){warn(ex.message)}
    finally{pending.current=false;wait(false)}
  }
  if(challenge)return <Modal title="Подтвердите почту" close={()=>!pending.current&&close()}>
    <section className="vas-email-verify" aria-label="Подтверждение электронной почты">
      <p className="vas-email-intro">Введите шестизначный код из письма на <strong className="vas-email-address">{challenge.email}</strong>.</p>
      <form className="form vas-email-form" onSubmit={verify} aria-busy={busy}>
        <label>Код из письма<input className="vas-email-code" type="text" name="code" autoFocus ref={codeField} inputMode="numeric"
          autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required readOnly={busy} value={code}
          aria-describedby={hintId} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))}
          onPaste={e=>{const digits=e.clipboardData.getData('text').replace(/\D/g,'');if(digits.length===6){e.preventDefault();setCode(digits)}}}/></label>
        <p id={hintId} className="vas-email-hint">Письма нет? Проверьте папку «Спам».{after?' Выбранные услуги и время сохранятся, пока вы в этой форме.':''}</p>
        {notice&&<p className="vas-email-status" role="status">{notice}</p>}
        {error&&<div role="alert">{error}</div>}
        <button type="submit" className="primary" disabled={busy||code.length!==6}>{busy?'Подождите…':'Подтвердить почту'}</button>
      </form>
      <div className="vas-email-actions"><button type="button" className="link" disabled={busy||remaining>0} onClick={resend}>{remaining?'Новый код через '+remaining+' с':'Отправить новый код'}</button>
        <button type="button" className="link" disabled={busy} onClick={()=>change('login')}>Вернуться ко входу</button></div>
    </section>
  </Modal>
  return <Modal title={login?'Вход':'Регистрация'} close={()=>!pending.current&&close()}>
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
    <button type="button" className="link center" disabled={busy} onClick={()=>change(login?'register':'login')}>{login?'Создать аккаунт клиента':'Уже есть аккаунт? Войти'}</button>
  </Modal>
}
function BookingEmailReceipt({queued}){
  return queued===true?<p className="vas-email-receipt" role="status"><span>Письмо с датой и временем визита в очереди на отправку.</span></p>:queued===false?<p className="vas-email-receipt" role="status"><span>Почтовое уведомление недоступно. Запись сохранена в сервисе.</span></p>:null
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
