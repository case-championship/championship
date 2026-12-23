// Shared, non-interactive summary: also safe inside the specialist selection button.
const vasRatingFields=[['punctuality','Пунктуальность'],['politeness','Вежливость'],['quality','Качество работы']]
const vasRatingScale=['Плохо','Ниже среднего','Средне','Хорошо','Отлично']
const vasRatingValue=new Intl.NumberFormat('ru-RU',{minimumFractionDigits:1,maximumFractionDigits:1})
const vasRatingPlural=new Intl.PluralRules('ru-RU')
function VasRatingStar({filled=false}){
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" fill={filled?'currentColor':'none'}><path d="m12 2.8 2.86 5.84 6.46.95-4.66 4.55 1.1 6.43L12 17.54l-5.76 3.03 1.1-6.43-4.66-4.55 6.46-.95Z"/></svg>
}
function RatingBadge({rating,label,details=false}){
  const n=Number(rating?.count)||0
  const has=n>0&&Number.isFinite(rating?.average)
  const words={one:'оценка',few:'оценки',many:'оценок',other:'оценок'}
  return <span className={'vas-rating'+(has?'':' vas-rating--empty')}>
    <span className="vas-rating__summary">{label&&<span className="vas-rating__label">{label}:</span>}
      {has?<><span className="vas-rating__value"><VasRatingStar filled/>{vasRatingValue.format(rating.average)}<span className="vas-rating__sr"> из 5</span></span><span className="vas-rating__count">{n} {words[vasRatingPlural.select(n)]}</span></>:<span className="vas-rating__unrated"><VasRatingStar/>Нет оценок</span>}
    </span>
    {details&&has&&<span className="vas-rating__details">{vasRatingFields.filter(([id])=>Number.isFinite(rating[id])).map(([id,title])=><span key={id}>{title}: <b>{vasRatingValue.format(rating[id])}</b></span>)}</span>}
  </span>
}
function RatingForm({name,kind='master',onSubmit,close}){
  const master=kind==='master',criteria=master?vasRatingFields:vasRatingFields.slice(0,2)
  const [values,setValues]=useState({}),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const [comment,setComment]=useState('')
  const pending=useRef(false),uid=React.useId()
  const complete=criteria.every(([id])=>values[id]>=1&&values[id]<=5)
  async function send(e){
    e.preventDefault()
    if(pending.current||!complete)return
    pending.current=true;setBusy(true);setError('')
    try{await onSubmit({...values,...(master&&comment.trim()?{comment:comment.trim()}:{})});close()}
    catch(e){setError(e?.message||'Не удалось сохранить оценку. Попробуйте ещё раз.');pending.current=false;setBusy(false)}
  }
  return <Modal title={master?'Оценить специалиста':'Оценить клиента'} close={()=>{if(!pending.current)close()}}>
    <form className="vas-rating-form" onSubmit={send} aria-busy={busy}>
      <div className="vas-rating-form__person"><span className="vas-rating-form__avatar" aria-hidden="true"><Icon name="user" size={19}/></span><span><span className="vas-rating-form__role">{master?'Специалист':'Клиент'}</span><strong>{name}</strong></span></div>
      <p className="vas-rating-form__hint">Оцените каждый пункт от 1 (плохо) до 5 (отлично).</p>
      {criteria.map(([id,title])=>{const pick=values[id]||0
        return <fieldset key={id} disabled={busy} className="vas-rating-form__field"><legend>{title}</legend>
          <span className="vas-rating-form__line"><span className="vas-rating-form__stars">{vasRatingScale.map((word,i)=>{const number=i+1
            return <label key={number} className="vas-rating-form__option" title={number+' из 5: '+word}><input type="radio" name={uid+'-'+id} value={number} aria-label={number+' из 5: '+word} required checked={pick===number} onChange={()=>setValues(prev=>({...prev,[id]:number}))}/><span className={'vas-rating-form__star'+(pick>=number?' is-gold':'')}><VasRatingStar filled={pick>=number}/></span></label>
          })}</span><span className={'vas-rating-form__number'+(pick?' is-picked':'')} aria-hidden="true">{pick?pick+' / 5':'— / 5'}</span></span>
        </fieldset>
      })}
      {master&&<label className="vas-portfolio-comment">Отзыв о работе <small>необязательно</small><textarea maxLength={500} rows={3} disabled={busy} value={comment} onChange={e=>setComment(e.target.value)} placeholder="Что понравилось или что можно улучшить?"/><small>Отзыв будет виден в портфолио без вашего имени. Не указывайте личные данные.</small></label>}
      {error&&<div role="alert">{error}</div>}
      <button className="primary vas-rating-form__submit" type="submit" disabled={!complete||busy}>{busy?'Сохраняем…':'Отправить оценку'}</button>
    </form>
  </Modal>
}
