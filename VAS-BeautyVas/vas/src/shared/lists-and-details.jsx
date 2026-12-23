function Details({items,start}){
  let at=start
  return <div>{items.map(x=>{const time=at;at+=x.min
    return <div className="detail" key={x.service}><div><strong>{x.name}</strong><small>{clock(time)} – {clock(at)} · {x.who}</small></div><b>{cost(x.price)}</b></div>
  })}</div>
}
function Tabs({list,value,select,counts={}}){return <div className="tabs">{list.map(x=><button key={x} className={value===x?'current':''} aria-pressed={x===value} onClick={()=>select(x)}>{x}{counts[x]>0&&<em>{counts[x]}</em>}</button>)}</div>}
function Empty({children}){return <p className="empty">{children}</p>}
