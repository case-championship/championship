// Portfolios are loaded for one master on demand, never with the booking catalogue.
function PortfolioLink({master,branch,disabled=false}){
  const [open,show]=useState(false),trigger=useRef(null)
  if(!master?.id||!branch)return null
  const close=()=>{show(false);requestAnimationFrame(()=>trigger.current?.focus({preventScroll:true}))}
  return <><button type="button" ref={trigger} className="vas-portfolio-link" disabled={disabled}
    aria-label={'Портфолио: '+master.name} aria-haspopup="dialog" onClick={()=>show(true)}><Icon name="eye" size={16}/>Портфолио</button>
    {open&&<Modal wide title="Портфолио мастера" close={close}><MasterPortfolio key={branch+':'+master.id} master={master} branch={branch}/></Modal>}
  </>
}
function PortfolioEmpty({title,children}){
  return <div className="vas-portfolio-empty"><strong>{title}</strong>{children&&<p>{children}</p>}</div>
}
function PortfolioReviews({reviews}){
  if(!reviews.length)return <PortfolioEmpty title="Отзывов пока нет">Здесь появятся оценки и отзывы клиентов.</PortfolioEmpty>
  return <div className="vas-portfolio-reviews">{reviews.map(r=><article key={r.id} className="vas-portfolio-review">
    <strong>{r.comment?'Отзыв клиента':'Оценка клиента'}</strong>
    {r.comment&&<p>{r.comment}</p>}
    <dl className="vas-portfolio-scores">{vasRatingFields.filter(([id])=>Number.isFinite(r[id])).map(([id,label])=><div key={id}><dt>{label}</dt><dd>{r[id]} / 5</dd></div>)}</dl>
  </article>)}</div>
}
// Rasterize locally to discard metadata, limit dimensions and keep each upload small.
async function portfolioPhoto(file){
  if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Выберите фото в формате JPG, PNG или WebP.')
  if(file.size>12*1024*1024)throw Error('Исходное фото должно быть не больше 12 МБ.')
  const url=URL.createObjectURL(file)
  try{
    const img=new Image()
    const ready=new Promise((yes,no)=>{img.onload=yes;img.onerror=()=>no(Error('Не удалось открыть фото. Выберите другой файл.'))})
    img.src=url;await ready
    const largest=Math.max(img.naturalWidth,img.naturalHeight)
    if(!largest)throw Error('Не удалось определить размер фотографии.')
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
    if(!ctx)throw Error('Не удалось обработать фото в этом браузере.')
    for(const maxEdge of [1400,1050,800,550]){
      const scale=Math.min(1,maxEdge/largest)
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale))
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height)
      for(const q of [.86,.71,.56]){
        const data=canvas.toDataURL('image/jpeg',q)
        if(data.startsWith('data:image/jpeg;base64,')&&(data.length-data.indexOf(',')-1)*.75<=340*1024)return data
      }
    }
    throw Error('Фото слишком большое. Попробуйте уменьшить его.')
  }finally{URL.revokeObjectURL(url)}
}
function PortfolioEditor({work,branch,onSaved,onCancel}){
  const [title,setTitle]=useState(work?.title||''),[desc,setDesc]=useState(work?.description||''),[image,setImage]=useState(work?.image||'')
  const [loading,setLoading]=useState(false),[busy,wait]=useState(false),[error,warn]=useState(''),lock=useRef(false),imageToken=useRef(0)
  useEffect(()=>()=>{imageToken.current++},[])
  async function pick(e){
    const file=e.target.files?.[0];if(!file)return
    e.target.value=''
    const token=++imageToken.current;setLoading(true);warn('')
    try{const photo=await portfolioPhoto(file);if(imageToken.current===token)setImage(photo)}
    catch(e){if(imageToken.current===token)warn(e.message||'Не удалось обработать фото.')}
    finally{if(imageToken.current===token)setLoading(false)}
  }
  async function save(e){
    e.preventDefault();if(loading||lock.current||!title.trim()||!image)return
    warn('');wait(true);lock.current=true
    try{
      const data=await request('portfolioSave',{slug:branch,...(work?.id?{id:work.id}:{}),title:title.trim(),description:desc.trim(),image})
      onSaved(data.works)
    }catch(e){warn(e.message||'Не удалось сохранить работу.');wait(false);lock.current=false}
  }
  return <form className="vas-portfolio-editor" onSubmit={save} aria-busy={loading||busy}>
    <h3>{work?.id?'Редактировать работу':'Новая работа'}</h3>
    <label>Фотография<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy||loading} onChange={pick}/></label>
    {loading&&<p role="status">Подготавливаем фото…</p>}
    {image&&<img className="vas-portfolio-preview" src={image} alt="Предпросмотр работы"/>}
    <label>Название работы<input autoFocus type="text" maxLength={80} required value={title} disabled={busy} onChange={e=>setTitle(e.target.value)}/></label>
    <label>Описание <small>необязательно</small><textarea maxLength={500} rows={3} value={desc} disabled={busy} onChange={e=>setDesc(e.target.value)}/></label>
    <p>Публикуйте только фотографии, которые разрешено показывать клиентам.</p>
    {error&&<div role="alert">{error}</div>}
    <div className="vas-portfolio-actions"><button type="submit" className="primary" disabled={busy||loading||!image||!title.trim()}>{busy?'Сохраняем…':'Сохранить работу'}</button>
      <button type="button" className="outline" disabled={busy} onClick={onCancel}>Отмена</button></div>
  </form>
}
function MasterPortfolio({master,branch,own=false}){
  const [data,setData]=useState(null),[loadError,showLoadError]=useState(''),[revision,reload]=useState(0),[tab,showTab]=useState('works')
  const [edit,setEdit]=useState(null),[remove,setRemove]=useState(null),[busy,wait]=useState(false),[error,warn]=useState(''),[notice,say]=useState('')
  const [expanded,expand]=useState(null),lock=useRef(false),detailTrigger=useRef(null),backButton=useRef(null)
  useEffect(()=>{
    let current=true
    setData(null);showLoadError('')
    request('masterPortfolio',{slug:branch,master:master.id}).then(result=>{if(current)setData(result)}).catch(e=>{if(current)showLoadError(e.message||'Не удалось загрузить портфолио.')})
    return ()=>{current=false}
  },[branch,master.id,revision])
  useEffect(()=>{if(expanded)backButton.current?.focus({preventScroll:true})},[expanded])
  function switchTab(t){showTab(t);setEdit(null);setRemove(null);expand(null);warn('');say('')}
  function saved(works){setData(v=>({...v,works}));setEdit(null);setRemove(null);warn('');say('Работа сохранена.')}
  async function drop(id){
    if(lock.current)return
    lock.current=true;wait(true);warn('');say('')
    try{const d=await request('portfolioDelete',{slug:branch,id});setData(v=>({...v,works:d.works}));setRemove(null);say('Работа удалена.')}
    catch(e){warn(e.message||'Не удалось удалить работу.')}
    finally{lock.current=false;wait(false)}
  }
  const who=data?.master||master,works=data?.works||[],reviews=data?.reviews||[],large=works.find(w=>w.id===expanded)
  function backToWorks(){expand(null);requestAnimationFrame(()=>document.getElementById(detailTrigger.current)?.focus({preventScroll:true}))}
  const rid=React.useId()
  return <section className={'vas-portfolio'+(own?' vas-portfolio-own':'')} aria-label={own?'Моё портфолио':'Работы и отзывы'}>
    {!own&&<div className="vas-portfolio-identity"><span className="vas-portfolio-initials" aria-hidden="true">{who.name.split(/\s+/).slice(0,2).map(s=>s[0]).join('')}</span>
      <div><h3>{who.name}</h3><p>{who.job||'Специалист салона'}</p><RatingBadge rating={who.rating||master.rating}/></div></div>}
    {loadError?<div className="vas-portfolio-state"><p role="alert">{loadError}</p><button type="button" className="outline" onClick={()=>reload(v=>v+1)}>Попробовать ещё раз</button></div>:
      !data?<p role="status" className="vas-portfolio-state">Загружаем портфолио…</p>:<>
      <nav className="vas-portfolio-nav" aria-label="Разделы портфолио">{[['works','Работы',works.length],['reviews','Отзывы',reviews.length]].map(([key,title,n])=><button type="button" key={key} disabled={busy} aria-pressed={tab===key} onClick={()=>switchTab(key)}>{title} <span>{n}</span></button>)}</nav>
      {notice&&<p role="status" className="notice">{notice}</p>}{error&&<p role="alert">{error}</p>}
      {tab==='reviews'?<PortfolioReviews reviews={reviews}/>:edit&&own?<PortfolioEditor key={edit.id||'new'} work={edit} branch={branch} onSaved={saved} onCancel={()=>setEdit(null)}/>:large?
        <div className="vas-portfolio-detail"><button ref={backButton} type="button" className="outline" onClick={backToWorks}><Icon name="back" size={16}/>Все работы</button>
          <figure><img className="vas-portfolio-preview" src={large.image} alt={large.title}/><figcaption><h4>{large.title}</h4>{large.description&&<p>{large.description}</p>}</figcaption></figure></div>:<>
        {own&&<div className="vas-portfolio-toolbar"><span>{works.length} из 12 работ</span><button type="button" className="outline" disabled={works.length>=12||busy} onClick={()=>{setEdit({});setRemove(null);warn('');say('')}}><Icon name="plus" size={16}/>Добавить работу</button></div>}
        {!works.length?<PortfolioEmpty title={own?'Добавьте первую работу':'Мастер пока не добавил работы'}>{own?'Загрузите фотографию и дайте ей название.':''}</PortfolioEmpty>:
          <div className="vas-portfolio-grid">{works.map(w=><article className="vas-portfolio-work" key={w.id}>
            <button type="button" id={rid+'-'+w.id} className="vas-portfolio-image" aria-label={'Посмотреть работу: '+w.title} onClick={e=>{detailTrigger.current=e.currentTarget.id;expand(w.id)}}><img loading="lazy" src={w.image} alt={w.title}/></button>
            <div className="vas-portfolio-caption"><h4>{w.title}</h4>{w.description&&<p>{w.description}</p>}</div>
            {own&&(remove===w.id?<div className="vas-portfolio-confirm"><p>Удалить «{w.title}» из портфолио?</p><div className="vas-portfolio-actions">
              <button type="button" className="outline" disabled={busy} onClick={()=>setRemove(null)}>Оставить</button><button type="button" className="outline" disabled={busy} onClick={()=>drop(w.id)}>Да, удалить</button></div></div>:
              <div className="vas-portfolio-actions"><button type="button" className="outline" disabled={busy} onClick={()=>{setEdit(w);setRemove(null);say('');warn('')}}>Изменить</button>
                <button type="button" className="outline" disabled={busy} onClick={()=>{setRemove(w.id);say('');warn('')}}>Удалить</button></div>)}
          </article>)}</div>}
      </>}
    </>}
  </section>
}
